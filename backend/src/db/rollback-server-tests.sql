-- Manual only. Stop API and worker writers. Restore the previous server-apis.sql
-- immediately afterwards to restore the old view and capacity guard definitions.
BEGIN;
LOCK TABLE tottyn_mail.server_apis, tottyn_mail.server_campaigns IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF to_regclass('tottyn_mail.server_attempts') IS NOT NULL THEN
    IF EXISTS (SELECT FROM tottyn_mail.server_attempts)
      OR EXISTS (SELECT FROM tottyn_mail.server_domains)
      OR EXISTS (SELECT FROM tottyn_mail.server_dispatches)
      OR EXISTS (SELECT FROM tottyn_mail.server_campaigns WHERE phase<>'draft') THEN
      RAISE EXCEPTION 'Retain populated BMailer tables and roll back application only';
    END IF;
  END IF;
END $$;
DROP TRIGGER IF EXISTS guard_campaign_membership ON tottyn_mail.server_campaign_recipients;
DROP TRIGGER IF EXISTS guard_campaign_phase ON tottyn_mail.server_campaigns;
DROP FUNCTION IF EXISTS tottyn_mail.guard_campaign_membership();
DROP FUNCTION IF EXISTS tottyn_mail.guard_campaign_phase();
DROP INDEX IF EXISTS tottyn_mail.latest_campaign, tottyn_mail.campaign_work;
ALTER TABLE tottyn_mail.server_campaigns DROP COLUMN IF EXISTS phase, DROP COLUMN IF EXISTS identity_id;
DROP VIEW IF EXISTS tottyn_mail.verified_tests;
DROP TABLE IF EXISTS tottyn_mail.server_dispatches, tottyn_mail.server_events,
  tottyn_mail.server_attempts, tottyn_mail.server_test_scopes,
  tottyn_mail.server_identities, tottyn_mail.server_domains;
ALTER TABLE tottyn_mail.server_apis DROP COLUMN IF EXISTS checked_credentials, DROP COLUMN IF EXISTS next_test_at;
COMMIT;
