BEGIN;
SET LOCAL lock_timeout='3s';

-- 1. Backup state for the cockpit. Written on the host by backup.sh and pitr.sh after a success.
CREATE TABLE web1.backups(
 kind text PRIMARY KEY CHECK(kind IN ('dump','base','wal')),
 at timestamptz NOT NULL DEFAULT now(),
 bytes bigint CHECK(bytes>=0)
);
GRANT SELECT ON web1.backups TO web1_api;

-- 2. Points inside privacy zones carry a stored mark. web1.visible used to measure the distance to
-- every zone for every point on every read. The mark is kept by triggers only; both sides take the
-- account lock first, so a zone and points stored at the same time always see each other.
ALTER TABLE web1.points ADD COLUMN hidden boolean NOT NULL DEFAULT false;
LOCK TABLE web1.zones IN SHARE ROW EXCLUSIVE MODE;

CREATE FUNCTION web1.hide_new_points() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE owner uuid;
BEGIN
 FOR owner IN SELECT DISTINCT user_id FROM fresh ORDER BY 1 LOOP
  PERFORM pg_advisory_xact_lock(hashtext(owner::text));
  IF EXISTS(SELECT FROM web1.zones WHERE user_id=owner) THEN
   UPDATE web1.points p SET hidden=true FROM fresh f
   WHERE f.user_id=owner AND p.user_id=owner AND p.track_id=f.track_id
    AND p.segment_no=f.segment_no AND p.seq=f.seq AND NOT p.hidden
    AND EXISTS(SELECT FROM web1.zones z WHERE z.user_id=owner AND ST_DWithin(z.center,f.position::geography,z.radius));
  END IF;
 END LOOP;
 RETURN NULL;
END $$;
CREATE TRIGGER hide_points AFTER INSERT ON web1.points REFERENCING NEW TABLE AS fresh
 FOR EACH STATEMENT EXECUTE FUNCTION web1.hide_new_points();

CREATE FUNCTION web1.zone_marks_points() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE owner uuid:=CASE WHEN TG_OP='DELETE' THEN OLD.user_id ELSE NEW.user_id END;
BEGIN
 -- Cascade of a deleted account: nothing left to mark.
 IF NOT EXISTS(SELECT FROM web1.users WHERE user_id=owner) THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(owner::text));
 IF TG_OP<>'INSERT' THEN
  UPDATE web1.points p SET hidden=false WHERE p.user_id=owner AND p.hidden
   AND NOT EXISTS(SELECT FROM web1.zones z WHERE z.user_id=owner AND ST_DWithin(z.center,p.position::geography,z.radius));
 END IF;
 IF TG_OP<>'DELETE' THEN
  UPDATE web1.points p SET hidden=true WHERE p.user_id=owner AND NOT p.hidden
   AND ST_DWithin(NEW.center,p.position::geography,NEW.radius);
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER mark_points AFTER INSERT OR UPDATE OR DELETE ON web1.zones
 FOR EACH ROW EXECUTE FUNCTION web1.zone_marks_points();
REVOKE ALL ON FUNCTION web1.hide_new_points(),web1.zone_marks_points() FROM PUBLIC;

UPDATE web1.points p SET hidden=true WHERE EXISTS(
 SELECT FROM web1.zones z WHERE z.user_id=p.user_id AND ST_DWithin(z.center,p.position::geography,z.radius));

CREATE OR REPLACE VIEW web1.visible WITH (security_invoker=true) AS
 SELECT p.user_id,p.track_id,p.segment_no,p.seq,p.recorded_at,p.position,
        p.altitude_m,p.estimate,p.dem_source
 FROM web1.points p WHERE NOT p.hidden;
CREATE OR REPLACE FUNCTION web1.legs(track uuid)
RETURNS TABLE(n int,seqno int,stamp timestamptz,geom geometry,height real,
              metres float8,seconds float8,reason text)
