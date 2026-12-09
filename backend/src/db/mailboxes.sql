BEGIN;
CREATE SCHEMA IF NOT EXISTS tottyn_mail;
CREATE TABLE IF NOT EXISTS tottyn_mail.settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  daily_limit integer NOT NULL DEFAULT 200 CHECK (daily_limit BETWEEN 1 AND 100000),
  cooldown_min integer NOT NULL DEFAULT 30 CHECK (cooldown_min BETWEEN 30 AND 90),
  cooldown_max integer NOT NULL DEFAULT 90 CHECK (cooldown_max BETWEEN cooldown_min AND 90)
);
INSERT INTO tottyn_mail.settings DEFAULT VALUES ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS tottyn_mail.accounts (
  id uuid PRIMARY KEY,
  provider text NOT NULL,
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  host text NOT NULL,
  port integer NOT NULL CHECK (port IN (465, 587, 2525)),
  username text NOT NULL,
  secret text NOT NULL,
  next_send_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tottyn_mail.tests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES tottyn_mail.accounts(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','passed','failed')),
  queued_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  message text
);
CREATE INDEX IF NOT EXISTS mailbox_tests_account ON tottyn_mail.tests(account_id, id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS mailbox_test_active ON tottyn_mail.tests(account_id)
  WHERE status IN ('queued','sending');
COMMIT;
