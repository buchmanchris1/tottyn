BEGIN;
CREATE SCHEMA IF NOT EXISTS tottyn_auth;
CREATE TABLE IF NOT EXISTS tottyn_auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE CHECK (username = lower(username)),
  first_name text NOT NULL,
  last_name text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  role text NOT NULL CHECK (role IN ('Admin', 'Developer', 'Tester')),
  password_hash text NOT NULL,
  credential_version integer NOT NULL DEFAULT 0
);
ALTER TABLE tottyn_auth.users DROP COLUMN IF EXISTS phone;
CREATE TABLE IF NOT EXISTS tottyn_auth.sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES tottyn_auth.users(id) ON DELETE CASCADE,
  credential_version integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON tottyn_auth.sessions (user_id);
CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx ON tottyn_auth.sessions (expires_at);
COMMIT;
