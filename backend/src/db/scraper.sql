BEGIN;

CREATE SCHEMA IF NOT EXISTS tottyn_scraper;

CREATE TABLE IF NOT EXISTS tottyn_scraper.batch (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  id uuid NOT NULL,
  file_name text NOT NULL,
  state text NOT NULL CHECK (state IN ('ready', 'running', 'stopped', 'complete')),
  pending text[] NOT NULL,
  total integer NOT NULL,
  matched integer NOT NULL DEFAULT 0,
  filtered integer NOT NULL DEFAULT 0,
  review integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  available_at timestamptz NOT NULL DEFAULT now(),
  lease uuid,
  lease_until timestamptz
);

ALTER TABLE tottyn_scraper.batch
  ADD COLUMN IF NOT EXISTS active_seconds double precision,
  ADD COLUMN IF NOT EXISTS running_since timestamptz;

UPDATE tottyn_scraper.batch
SET active_seconds = CASE WHEN state = 'running' THEN 0
    ELSE GREATEST(0, COALESCE(EXTRACT(EPOCH FROM (COALESCE(finished_at, now()) - started_at)), 0)) END,
    running_since = CASE WHEN state = 'running' THEN COALESCE(started_at, now()) END
WHERE active_seconds IS NULL;

ALTER TABLE tottyn_scraper.batch
  ALTER COLUMN active_seconds SET DEFAULT 0,
  ALTER COLUMN active_seconds SET NOT NULL;

CREATE TABLE IF NOT EXISTS tottyn_scraper.review (
  batch_id uuid NOT NULL,
  serial_number text NOT NULL,
  reason text NOT NULL,
  initially_failed boolean,
  PRIMARY KEY (batch_id, serial_number)
);

ALTER TABLE tottyn_scraper.review ADD COLUMN IF NOT EXISTS initially_failed boolean;

CREATE TABLE IF NOT EXISTS tottyn_scraper.leads (
  serial_number text PRIMARY KEY,
  details jsonb NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS leads_pool_order ON tottyn_scraper.leads (added_at, serial_number);

UPDATE tottyn_scraper.leads
SET details = details - 'correspondentFax'
WHERE details ? 'correspondentFax';

CREATE OR REPLACE FUNCTION tottyn_scraper.email_provider_for(email text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
SELECT CASE
  WHEN lower(split_part(email, '@', 2)) IN ('gmail.com', 'googlemail.com') THEN 'gmail'
  WHEN lower(split_part(email, '@', 2)) ~ '^hotmail\.(com|co\.uk|fr|de|it|es)$' THEN 'hotmail'
  WHEN lower(split_part(email, '@', 2)) IN ('outlook.com', 'live.com', 'msn.com') THEN 'outlook'
  WHEN lower(split_part(email, '@', 2)) ~ '^(yahoo\.(com|co\.uk|ca|fr|de|it|es|co\.jp|com\.au|co\.in)|ymail\.com|rocketmail\.com)$' THEN 'yahoo'
  WHEN lower(split_part(email, '@', 2)) IN ('icloud.com', 'me.com', 'mac.com') THEN 'icloud'
  WHEN lower(split_part(email, '@', 2)) IN ('aol.com', 'aim.com') THEN 'aol'
  WHEN lower(split_part(email, '@', 2)) IN ('proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me') THEN 'proton'
  WHEN lower(split_part(email, '@', 2)) IN (
    'att.net', 'currently.com', 'sbcglobal.net', 'bellsouth.net', 'ameritech.net',
    'flash.net', 'nvbell.net', 'pacbell.net', 'prodigy.net', 'snet.net', 'swbell.net', 'wans.net',
    'comcast.net', 'verizon.net', 'cox.net', 'spectrum.net', 'charter.net', 'earthlink.net',
    'optimum.net', 'optonline.net', 'frontier.com', 'frontiernet.net', 'roadrunner.com', 'rr.com'
  ) THEN 'isp_email'
  WHEN lower(split_part(email, '@', 2)) IN (
    'mail.com', 'email.com', 'gmx.com', 'gmx.net', 'gmx.de', 'fastmail.com', 'zoho.com',
    'zohomail.com', 'tuta.com', 'tutanota.com', 'hey.com', 'mail.ru', 'yandex.com', 'qq.com', '163.com'
  ) THEN 'other'
  WHEN split_part(email, '@', 2) ~ '^[^\s@]+\.[^\s@]+$' THEN 'custom_domain'
  ELSE 'other'
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
    JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attrelid = 'tottyn_scraper.leads'::regclass
      AND a.attname = 'email_provider'
      AND (pg_get_expr(d.adbin, d.adrelid) LIKE '%custom_domain%'
        OR pg_get_expr(d.adbin, d.adrelid) LIKE '%email_provider_for%')
  ) THEN
    ALTER TABLE tottyn_scraper.leads
      DROP COLUMN IF EXISTS email_provider,
      ADD COLUMN email_provider text GENERATED ALWAYS AS (
        tottyn_scraper.email_provider_for(details->>'correspondentEmail')
      ) STORED;
  END IF;
END
$$;

COMMIT;