LANGUAGE sql STABLE AS $$
 WITH src AS (
 SELECT segment_no,seq,recorded_at,position,coalesce(altitude_m,estimate) AS altitude_m,hidden,
 lag(position) OVER w prev,lag(recorded_at) OVER w prev_time
 FROM web1.points WHERE track_id=track WINDOW w AS (PARTITION BY segment_no ORDER BY seq)
 ), edges AS (
 SELECT *,ST_Distance(prev::geography,position::geography) d,
 extract(epoch FROM recorded_at-prev_time)::float8 dt
 FROM src WHERE NOT hidden
 ), classified AS (
 SELECT *,CASE WHEN prev IS NULL THEN 'start'
 WHEN EXISTS(SELECT FROM web1.zones WHERE ST_DWithin(center,ST_MakeLine(prev,position)::geography,radius)) THEN 'private'
 WHEN dt<=0 OR dt>300 THEN 'gap'
 WHEN d/dt>1200.0/3.6 THEN 'jump' END why FROM edges
 )
 SELECT segment_no,seq,recorded_at,position,altitude_m,CASE WHEN why IS NULL THEN d ELSE 0 END,
 CASE WHEN why IS NULL THEN dt ELSE 0 END,why FROM classified ORDER BY segment_no,seq
$$;

-- 3. Imports are saved in short transactions. save_next is the next preview row; NULL = not started.
-- The state stays 'preview' until the end, so existing web and iOS clients see nothing new.
ALTER TABLE web1.imports ADD COLUMN saving boolean NOT NULL DEFAULT false,
 ADD COLUMN save_next integer CHECK(save_next>=0),
 ADD COLUMN save_points integer NOT NULL DEFAULT 0 CHECK(save_points>=0),
 ADD COLUMN save_reserved bigint NOT NULL DEFAULT 0 CHECK(save_reserved>=0);
CREATE INDEX imports_saving ON web1.imports(id) WHERE saving;

CREATE FUNCTION web1.saving_imports() RETURNS TABLE(owner_id uuid,job uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT user_id,id FROM web1.imports WHERE saving
$$;
REVOKE ALL ON FUNCTION web1.saving_imports() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.saving_imports() TO web1_api;

CREATE OR REPLACE FUNCTION web1.settle_import(job uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE refund bigint;
BEGIN
 SELECT greatest(size+save_reserved-(total::bigint+events)*256,0) INTO STRICT refund
  FROM web1.imports WHERE user_id=web1.tenant() AND id=job AND state='preview' FOR UPDATE;
 UPDATE web1.imports SET state='done',saving=false,save_next=NULL,save_points=0,save_reserved=0
  WHERE user_id=web1.tenant() AND id=job;
 UPDATE web1.accounts SET used_bytes=greatest(used_bytes-refund,0) WHERE user_id=web1.tenant();
END $$;

-- A partly saved import may already refer to points of the removed track: hand them over as well.
CREATE OR REPLACE FUNCTION web1.rehome_referenced_points(old_track uuid) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); moved_count bigint:=0; dest record;
BEGIN
 IF owner_id IS NULL THEN RETURN 0; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(owner_id::text));
 FOR dest IN
  WITH targets AS (
   SELECT DISTINCT ON (r.point_segment,r.point_seq)
    r.point_segment,r.point_seq,r.import_id,r.source_segment,r.source_seq
   FROM web1.point_refs r JOIN web1.imports i
    ON i.user_id=r.user_id AND i.id=r.import_id AND (i.state='done' OR i.save_next IS NOT NULL)
   WHERE r.user_id=owner_id AND r.point_track=old_track AND r.import_id<>old_track
   ORDER BY r.point_segment,r.point_seq,r.import_id,r.source_segment,r.source_seq
  ), moved AS (
   UPDATE web1.points p SET track_id=t.import_id,segment_no=t.source_segment,seq=t.source_seq
    FROM targets t WHERE p.user_id=owner_id AND p.track_id=old_track
      AND p.segment_no=t.point_segment AND p.seq=t.point_seq
    RETURNING p.track_id
  ), totals AS (SELECT track_id,count(*)::int AS n FROM moved GROUP BY track_id)
  UPDATE web1.imports i SET
    total=i.total+CASE WHEN i.state='done' THEN t.n ELSE 0 END,
    save_points=i.save_points+CASE WHEN i.state='done' THEN 0 ELSE t.n END,
    save_reserved=i.save_reserved+CASE WHEN i.state='done' THEN 0 ELSE t.n::bigint*256 END
   FROM totals t WHERE i.user_id=owner_id AND i.id=t.track_id
   RETURNING i.id,t.n
 LOOP
  moved_count:=moved_count+dest.n;
  PERFORM web1.note(owner_id,'track',dest.id,false);
 END LOOP;
 DELETE FROM web1.point_refs WHERE user_id=owner_id AND import_id=point_track;
 RETURN moved_count;
