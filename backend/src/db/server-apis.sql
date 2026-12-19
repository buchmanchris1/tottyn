BEGIN;
CREATE TABLE IF NOT EXISTS tottyn_mail.server_apis (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  api text UNIQUE NOT NULL,
  revision integer NOT NULL DEFAULT 0,
  status text CHECK (status IN ('passed','failed')),
  message text
);

CREATE TABLE IF NOT EXISTS tottyn_mail.server_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  daily_limit integer NOT NULL DEFAULT 1000 CHECK (daily_limit BETWEEN 1 AND 100000),
  cooldown_min integer NOT NULL DEFAULT 30 CHECK (cooldown_min BETWEEN 30 AND 90),
  cooldown_max integer NOT NULL DEFAULT 90 CHECK (cooldown_max BETWEEN cooldown_min AND 90)
);
INSERT INTO tottyn_mail.server_settings DEFAULT VALUES ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS tottyn_mail.server_daily_usage (
  server_id uuid NOT NULL REFERENCES tottyn_mail.server_apis(id) ON DELETE RESTRICT,
  usage_day date NOT NULL,
  sent integer NOT NULL DEFAULT 0 CHECK (sent >= 0),
  PRIMARY KEY (server_id, usage_day)
);

-- Older "passed" values accepted any 2xx. Never promote them to readiness.
ALTER TABLE tottyn_mail.server_apis
  ADD COLUMN IF NOT EXISTS health_code integer,
  ADD COLUMN IF NOT EXISTS readiness_code integer,
  ADD COLUMN IF NOT EXISTS checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS health_ok boolean,
  ADD COLUMN IF NOT EXISTS readiness_ok boolean,
  ADD COLUMN IF NOT EXISTS authentication text NOT NULL DEFAULT 'untested'
    CHECK (authentication IN ('untested','unconfigured','unverified','authenticated','failed')),
  ADD COLUMN IF NOT EXISTS diagnostic_error text;

-- Require a fresh validated result when upgrading from status-code-only checks.
UPDATE tottyn_mail.server_apis SET health_code=NULL,readiness_code=NULL,checked_at=NULL
WHERE checked_at IS NOT NULL AND (health_ok IS NULL OR readiness_ok IS NULL);

CREATE TABLE IF NOT EXISTS tottyn_mail.server_config_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid NOT NULL,
  action text NOT NULL,
  server_id uuid,
  settings jsonb
);

ALTER TABLE tottyn_mail.server_daily_usage
  ADD COLUMN IF NOT EXISTS reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz;

CREATE OR REPLACE FUNCTION tottyn_mail.guard_server_capacity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  capacity integer;
BEGIN
  IF TG_TABLE_NAME='server_settings' THEN
    IF EXISTS (SELECT 1 FROM tottyn_mail.server_daily_usage
      WHERE usage_day=(now() AT TIME ZONE 'UTC')::date AND sent::bigint+reserved>NEW.daily_limit) THEN
      RAISE EXCEPTION 'Limit below committed usage' USING ERRCODE='23514';
    END IF;
  ELSE
    SELECT daily_limit INTO STRICT capacity FROM tottyn_mail.server_settings WHERE singleton FOR SHARE;
    IF NEW.usage_day=(now() AT TIME ZONE 'UTC')::date AND NEW.sent::bigint+NEW.reserved>capacity THEN
      RAISE EXCEPTION 'Capacity exceeded' USING ERRCODE='23514';
    END IF;
    NEW.updated_at := clock_timestamp();
  END IF;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS guard_server_capacity ON tottyn_mail.server_daily_usage;
CREATE TRIGGER guard_server_capacity BEFORE INSERT OR UPDATE ON tottyn_mail.server_daily_usage
FOR EACH ROW EXECUTE FUNCTION tottyn_mail.guard_server_capacity();
DROP TRIGGER IF EXISTS guard_server_limit ON tottyn_mail.server_settings;
CREATE TRIGGER guard_server_limit BEFORE UPDATE OF daily_limit ON tottyn_mail.server_settings
FOR EACH ROW EXECUTE FUNCTION tottyn_mail.guard_server_capacity();

CREATE OR REPLACE VIEW tottyn_mail.server_capacity AS
SELECT a.id, s.daily_limit, coalesce(u.sent,0) AS used, coalesce(u.reserved,0) AS reserved,
  greatest(0,s.daily_limit::bigint-coalesce(u.sent,0)-coalesce(u.reserved,0))::int AS remaining,
  u.updated_at, 'UTC'::text AS reset_timezone,
  CASE WHEN a.checked_at IS NULL THEN 'untested'
    WHEN a.checked_at < now()-interval '15 minutes' THEN 'stale'
    WHEN a.health_ok AND a.readiness_ok AND a.authentication='authenticated' AND a.health_code=200 AND a.readiness_code=200
      THEN 'available' ELSE 'unavailable' END AS availability
