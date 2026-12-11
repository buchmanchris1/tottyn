BEGIN;
CREATE SCHEMA IF NOT EXISTS tottyn_analytics;
CREATE TABLE IF NOT EXISTS tottyn_analytics.daily (
  day date PRIMARY KEY,
  leads bigint NOT NULL DEFAULT 0,
  sent bigint NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tottyn_analytics.reset_marker (
  singleton boolean PRIMARY KEY CHECK (singleton),
  cleared_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS mailbox_tests_analytics_ledger ON tottyn_mail.tests(ledger_send_id)
  WHERE ledger_send_id IS NOT NULL;

CREATE OR REPLACE FUNCTION tottyn_analytics.record_counts() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  event_day date := (clock_timestamp() AT TIME ZONE 'Asia/Karachi')::date;
  acquired integer := 0;
  accepted integer := 0;
BEGIN
  IF TG_TABLE_SCHEMA = 'tottyn_scraper' THEN
    IF NEW.id <> OLD.id OR NEW.matched <= OLD.matched THEN RETURN NEW; END IF;
    acquired := NEW.matched - OLD.matched;
  ELSE
    IF NEW.status <> 'sent' OR OLD.status = 'sent'
      OR EXISTS (SELECT 1 FROM tottyn_mail.tests WHERE ledger_send_id = NEW.id)
    THEN RETURN NEW; END IF;
    event_day := (COALESCE(NEW.smtp_accepted_at, NEW.sent_at, clock_timestamp()) AT TIME ZONE 'Asia/Karachi')::date;
    accepted := 1;
  END IF;
  DELETE FROM tottyn_analytics.daily WHERE day < (clock_timestamp() AT TIME ZONE 'Asia/Karachi')::date - 7;
  IF event_day < (clock_timestamp() AT TIME ZONE 'Asia/Karachi')::date - 7 THEN RETURN NEW; END IF;
  INSERT INTO tottyn_analytics.daily(day, leads, sent) VALUES (event_day, acquired, accepted)
  ON CONFLICT (day) DO UPDATE SET leads = daily.leads + EXCLUDED.leads, sent = daily.sent + EXCLUDED.sent;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS dashboard_acquisition ON tottyn_scraper.batch;
CREATE TRIGGER dashboard_acquisition AFTER UPDATE OF matched ON tottyn_scraper.batch
FOR EACH ROW EXECUTE FUNCTION tottyn_analytics.record_counts();
DROP TRIGGER IF EXISTS dashboard_outreach ON tottyn_mail.sends;
CREATE TRIGGER dashboard_outreach AFTER UPDATE OF status ON tottyn_mail.sends
FOR EACH ROW EXECUTE FUNCTION tottyn_analytics.record_counts();
COMMIT;