END $$;

CREATE OR REPLACE FUNCTION web1.cancel_import(job uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); started boolean; moved bigint:=0; bytes bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext(owner_id::text));
 SELECT save_next IS NOT NULL INTO started FROM web1.imports
  WHERE user_id=owner_id AND id=job AND state<>'done' AND NOT saving FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF started THEN
  -- Points another import shares stay stored and stay charged.
  moved:=web1.rehome_referenced_points(job);
  DELETE FROM web1.tracks WHERE user_id=owner_id AND track_id=job;
 END IF;
 DELETE FROM web1.imports WHERE user_id=owner_id AND id=job RETURNING size+save_reserved INTO bytes;
 UPDATE web1.accounts SET used_bytes=greatest(used_bytes-greatest(bytes-moved*256,0),0) WHERE user_id=owner_id;
END $$;
CREATE OR REPLACE FUNCTION web1.expire_uploads() RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 WITH stale AS (
 SELECT user_id,id FROM web1.imports WHERE state<>'done' AND save_next IS NULL AND NOT saving AND touched<=now()-interval '7 days'
 ORDER BY touched FOR UPDATE SKIP LOCKED LIMIT 10),
 removed AS (DELETE FROM web1.imports i USING stale s WHERE i.user_id=s.user_id AND i.id=s.id RETURNING i.user_id,i.size),
 totals AS (SELECT user_id,sum(size) bytes FROM removed GROUP BY user_id)
 UPDATE web1.accounts a SET used_bytes=a.used_bytes-t.bytes FROM totals t WHERE a.user_id=t.user_id
$$;

-- 4. "When was I here?": stays within a radius. SECURITY DEFINER with an explicit tenant filter,
-- because row-level security keeps the planner from using the location index.
CREATE FUNCTION web1.visits_near(p_lat float8,p_lon float8,p_radius int)
RETURNS TABLE(started timestamptz,ended timestamptz,points bigint,name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 WITH spot AS MATERIALIZED (
  SELECT ST_Point(p_lon,p_lat,4326) geom,
   ST_Expand(ST_Point(p_lon,p_lat,4326),p_radius/(111000*greatest(cos(radians(p_lat)),0.01)),p_radius/110000.0) box
 ), near AS MATERIALIZED (
  SELECT p.recorded_at t FROM spot s JOIN web1.points p ON p.position && s.box
  WHERE p.user_id=web1.tenant() AND NOT p.hidden AND ST_DWithin(p.position::geography,s.geom::geography,p_radius)
 ), marked AS (
  SELECT t,CASE WHEN t-lag(t) OVER (ORDER BY t)<=interval '30 minutes' THEN 0 ELSE 1 END fresh FROM near
 ), grouped AS (SELECT t,sum(fresh) OVER (ORDER BY t ROWS UNBOUNDED PRECEDING) g FROM marked)
 SELECT min(t),max(t),count(*),NULL::text FROM grouped GROUP BY g
 UNION ALL
 SELECT e.started,coalesce(e.ended,e.started),0,e.name FROM spot s JOIN web1.events e
   ON e.user_id=web1.tenant() AND e.kind='visit' AND e.started IS NOT NULL
   AND e.position && s.box AND ST_DWithin(e.position::geography,s.geom::geography,p_radius)
 WHERE NOT EXISTS(SELECT FROM web1.zones z WHERE z.user_id=e.user_id AND ST_DWithin(z.center,e.position::geography,z.radius))
$$;
REVOKE ALL ON FUNCTION web1.visits_near(float8,float8,int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.visits_near(float8,float8,int) TO web1_api;

INSERT INTO web1.migrations(version) VALUES(32);
COMMIT;