FROM tottyn_mail.server_apis a CROSS JOIN tottyn_mail.server_settings s
LEFT JOIN tottyn_mail.server_daily_usage u ON u.server_id=a.id AND u.usage_day=(now() AT TIME ZONE 'UTC')::date;

-- An import supplies provenance only. Live eligibility needs an independent grant.
CREATE TABLE IF NOT EXISTS tottyn_mail.server_authorizations (
  email text PRIMARY KEY CHECK (email=lower(btrim(email)) AND email <> ''),
  source text NOT NULL CHECK (btrim(source) <> ''),
  evidence_ref text NOT NULL CHECK (btrim(evidence_ref) <> ''),
  authorized_at timestamptz NOT NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  CHECK (expires_at IS NULL OR expires_at > authorized_at)
);

CREATE TABLE IF NOT EXISTS tottyn_mail.server_suppressions (
  email text PRIMARY KEY CHECK (email = lower(btrim(email)) AND email <> ''),
  reason text NOT NULL CHECK (reason IN ('unsubscribed','bounced','complaint','manual')),
  suppressed_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION tottyn_mail.server_recipient_eligibility(address text)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM tottyn_mail.server_suppressions WHERE email=lower(btrim(address)))
      THEN 'suppressed'
    WHEN EXISTS (SELECT 1 FROM tottyn_mail.server_authorizations
      WHERE email=lower(btrim(address)) AND authorized_at<=now() AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at>now())) THEN 'eligible'
    ELSE 'unauthorized'
  END
$$;

-- Isolated from SMTP bulk_runs and its worker. No dispatch mechanism.
CREATE TABLE IF NOT EXISTS tottyn_mail.server_campaigns (
  id uuid PRIMARY KEY,
  submission_key uuid NOT NULL UNIQUE,
  request_hash text NOT NULL CHECK (request_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tottyn_mail.server_campaign_recipients (
  campaign_id uuid NOT NULL REFERENCES tottyn_mail.server_campaigns(id),
  email text NOT NULL CHECK (email=lower(btrim(email)) AND email <> ''),
  status text NOT NULL DEFAULT 'queued',
  PRIMARY KEY (campaign_id, email)
);

ALTER TABLE tottyn_mail.server_campaign_recipients
  DROP CONSTRAINT IF EXISTS server_campaign_recipients_status_check;
ALTER TABLE tottyn_mail.server_campaign_recipients
  ADD CONSTRAINT server_campaign_recipients_status_check
  CHECK (status IN ('queued','processing','accepted','delivered','bounced','failed','unsubscribed','cancelled'));

CREATE OR REPLACE FUNCTION tottyn_mail.guard_server_recipient() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' AND NEW.status <> 'queued' THEN
    RAISE EXCEPTION 'New recipients must start queued' USING ERRCODE='23514';
  END IF;
  IF NEW.status IN ('queued','processing') AND tottyn_mail.server_recipient_eligibility(NEW.email) <> 'eligible' THEN
    RAISE EXCEPTION 'Recipient is not eligible for server campaigns' USING ERRCODE='23514';
  END IF;
  IF NEW.status IN ('unsubscribed','bounced') THEN
    INSERT INTO tottyn_mail.server_suppressions(email,reason) VALUES (NEW.email,NEW.status)
    ON CONFLICT (email) DO NOTHING;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS guard_server_recipient ON tottyn_mail.server_campaign_recipients;
CREATE TRIGGER guard_server_recipient BEFORE INSERT OR UPDATE ON tottyn_mail.server_campaign_recipients
FOR EACH ROW EXECUTE FUNCTION tottyn_mail.guard_server_recipient();

-- A caller can stage a draft exactly once. No public route invokes this while held.
CREATE OR REPLACE FUNCTION tottyn_mail.reserve_server_campaign(
  proposed_id uuid, submission uuid, fingerprint text
) RETURNS TABLE (campaign_id uuid, created boolean)
LANGUAGE plpgsql AS $$
DECLARE
  existing tottyn_mail.server_campaigns%ROWTYPE;
BEGIN
  INSERT INTO tottyn_mail.server_campaigns(id, submission_key, request_hash)
    VALUES (proposed_id, submission, fingerprint)
    ON CONFLICT (submission_key) DO NOTHING;
  IF FOUND THEN
    RETURN QUERY SELECT proposed_id, true;
    RETURN;
  END IF;
  SELECT * INTO STRICT existing FROM tottyn_mail.server_campaigns WHERE submission_key=submission;
  IF existing.request_hash IS DISTINCT FROM fingerprint THEN
    RAISE EXCEPTION 'Submission key already used for a different campaign' USING ERRCODE='23505';
  END IF;
  RETURN QUERY SELECT existing.id, false;
END
$$;

-- Approval is provisioned outside the web application. Bind evidence to a server revision.
ALTER TABLE tottyn_mail.server_apis
  ADD COLUMN IF NOT EXISTS checked_credentials text,
  ADD COLUMN IF NOT EXISTS next_test_at timestamptz;

CREATE TABLE IF NOT EXISTS tottyn_mail.server_domains (
  server_id uuid REFERENCES tottyn_mail.server_apis ON DELETE RESTRICT,
  revision integer NOT NULL,
  domain text CHECK (domain=lower(domain) AND domain <> ''),
  verification_ref text CHECK (btrim(verification_ref)<>''),
  PRIMARY KEY(server_id,revision,domain)
);
CREATE TABLE IF NOT EXISTS tottyn_mail.server_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL,
  revision integer NOT NULL,
  domain text NOT NULL,
  sender text NOT NULL CHECK (sender=lower(sender) AND split_part(sender,'@',2)=domain),
  sender_name text NOT NULL CHECK (sender_name ~ '^[A-Za-z0-9 ._-]{1,80}$'),
  verification_ref text CHECK (btrim(verification_ref)<>''),
  daily_limit int CHECK (daily_limit BETWEEN 1 AND 100000),
  FOREIGN KEY(server_id,revision,domain) REFERENCES tottyn_mail.server_domains,
  UNIQUE(server_id,revision,sender),
  UNIQUE(server_id,revision,id)
);
CREATE TABLE IF NOT EXISTS tottyn_mail.server_test_scopes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id uuid NOT NULL REFERENCES tottyn_mail.server_identities,
  recipient text NOT NULL REFERENCES tottyn_mail.server_authorizations(email),
  approval_ref text NOT NULL CHECK (btrim(approval_ref)<>''),
  revoked_at timestamptz,
  UNIQUE(identity_id,recipient),
  UNIQUE(identity_id,id)
);
CREATE OR REPLACE VIEW tottyn_mail.verified_tests AS
SELECT i.server_id,i.revision,i.id AS identity_id,i.sender,i.sender_name,i.daily_limit,
  t.id AS scope_id,t.recipient
