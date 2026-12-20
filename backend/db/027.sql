BEGIN;
SET LOCAL lock_timeout='3s';
-- Route photo invalidations through the same bounded feed as track changes.
CREATE OR REPLACE FUNCTION web1.item_changed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE k text:=TG_ARGV[0]; owner uuid; i uuid; c geography; r int;
BEGIN
 IF TG_OP='DELETE' THEN
  owner:=OLD.user_id;
  IF k='settings' THEN i:=OLD.user_id; ELSE i:=OLD.id; END IF;
  IF k='zone' THEN c:=OLD.center; r:=OLD.radius; END IF;
 ELSE
  owner:=NEW.user_id;
  IF k='settings' THEN i:=NEW.user_id; ELSE i:=NEW.id; END IF;
  IF k='zone' THEN c:=NEW.center; r:=NEW.radius; END IF;
 END IF;
 PERFORM web1.note(owner,k,i,TG_OP='DELETE');
 -- A privacy zone hides or reveals points: the app must reload the tracks it touches.
 IF k='zone' AND EXISTS(SELECT FROM web1.users WHERE user_id=owner) THEN
  INSERT INTO web1.changes(user_id,kind,item)
  SELECT DISTINCT p.user_id,'track',p.track_id FROM web1.points p
  WHERE p.user_id=owner
   AND ST_DWithin(p.position::geography,c,r)
  ON CONFLICT(user_id,kind,item) DO UPDATE SET tx=pg_current_xact_id(),deleted=false;
  INSERT INTO web1.changes(user_id,kind,item)
  SELECT p.user_id,'photo',p.id FROM web1.photos p
  WHERE p.user_id=owner AND p.place IS NOT NULL AND ST_DWithin(c,p.place,r)
  ON CONFLICT(user_id,kind,item) DO UPDATE SET tx=pg_current_xact_id(),deleted=false;
 END IF;
 RETURN NULL;
END $$;
-- Repair any stale locations left behind by the old 5000-row refresh.
INSERT INTO web1.changes(user_id,kind,item)
SELECT user_id,'photo',id FROM web1.photos WHERE place IS NOT NULL
ON CONFLICT(user_id,kind,item) DO UPDATE SET tx=pg_current_xact_id(),deleted=false;
ALTER TABLE web1.imports ADD COLUMN duplicate_count bigint CHECK (duplicate_count >= 0);
-- Optional receipt metadata. Historical rows retain NULL for unknown values.
ALTER TABLE web1.receipts
 ADD COLUMN last_seq int,
 ADD COLUMN accuracy_m real CHECK (accuracy_m BETWEEN 0 AND 100000),
 ADD COLUMN battery_percent smallint CHECK (battery_percent BETWEEN 0 AND 100),
 ADD COLUMN received_at timestamptz;
CREATE INDEX live_receipt_last ON web1.receipts(user_id,track_id,last_seq);
-- Statistics also depend on semantic events and photo counts.
CREATE TRIGGER stats_changed AFTER INSERT OR UPDATE OR DELETE ON web1.events
 FOR EACH STATEMENT EXECUTE FUNCTION web1.invalidate();
CREATE TRIGGER stats_changed AFTER INSERT OR UPDATE OR DELETE ON web1.photos
 FOR EACH STATEMENT EXECUTE FUNCTION web1.invalidate();
INSERT INTO web1.migrations(version) VALUES(27);
COMMIT;
