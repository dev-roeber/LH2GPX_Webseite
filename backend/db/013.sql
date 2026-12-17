BEGIN;
SET LOCAL lock_timeout='3s';
-- Additive only: stays and activities next to GPS points, plus a reason for failed imports.
ALTER TABLE web1.imports ADD COLUMN error text CHECK(length(error)<=40),
 ADD COLUMN events integer NOT NULL DEFAULT 0 CHECK(events>=0),
 ADD COLUMN skipped integer NOT NULL DEFAULT 0 CHECK(skipped>=0),
 ADD COLUMN source text CHECK(source IN ('google','gpx','mixed'));
CREATE TABLE web1.preview_events (
 user_id uuid, id uuid, seq integer CHECK(seq>=0),
 kind text NOT NULL CHECK(kind IN ('visit','activity')),
 started timestamptz CHECK(isfinite(started)), ended timestamptz CHECK(isfinite(ended)),
 position geometry(Point,4326) NOT NULL, finish geometry(Point,4326),
 name text CHECK(length(name)<=240), mode text CHECK(length(mode)<=80), metres real,
 PRIMARY KEY(user_id,id,seq),
 FOREIGN KEY(user_id,id) REFERENCES web1.imports ON DELETE CASCADE
);
CREATE TABLE web1.events (
 user_id uuid, track_id uuid, seq integer CHECK(seq>=0),
 kind text NOT NULL CHECK(kind IN ('visit','activity')),
 started timestamptz CHECK(isfinite(started)), ended timestamptz CHECK(isfinite(ended)),
 position geometry(Point,4326) NOT NULL, finish geometry(Point,4326),
 name text CHECK(length(name)<=240), mode text CHECK(length(mode)<=80), metres real,
 PRIMARY KEY(user_id,track_id,seq),
 FOREIGN KEY(user_id,track_id) REFERENCES web1.tracks ON DELETE CASCADE
);
CREATE INDEX event_time ON web1.events(user_id,started);
-- Year-wise loading of the account data for map, timeline and statistics.
CREATE INDEX point_time ON web1.points(user_id,recorded_at);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['preview_events','events'] LOOP
  EXECUTE format('ALTER TABLE web1.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE web1.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY isolation ON web1.%I TO web1_runtime USING (user_id=web1.tenant()) WITH CHECK (user_id=web1.tenant())',t);
  EXECUTE format('GRANT SELECT, INSERT, DELETE ON web1.%I TO web1_api',t);
 END LOOP;
END $$;
CREATE VIEW web1.visible_events WITH (security_invoker=true) AS
 SELECT e.* FROM web1.events e WHERE NOT EXISTS(
 SELECT FROM web1.zones z WHERE z.user_id=e.user_id AND (ST_DWithin(z.center,e.position::geography,z.radius)
  OR (e.finish IS NOT NULL AND ST_DWithin(z.center,e.finish::geography,z.radius))));
GRANT SELECT ON web1.visible_events TO web1_api;
-- Stays and activities count towards storage like points.
CREATE OR REPLACE FUNCTION web1.settle_import(job uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE refund bigint;
BEGIN
 UPDATE web1.imports SET state='done' WHERE user_id=web1.tenant() AND id=job AND state='preview'
 RETURNING greatest(size-(total::bigint+events)*256,0) INTO STRICT refund;
 UPDATE web1.accounts SET used_bytes=used_bytes-refund WHERE user_id=web1.tenant();
END $$;
CREATE OR REPLACE FUNCTION web1.remove_import(job uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); bytes bigint;
BEGIN
 DELETE FROM web1.imports WHERE user_id=owner_id AND id=job AND state='done'
 RETURNING (total::bigint+events)*256 INTO bytes;
 IF NOT FOUND THEN RETURN false; END IF;
 DELETE FROM web1.tracks WHERE user_id=owner_id AND track_id=job;
 DELETE FROM web1.daily WHERE user_id=owner_id;
 UPDATE web1.accounts SET used_bytes=greatest(used_bytes-bytes,0) WHERE user_id=owner_id;
 RETURN true;
END $$;
INSERT INTO web1.migrations(version) VALUES(13);
COMMIT;