FROM tottyn_mail.server_identities i
JOIN tottyn_mail.server_domains d USING(server_id,revision,domain)
JOIN tottyn_mail.server_test_scopes t ON t.identity_id=i.id
WHERE i.verification_ref IS NOT NULL AND d.verification_ref IS NOT NULL AND t.revoked_at IS NULL
  AND tottyn_mail.server_recipient_eligibility(t.recipient)='eligible';

CREATE TABLE IF NOT EXISTS tottyn_mail.server_attempts (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL,
  server_id uuid NOT NULL,
  revision integer NOT NULL,
  identity_id uuid NOT NULL,
  scope_id uuid NOT NULL,
  FOREIGN KEY(server_id,revision,identity_id) REFERENCES tottyn_mail.server_identities(server_id,revision,id),
  FOREIGN KEY(identity_id,scope_id) REFERENCES tottyn_mail.server_test_scopes(identity_id,id),
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  provider_id uuid,
  UNIQUE(server_id,provider_id),
  usage_day date NOT NULL DEFAULT ((now() AT TIME ZONE 'UTC')::date),
  accounting text NOT NULL DEFAULT 'reserved' CHECK (accounting IN ('reserved','charged','released')),
  state text NOT NULL DEFAULT 'uncertain' CHECK (state IN ('uncertain','queued','processing','accepted','delivered','failed','bounced','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  provider_created timestamptz,
  provider_updated timestamptz,
  checked_at timestamptz,
  next_check timestamptz,
  lease uuid,
  problem text
);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_test ON tottyn_mail.server_attempts(scope_id)
  WHERE state IN ('uncertain','queued','processing','accepted');
CREATE INDEX IF NOT EXISTS attempt_due ON tottyn_mail.server_attempts(next_check) WHERE next_check IS NOT NULL;
CREATE INDEX IF NOT EXISTS attempt_history ON tottyn_mail.server_attempts(server_id,created_at DESC);
CREATE INDEX IF NOT EXISTS identity_usage ON tottyn_mail.server_attempts(identity_id,usage_day);
CREATE TABLE IF NOT EXISTS tottyn_mail.server_events (
  attempt_id uuid REFERENCES tottyn_mail.server_attempts,
  state text,
  occurred_at timestamptz,
  PRIMARY KEY(attempt_id,state,occurred_at)
);

ALTER TABLE tottyn_mail.server_campaigns ADD COLUMN IF NOT EXISTS phase text NOT NULL DEFAULT 'draft'
  CHECK(phase IN ('draft','ready','running','paused','completed','cancelled','failed')),
  ADD COLUMN IF NOT EXISTS identity_id uuid REFERENCES tottyn_mail.server_identities;
CREATE INDEX IF NOT EXISTS latest_campaign ON tottyn_mail.server_campaigns(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS campaign_work ON tottyn_mail.server_campaign_recipients(campaign_id,status);
CREATE TABLE IF NOT EXISTS tottyn_mail.server_dispatches (
  campaign_id uuid,
  email text,
  submission_key uuid UNIQUE NOT NULL,
  provider_id uuid,
  reserved_day date,
  review_required boolean NOT NULL DEFAULT false,
  PRIMARY KEY(campaign_id,email),
  FOREIGN KEY(campaign_id,email) REFERENCES tottyn_mail.server_campaign_recipients
);
CREATE OR REPLACE FUNCTION tottyn_mail.guard_campaign_phase() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' AND NEW.phase='draft' THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' AND OLD.phase=NEW.phase THEN
    IF OLD.phase<>'draft' AND NEW.identity_id IS DISTINCT FROM OLD.identity_id THEN
      RAISE EXCEPTION 'Campaign identity is locked' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP='INSERT' OR NOT (
    (OLD.phase='draft' AND NEW.phase IN ('ready','cancelled','failed')) OR
    (OLD.phase IN ('ready','paused') AND NEW.phase IN ('running','failed','cancelled')) OR
    (OLD.phase='running' AND NEW.phase IN ('paused','completed','failed','cancelled'))
  ) THEN RAISE EXCEPTION 'Invalid campaign transition' USING ERRCODE='23514'; END IF;
  IF NEW.phase='ready' AND (
    NOT EXISTS (SELECT 1 FROM tottyn_mail.server_identities i JOIN tottyn_mail.server_domains d USING(server_id,revision,domain)
      JOIN tottyn_mail.server_apis a ON a.id=i.server_id AND a.revision=i.revision WHERE i.id=NEW.identity_id
      AND i.verification_ref IS NOT NULL AND d.verification_ref IS NOT NULL)
    OR NOT EXISTS (SELECT 1 FROM tottyn_mail.server_campaign_recipients WHERE campaign_id=NEW.id)
    OR EXISTS (SELECT 1 FROM tottyn_mail.server_campaign_recipients WHERE campaign_id=NEW.id
      AND tottyn_mail.server_recipient_eligibility(email)<>'eligible')
  ) THEN RAISE EXCEPTION 'Campaign is not eligible' USING ERRCODE='23514'; END IF;
  -- There is no provider-approved campaign capability in this API contract.
  IF NEW.phase='running' THEN RAISE EXCEPTION 'Campaign execution disabled' USING ERRCODE='23514'; END IF;
  IF NEW.phase='ready' THEN
    INSERT INTO tottyn_mail.server_dispatches(campaign_id,email,submission_key)
      SELECT campaign_id,email,gen_random_uuid() FROM tottyn_mail.server_campaign_recipients
      WHERE campaign_id=NEW.id AND status='queued'
      ON CONFLICT(campaign_id,email) DO NOTHING;
  END IF;
  IF NEW.phase='cancelled' THEN
    UPDATE tottyn_mail.server_campaign_recipients SET status='cancelled' WHERE campaign_id=NEW.id AND status='queued';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_campaign_phase ON tottyn_mail.server_campaigns;
CREATE TRIGGER guard_campaign_phase BEFORE INSERT OR UPDATE ON tottyn_mail.server_campaigns
FOR EACH ROW EXECUTE FUNCTION tottyn_mail.guard_campaign_phase();
-- Freeze membership once the draft has been staged.
CREATE OR REPLACE FUNCTION tottyn_mail.guard_campaign_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND (OLD.email,OLD.campaign_id) IS DISTINCT FROM (NEW.email,NEW.campaign_id) THEN
    RAISE EXCEPTION 'Recipient identity is immutable' USING ERRCODE='23514';
  END IF;
  IF TG_OP='INSERT' AND (SELECT phase FROM tottyn_mail.server_campaigns
    WHERE id=NEW.campaign_id FOR SHARE)<>'draft' THEN
    RAISE EXCEPTION 'Campaign membership closed' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_campaign_membership ON tottyn_mail.server_campaign_recipients;
CREATE TRIGGER guard_campaign_membership BEFORE INSERT OR UPDATE ON tottyn_mail.server_campaign_recipients
FOR EACH ROW EXECUTE FUNCTION tottyn_mail.guard_campaign_membership();
COMMIT;
