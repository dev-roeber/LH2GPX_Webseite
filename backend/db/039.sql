BEGIN;
SET LOCAL lock_timeout='3s';

-- GPS jitter at rest: while a phone lies still, its position wanders and adds up to metres nobody walked. A point
-- is "still" when it belongs to a stay: all points of at least three minutes within 25 m of the first one. The
-- step to such a point does not count as distance. Points, times, heights and the line on the map stay as they are.
-- 25 m in three minutes is 0.5 km/h, so slow walking keeps its distance. Same rule: Engine.rests() in dist/engine.js.
ALTER TABLE web1.points ADD COLUMN still boolean NOT NULL DEFAULT false;

-- Goes through one segment from the last point in motion at least three minutes before p_first. Every point without
-- the mark is a valid start: the walk through the points below never looks back.
CREATE FUNCTION web1.mark_still(p_owner uuid,p_track uuid,p_segment int,p_first int) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE s int[]; t float8[]; x float8[]; y float8[]; n int; a int:=1; j int; kx float8; begun int; edge timestamptz;
 rest int[]:='{}';
BEGIN
 SELECT min(recorded_at)-interval '3 minutes' INTO edge FROM web1.points
  WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment AND seq=p_first;
 SELECT seq INTO begun FROM web1.points WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment AND seq<p_first
  AND NOT outlier AND NOT still AND recorded_at<=edge ORDER BY seq DESC LIMIT 1;
 SELECT array_agg(seq ORDER BY seq),array_agg(extract(epoch FROM recorded_at)::float8 ORDER BY seq),
  array_agg(ST_X(position) ORDER BY seq),array_agg(ST_Y(position) ORDER BY seq) INTO s,t,x,y
 FROM web1.points WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment AND NOT outlier AND seq>=coalesce(begun,0);
 n:=coalesce(cardinality(s),0);
 IF n<2 THEN RETURN 0; END IF;
 WHILE a<n LOOP
  kx:=111195*cos(radians(y[a]));
  j:=a+1;
  WHILE j<=n AND ((x[j]-x[a])*kx)^2+((y[j]-y[a])*111195)^2<=625 AND t[j]>=t[j-1] LOOP j:=j+1; END LOOP;
  IF t[j-1]-t[a]>=180 THEN rest:=rest||s[a+1:j-1]; a:=j; ELSE a:=a+1; END IF;
 END LOOP;
 UPDATE web1.points SET still=false WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment
  AND seq>=s[1] AND still AND seq<>ALL(rest);
 IF cardinality(rest)>0 THEN
  UPDATE web1.points SET still=true WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment
   AND seq=ANY(rest) AND NOT still;
 END IF;
 RETURN cardinality(rest);
END $$;
REVOKE ALL ON FUNCTION web1.mark_still(uuid,uuid,int,int) FROM PUBLIC;

CREATE OR REPLACE FUNCTION web1.mark_new_points() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 PERFORM web1.mark_outliers(user_id,track_id,segment_no,min(seq)) FROM fresh GROUP BY user_id,track_id,segment_no;
 PERFORM web1.mark_still(user_id,track_id,segment_no,min(seq)) FROM fresh GROUP BY user_id,track_id,segment_no;
 RETURN NULL;
END $$;

CREATE OR REPLACE VIEW web1.clean WITH (security_invoker=true) AS
 SELECT p.user_id,p.track_id,p.segment_no,p.seq,p.recorded_at,p.position,p.altitude_m,p.estimate,p.dem_source,p.bridge,p.still
 FROM web1.points p WHERE NOT p.hidden AND (NOT p.outlier OR (SELECT web1.outliers_shown()));

-- As in 034, only the distance at rest is new.
CREATE OR REPLACE FUNCTION web1.legs(track uuid)
RETURNS TABLE(n int,seqno int,stamp timestamptz,geom geometry,height real,
              metres float8,seconds float8,reason text)
LANGUAGE sql STABLE AS $$
 WITH src AS (
 SELECT segment_no,seq,recorded_at,position,coalesce(altitude_m,estimate) AS altitude_m,hidden,still,
 lag(position) OVER w prev,lag(recorded_at) OVER w prev_time
 FROM web1.points WHERE track_id=track AND (NOT outlier OR (SELECT web1.outliers_shown())) WINDOW w AS (PARTITION BY segment_no ORDER BY seq)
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
 SELECT segment_no,seq,recorded_at,position,altitude_m,CASE WHEN why IS NULL AND NOT still THEN d ELSE 0 END,
 CASE WHEN why IS NULL THEN dt ELSE 0 END,why FROM classified ORDER BY segment_no,seq
$$;

DO $$ BEGIN
 PERFORM web1.mark_still(user_id,track_id,segment_no,0) FROM web1.segments;
END $$;
UPDATE web1.map_version SET version=version+1,base=base+1;

INSERT INTO web1.migrations(version) VALUES(39);
COMMIT;
