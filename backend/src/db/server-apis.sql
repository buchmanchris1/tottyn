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
  ADD COLUMN IF NOT EXISTS checked_at timestamptz;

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
    ELSE 'eligible'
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
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','accepted','delivered','bounced','failed','unsubscribed')),
  PRIMARY KEY (campaign_id, email)
);

CREATE OR REPLACE FUNCTION tottyn_mail.guard_server_recipient() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' AND NEW.status <> 'queued' THEN
    RAISE EXCEPTION 'New recipients must start queued' USING ERRCODE='23514';
  END IF;
  IF NEW.status='queued' AND tottyn_mail.server_recipient_eligibility(NEW.email) <> 'eligible' THEN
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
