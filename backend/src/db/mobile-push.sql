BEGIN;
CREATE SCHEMA IF NOT EXISTS tottyn_mobile;

CREATE TABLE IF NOT EXISTS tottyn_mobile.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES tottyn_auth.users(id) ON DELETE CASCADE,
  secret_hash text UNIQUE NOT NULL,
  platform text NOT NULL CHECK (platform IN ('android','ios')),
  push_token text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  approved_at timestamptz,
  UNIQUE (platform, push_token)
);

ALTER TABLE tottyn_mobile.devices
  ALTER COLUMN user_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;
UPDATE tottyn_mobile.devices SET approved_at=created_at WHERE user_id IS NOT NULL AND approved_at IS NULL;
CREATE INDEX IF NOT EXISTS mobile_pending_expiry
  ON tottyn_mobile.devices (created_at) WHERE user_id IS NULL AND revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS tottyn_mobile.deliveries (
  notification_id bigint NOT NULL REFERENCES tottyn_notifications.items(id) ON DELETE CASCADE,
  device_id uuid NOT NULL REFERENCES tottyn_mobile.devices(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sent','failed','skipped')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease uuid,
  result text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, device_id)
);

CREATE INDEX IF NOT EXISTS mobile_delivery_pending
  ON tottyn_mobile.deliveries (next_attempt_at) WHERE state = 'pending';

CREATE OR REPLACE FUNCTION tottyn_mobile.enqueue_notification() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO tottyn_mobile.deliveries (notification_id, device_id)
    SELECT NEW.id, d.id FROM tottyn_mobile.devices d
    JOIN tottyn_auth.users u ON u.id=d.user_id AND u.role='Admin'
    WHERE d.approved_at IS NOT NULL AND d.revoked_at IS NULL AND d.push_token IS NOT NULL
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enqueue_mobile_notification ON tottyn_notifications.items;
CREATE TRIGGER enqueue_mobile_notification AFTER INSERT ON tottyn_notifications.items
FOR EACH ROW EXECUTE FUNCTION tottyn_mobile.enqueue_notification();
COMMIT;
