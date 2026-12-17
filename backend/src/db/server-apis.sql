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
      WHERE usage_day=current_date AND sent::bigint+reserved>NEW.daily_limit) THEN
      RAISE EXCEPTION 'Limit below committed usage' USING ERRCODE='23514';
    END IF;
  ELSE
    SELECT daily_limit INTO STRICT capacity FROM tottyn_mail.server_settings WHERE singleton FOR UPDATE;
    IF NEW.usage_day=current_date AND NEW.sent::bigint+NEW.reserved>capacity THEN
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
  u.updated_at, current_setting('TimeZone') AS reset_timezone,
  CASE WHEN a.checked_at IS NULL THEN 'untested'
    WHEN a.checked_at < now()-interval '15 minutes' THEN 'stale'
    WHEN a.health_ok AND a.readiness_ok AND a.authentication NOT IN ('failed','unverified')
      THEN 'available' ELSE 'unavailable' END AS availability
FROM tottyn_mail.server_apis a CROSS JOIN tottyn_mail.server_settings s
LEFT JOIN tottyn_mail.server_daily_usage u ON u.server_id=a.id AND u.usage_day=current_date;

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

COMMIT;
