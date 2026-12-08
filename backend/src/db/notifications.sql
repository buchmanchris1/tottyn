BEGIN;

CREATE SCHEMA IF NOT EXISTS tottyn_notifications;

CREATE TABLE IF NOT EXISTS tottyn_notifications.items (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_key text UNIQUE NOT NULL,
  kind text NOT NULL CHECK (kind IN ('info','success','warning','error','alert')),
  message text NOT NULL,
  href text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tottyn_notifications.reads (
  user_id uuid NOT NULL REFERENCES tottyn_auth.users(id) ON DELETE CASCADE,
  notification_id bigint NOT NULL REFERENCES tottyn_notifications.items(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, notification_id)
);

CREATE OR REPLACE FUNCTION tottyn_notifications.scraper_milestones() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  event_prefix text := 'scraper:' || NEW.id::text || ':';
  processed integer := NEW.total - cardinality(NEW.pending);
  needs_review integer;
BEGIN
  IF NEW.state = 'running' AND OLD.state = 'ready' AND NEW.id = OLD.id THEN
    INSERT INTO tottyn_notifications.items(event_key, kind, message, href)
    VALUES (event_prefix || 'started', 'info',
      format('I started checking %s records. I expect it to take about %s min.',
        NEW.total, greatest(1, ceil(NEW.total * 4.0 / 60)::integer)), '/scraper')
    ON CONFLICT (event_key) DO NOTHING;
  END IF;

  IF NEW.id = OLD.id AND NEW.state <> 'complete' AND NEW.total > 1
      AND processed * 2 >= NEW.total AND (OLD.total - cardinality(OLD.pending)) * 2 < OLD.total THEN
    INSERT INTO tottyn_notifications.items(event_key, kind, message, href)
    VALUES (event_prefix || 'halfway', 'info',
      format('I’ve reached 50%%. %s of %s records checked.', processed, NEW.total), '/scraper')
    ON CONFLICT (event_key) DO NOTHING;
  END IF;

  IF NEW.state = 'stopped' AND OLD.state = 'running' THEN
    INSERT INTO tottyn_notifications.items(event_key, kind, message, href)
    VALUES (event_prefix || 'paused', 'warning',
      'Scraping was paused by an admin. You can resume from the Scraper page.', '/scraper')
    ON CONFLICT (event_key) DO NOTHING;
  END IF;

  IF NEW.state = 'complete' AND OLD.state <> 'complete' THEN
    IF NEW.failed = NEW.total THEN
      INSERT INTO tottyn_notifications.items(event_key, kind, message, href)
      VALUES (event_prefix || 'finished', 'error',
        'I couldn’t finish the batch because the USPTO lookups failed. Open Scraper to review or retry them.', '/scraper')
      ON CONFLICT (event_key) DO NOTHING;
    ELSE
      INSERT INTO tottyn_notifications.items(event_key, kind, message, href)
      VALUES (event_prefix || 'finished', CASE WHEN NEW.failed > 0 THEN 'warning' ELSE 'success' END,
        CASE WHEN NEW.failed > 0 THEN
          format('I finished the batch. %s leads went to your pool and %s lookups failed.', NEW.matched, NEW.failed)
        ELSE format('I finished checking %s records. Your Leads Pool received %s.', NEW.total, NEW.matched) END, '/scraper')
      ON CONFLICT (event_key) DO NOTHING;

    END IF;

    -- The worker inserts the final review row after updating the batch in the same transaction.
    SELECT count(*)::integer + NEW.review - OLD.review + NEW.failed - OLD.failed
      INTO needs_review FROM tottyn_scraper.review WHERE batch_id = NEW.id;
    IF needs_review > 0 THEN
      INSERT INTO tottyn_notifications.items(event_key, kind, message, href)
      VALUES (event_prefix || 'review', 'alert',
        CASE WHEN needs_review = 1 THEN 'One lead needs your review.'
        ELSE format('%s leads need your review.', needs_review) END, '/scraper')
      ON CONFLICT (event_key) DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS scraper_notification_milestones ON tottyn_scraper.batch;
CREATE TRIGGER scraper_notification_milestones
AFTER UPDATE OF state, pending ON tottyn_scraper.batch
FOR EACH ROW EXECUTE FUNCTION tottyn_notifications.scraper_milestones();

COMMIT;
