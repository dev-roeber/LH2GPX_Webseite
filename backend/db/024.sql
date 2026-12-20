BEGIN;
SET LOCAL lock_timeout='3s';
-- Use the same geography predicate as web1.visible, including across the antimeridian.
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
 END IF;
 RETURN NULL;
END $$;
INSERT INTO web1.migrations(version) VALUES(24);
COMMIT;
