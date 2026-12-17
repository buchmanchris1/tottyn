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
