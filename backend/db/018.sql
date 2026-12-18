BEGIN;
SET LOCAL lock_timeout='3s';
-- Sync with the iOS app (additive). The server is the source of truth: the app pulls a
-- change feed (with tombstones) and pushes its own tracks, photos, zones and settings.
-- A paired device may only sync after the account owner allows it on the website.
ALTER TABLE web1.devices ADD COLUMN sync boolean NOT NULL DEFAULT false;
GRANT UPDATE(sync) ON web1.devices TO web1_api;
-- App-side ids make uploads idempotent (retries after a lost answer change nothing).
ALTER TABLE web1.tracks ADD COLUMN client_id uuid;
CREATE UNIQUE INDEX track_client ON web1.tracks(user_id,client_id) WHERE client_id IS NOT NULL;
ALTER TABLE web1.photos ADD COLUMN client_id uuid, ADD COLUMN place geography(Point,4326);
CREATE UNIQUE INDEX photo_client ON web1.photos(user_id,client_id) WHERE client_id IS NOT NULL;
CREATE TABLE web1.settings(
 user_id uuid PRIMARY KEY REFERENCES web1.users ON DELETE CASCADE,
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object' AND length(data::text)<=8192),
 changed timestamptz NOT NULL DEFAULT now()
);
-- One row per item with the transaction of its latest change. Readers only see rows of
-- transactions older than every running one (pg_snapshot_xmin), so a page cursor never
-- skips a change that commits later.
CREATE TABLE web1.changes(
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 kind text CHECK(kind IN('track','photo','zone','settings')),
 item uuid,
 tx xid8 NOT NULL DEFAULT pg_current_xact_id(),
 deleted boolean NOT NULL DEFAULT false,
 PRIMARY KEY(user_id,kind,item)
);
CREATE INDEX change_order ON web1.changes(user_id,tx,kind,item);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['settings','changes'] LOOP
  EXECUTE format('ALTER TABLE web1.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE web1.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY isolation ON web1.%I TO web1_runtime USING (user_id=web1.tenant()) WITH CHECK (user_id=web1.tenant())',t);
 END LOOP;
END $$;
GRANT SELECT,INSERT,UPDATE ON web1.settings TO web1_api;
GRANT SELECT ON web1.changes TO web1_api;

-- Writes to the feed happen only in these triggers. Rows of a user being deleted are skipped.
CREATE FUNCTION web1.note(owner uuid,k text,i uuid,gone boolean) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 INSERT INTO web1.changes(user_id,kind,item,deleted)
 SELECT owner,k,i,gone WHERE EXISTS(SELECT FROM web1.users WHERE user_id=owner)
 ON CONFLICT(user_id,kind,item) DO UPDATE SET tx=pg_current_xact_id(),deleted=excluded.deleted
$$;
CREATE FUNCTION web1.tracks_touched() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 INSERT INTO web1.changes(user_id,kind,item)
 SELECT DISTINCT f.user_id,'track',f.track_id FROM fresh f
 WHERE EXISTS(SELECT FROM web1.tracks t WHERE t.user_id=f.user_id AND t.track_id=f.track_id)
 ON CONFLICT(user_id,kind,item) DO UPDATE SET tx=pg_current_xact_id(),deleted=false;
 RETURN NULL;
END $$;
CREATE FUNCTION web1.tracks_removed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 INSERT INTO web1.changes(user_id,kind,item,deleted)
 SELECT DISTINCT g.user_id,'track',g.track_id,true FROM gone g
 WHERE EXISTS(SELECT FROM web1.users u WHERE u.user_id=g.user_id)
 ON CONFLICT(user_id,kind,item) DO UPDATE SET tx=pg_current_xact_id(),deleted=true;
 RETURN NULL;
END $$;
CREATE TRIGGER sync_track_added AFTER INSERT ON web1.tracks REFERENCING NEW TABLE AS fresh
 FOR EACH STATEMENT EXECUTE FUNCTION web1.tracks_touched();
CREATE TRIGGER sync_points_added AFTER INSERT ON web1.points REFERENCING NEW TABLE AS fresh
 FOR EACH STATEMENT EXECUTE FUNCTION web1.tracks_touched();
CREATE TRIGGER sync_track_removed AFTER DELETE ON web1.tracks REFERENCING OLD TABLE AS gone
 FOR EACH STATEMENT EXECUTE FUNCTION web1.tracks_removed();

CREATE FUNCTION web1.item_changed() RETURNS trigger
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
   AND p.position && ST_Expand(c::geometry,r/(111320*greatest(cos(radians(ST_Y(c::geometry))),0.05)))
   AND ST_DWithin(p.position::geography,c,r)
  ON CONFLICT(user_id,kind,item) DO UPDATE SET tx=pg_current_xact_id(),deleted=false;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER sync_photo AFTER INSERT OR DELETE ON web1.photos
 FOR EACH ROW EXECUTE FUNCTION web1.item_changed('photo');
CREATE TRIGGER sync_zone AFTER INSERT OR DELETE ON web1.zones
 FOR EACH ROW EXECUTE FUNCTION web1.item_changed('zone');
CREATE TRIGGER sync_settings AFTER INSERT OR UPDATE ON web1.settings
 FOR EACH ROW EXECUTE FUNCTION web1.item_changed('settings');

-- Existing data enters the feed once, so a first sync gets everything.
INSERT INTO web1.changes(user_id,kind,item) SELECT user_id,'track',track_id FROM web1.tracks;
INSERT INTO web1.changes(user_id,kind,item) SELECT user_id,'photo',id FROM web1.photos;
INSERT INTO web1.changes(user_id,kind,item) SELECT user_id,'zone',id FROM web1.zones;

CREATE FUNCTION web1.syncer(token bytea) RETURNS uuid LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 SELECT user_id FROM web1.devices WHERE token_digest=token AND sync FOR SHARE
$$;
-- Deleting one track keeps storage accounting and the stats cache right; an imported
-- track is removed together with its import.
CREATE FUNCTION web1.remove_track(track uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); bytes bigint;
BEGIN
 IF EXISTS(SELECT FROM web1.imports WHERE user_id=owner_id AND id=track AND state='done') THEN
  RETURN web1.remove_import(track);
 END IF;
 SELECT count(*)*256 INTO bytes FROM web1.points WHERE user_id=owner_id AND track_id=track;
 DELETE FROM web1.tracks WHERE user_id=owner_id AND track_id=track;
 IF NOT FOUND THEN RETURN false; END IF;
 DELETE FROM web1.daily WHERE user_id=owner_id;
 UPDATE web1.accounts SET used_bytes=greatest(used_bytes-bytes,0) WHERE user_id=owner_id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION web1.note(uuid,text,uuid,boolean),web1.syncer(bytea),web1.remove_track(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.syncer(bytea),web1.remove_track(uuid) TO web1_api;
INSERT INTO web1.migrations(version) VALUES(18);
COMMIT;
