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

ALTER TABLE tottyn_notifications.items
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS metrics jsonb;

CREATE TABLE IF NOT EXISTS tottyn_notifications.reads (
  user_id uuid NOT NULL REFERENCES tottyn_auth.users(id) ON DELETE CASCADE,
  notification_id bigint NOT NULL REFERENCES tottyn_notifications.items(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, notification_id)
);

CREATE OR REPLACE FUNCTION tottyn_notifications.scraper_milestones() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  event_prefix text := 'scraper:' || NEW.id::text || ':';
  remaining integer := cardinality(NEW.pending);
  processed integer := NEW.total - remaining;
  minutes_left integer := CASE WHEN remaining = 0 THEN 0 ELSE ceil(remaining * 4.0 / 60)::integer END;
  duration text := CASE WHEN NEW.active_seconds < 60
    THEN format('%s sec', floor(NEW.active_seconds)::integer)
    ELSE format('%s min', round(NEW.active_seconds / 60)::integer) END;
  needs_review integer;
  event text;
  severity text := 'info';
  heading text;
  summary text := '';
  figures jsonb := '[]';
BEGIN
  IF NEW.id <> OLD.id THEN RETURN NEW; END IF;

  IF NEW.state = 'running' AND OLD.state = 'ready' THEN
    event := 'started';
    heading := 'Scraping started';
    figures := jsonb_build_array(
      jsonb_build_array('Records', NEW.total),
      jsonb_build_array('Estimated time', format('%s min', minutes_left)));
  ELSIF NEW.state = 'stopped' AND OLD.state = 'running'
      OR NEW.state = 'running' AND OLD.state = 'stopped' THEN
    event := CASE WHEN NEW.state = 'stopped' THEN 'paused' ELSE 'resumed' END;
    severity := CASE WHEN event = 'paused' THEN 'warning' ELSE 'info' END;
    heading := CASE WHEN event = 'paused' THEN 'Scraping paused' ELSE 'Scraping resumed' END;
    figures := jsonb_build_array(
      jsonb_build_array('Remaining', remaining),
      jsonb_build_array('Estimated time left', format('%s min', minutes_left)));
  ELSIF NEW.state = 'complete' AND OLD.state <> 'complete' OR
      NEW.state <> 'complete' AND NEW.total > 1 AND processed * 2 >= NEW.total
      AND (OLD.total - cardinality(OLD.pending)) * 2 < OLD.total THEN
    -- The worker writes the new review row after updating the batch.
    SELECT count(*)::integer + NEW.review - OLD.review + NEW.failed - OLD.failed
      INTO needs_review FROM tottyn_scraper.review WHERE batch_id = NEW.id;

    IF NEW.state <> 'complete' THEN
      event := 'halfway';
      heading := 'Scraping reached 50%';
      figures := jsonb_build_array(
        jsonb_build_array('Checked', format('%s / %s', processed, NEW.total)),
        jsonb_build_array('Leads', NEW.matched),
        jsonb_build_array('Remaining', remaining),
        jsonb_build_array('Needs review', needs_review));
    ELSE
      event := 'finished';
      IF NEW.failed = NEW.total THEN
        severity := 'error';
        heading := 'Scraping failed';
        summary := 'USPTO lookups failed. Review and retry.';
      ELSE
        severity := CASE WHEN NEW.failed > 0 THEN 'warning'
          WHEN needs_review > 0 THEN 'alert' ELSE 'success' END;
        heading := CASE WHEN NEW.failed > 0 THEN 'Scraping completed with issues'
          ELSE 'Your leads are ready' END;
        figures := jsonb_build_array(
          jsonb_build_array('Total leads', format('%s / %s', NEW.matched, NEW.total)),
          jsonb_build_array('Needs review', needs_review));
        IF NEW.failed > 0 THEN
          figures := figures || jsonb_build_array(jsonb_build_array('Failed lookups', NEW.failed));
        END IF;
        figures := figures || jsonb_build_array(jsonb_build_array('Duration', duration));
      END IF;
    END IF;
  END IF;

  IF event IS NOT NULL THEN
    INSERT INTO tottyn_notifications.items(event_key, kind, title, message, metrics, href)
    VALUES (event_prefix || event, severity, heading, summary, figures, '/scraper')
    ON CONFLICT (event_key) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS scraper_notification_milestones ON tottyn_scraper.batch;
CREATE TRIGGER scraper_notification_milestones
AFTER UPDATE OF state, pending ON tottyn_scraper.batch
FOR EACH ROW EXECUTE FUNCTION tottyn_notifications.scraper_milestones();

COMMIT;
