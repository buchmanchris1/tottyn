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

CREATE TABLE IF NOT EXISTS tottyn_scraper.review (
  batch_id uuid NOT NULL,
  serial_number text NOT NULL,
  reason text NOT NULL,
  PRIMARY KEY (batch_id, serial_number)
);

CREATE TABLE IF NOT EXISTS tottyn_scraper.leads (
  serial_number text PRIMARY KEY,
  details jsonb NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now()
);

UPDATE tottyn_scraper.leads
SET details = details - 'correspondentFax'
WHERE details ? 'correspondentFax';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
    JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attrelid = 'tottyn_scraper.leads'::regclass
      AND a.attname = 'email_provider'
      AND pg_get_expr(d.adbin, d.adrelid) LIKE '%custom_domain%'
  ) THEN
    ALTER TABLE tottyn_scraper.leads
      DROP COLUMN IF EXISTS email_provider,
      ADD COLUMN email_provider text GENERATED ALWAYS AS (
        CASE
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) IN ('gmail.com', 'googlemail.com') THEN 'gmail'
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) ~ '^hotmail\.(com|co\.uk|fr|de|it|es)$' THEN 'hotmail'
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) IN ('outlook.com', 'live.com', 'msn.com') THEN 'outlook'
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) ~ '^(yahoo\.(com|co\.uk|ca|fr|de|it|es|co\.jp|com\.au|co\.in)|ymail\.com|rocketmail\.com)$' THEN 'yahoo'
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) IN ('icloud.com', 'me.com', 'mac.com') THEN 'icloud'
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) IN ('aol.com', 'aim.com') THEN 'aol'
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) IN ('proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me') THEN 'proton'
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) IN (
            'att.net', 'currently.com', 'sbcglobal.net', 'bellsouth.net', 'ameritech.net',
            'flash.net', 'nvbell.net', 'pacbell.net', 'prodigy.net', 'snet.net', 'swbell.net', 'wans.net',
            'comcast.net', 'verizon.net', 'cox.net', 'spectrum.net', 'charter.net', 'earthlink.net',
            'optimum.net', 'optonline.net', 'frontier.com', 'frontiernet.net', 'roadrunner.com', 'rr.com'
          ) THEN 'isp_email'
          WHEN lower(split_part(details->>'correspondentEmail', '@', 2)) IN (
            'mail.com', 'email.com', 'gmx.com', 'gmx.net', 'gmx.de', 'fastmail.com', 'zoho.com',
            'zohomail.com', 'tuta.com', 'tutanota.com', 'hey.com', 'mail.ru', 'yandex.com', 'qq.com', '163.com'
          ) THEN 'other'
          WHEN split_part(details->>'correspondentEmail', '@', 2) ~ '^[^\s@]+\.[^\s@]+$' THEN 'custom_domain'
          ELSE 'other'
        END
      ) STORED;
  END IF;
END
$$;

COMMIT;
