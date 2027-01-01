BEGIN;
SET LOCAL lock_timeout='3s';

-- A name given to a track by its owner, the same on every device. A change goes out with the feed.
ALTER TABLE web1.tracks ADD COLUMN name text CHECK(length(name) BETWEEN 1 AND 80);
CREATE FUNCTION web1.track_named() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM web1.note(NEW.user_id,'track',NEW.track_id,false);
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION web1.track_named() FROM PUBLIC;
CREATE TRIGGER named AFTER UPDATE OF name ON web1.tracks FOR EACH ROW
 WHEN (NEW.name IS DISTINCT FROM OLD.name) EXECUTE FUNCTION web1.track_named();

INSERT INTO web1.migrations(version) VALUES(38);
COMMIT;
