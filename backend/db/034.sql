BEGIN;
SET LOCAL lock_timeout='3s';

-- GPS outliers: one to five points far off the way that were reached and left again at a speed nobody turns
-- round at. They keep their row and only get a mark, so exports of the account and the app sync stay complete.
-- bridge: on the first good point after them, the seq of the last good one. The way continues between the two,
-- whereas any other hole in seq (privacy zone, removed duplicate) still breaks it.
ALTER TABLE web1.points ADD COLUMN outlier boolean NOT NULL DEFAULT false, ADD COLUMN bridge integer;

-- Marks belong to points that were inserted in the same statement, their years are already renewed. Without
-- this list every mark in a live recording would drop the finished answers of all years.
DROP TRIGGER changed ON web1.points;
CREATE TRIGGER changed AFTER INSERT OR DELETE OR UPDATE OF user_id,track_id,segment_no,seq,recorded_at,position,
 altitude_m,estimate,dem_source,hidden ON web1.points FOR EACH STATEMENT EXECUTE FUNCTION web1.invalidate();

CREATE FUNCTION web1.metres(x1 float8,y1 float8,x2 float8,y2 float8) RETURNS float8
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
 SELECT 12742000*asin(sqrt(least(1,sin(radians(y2-y1)/2)^2+cos(radians(y1))*cos(radians(y2))*sin(radians(x2-x1)/2)^2)))
$$;

-- Goes through one segment from shortly before p_first. From the last good point a: the points b1..bk are
-- outliers if the next one c is back near a (less than 30 % of the detour), at least 200 m each way, within an
-- hour, at 150 km/h or more both ways; a single point within ten minutes already from 80 km/h.
CREATE FUNCTION web1.mark_outliers(p_owner uuid,p_track uuid,p_segment int,p_first int) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE s int[]; t float8[]; x float8[]; y float8[]; n int; a int:=1; c int; k int;
 there float8; back float8; way float8; speed float8; bad int[]:='{}'; ends int[]:='{}'; starts int[]:='{}';
BEGIN
 SELECT array_agg(seq ORDER BY seq),array_agg(extract(epoch FROM recorded_at)::float8 ORDER BY seq),
  array_agg(ST_X(position) ORDER BY seq),array_agg(ST_Y(position) ORDER BY seq) INTO s,t,x,y
 FROM web1.points WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment AND seq>=coalesce((
  SELECT seq FROM web1.points WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment AND seq<p_first
   AND NOT outlier ORDER BY seq DESC OFFSET 5 LIMIT 1),0);
 n:=coalesce(cardinality(s),0);
 <<next_point>>
 WHILE a<=n-2 LOOP
  there:=web1.metres(x[a],y[a],x[a+1],y[a+1]);
  IF there>=200 AND there/greatest(t[a+1]-t[a],1)>=80/3.6 THEN
   FOR k IN 1..least(5,n-a-1) LOOP
    c:=a+k+1;
    EXIT WHEN t[c]-t[a]>3600 OR t[c]<t[a];
    back:=web1.metres(x[c-1],y[c-1],x[c],y[c]);
    CONTINUE WHEN back<200;
    way:=web1.metres(x[a],y[a],x[c],y[c]);
    CONTINUE WHEN way>=0.3*(there+back);
    speed:=least(there/greatest(t[a+1]-t[a],1),back/greatest(t[c]-t[c-1],1))*3.6;
    IF speed>=150 OR k=1 AND speed>=80 AND t[c]-t[a]<=600 THEN
     bad:=bad||s[a+1:c-1];
     IF s[c]-s[a]=k+1 THEN ends:=ends||s[c]; starts:=starts||s[a]; END IF;
     a:=c;
     CONTINUE next_point;
    END IF;
   END LOOP;
  END IF;
  a:=a+1;
 END LOOP;
 -- The window starts at a good point, so all marks behind it are set anew. Three plain statements: one join over
 -- the whole segment would be planned for small tables and take minutes on a large one.
 UPDATE web1.points SET outlier=false,bridge=NULL WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment
  AND seq>s[1] AND (outlier OR bridge IS NOT NULL) AND seq<>ALL(bad) AND seq<>ALL(ends);
 IF cardinality(bad)>0 THEN
  UPDATE web1.points SET outlier=true,bridge=NULL WHERE user_id=p_owner AND track_id=p_track AND segment_no=p_segment
   AND seq=ANY(bad) AND (NOT outlier OR bridge IS NOT NULL);
  UPDATE web1.points p SET outlier=false,bridge=e.a FROM unnest(ends,starts) e(c,a)
   WHERE p.user_id=p_owner AND p.track_id=p_track AND p.segment_no=p_segment AND p.seq=e.c
   AND (p.outlier OR p.bridge IS DISTINCT FROM e.a);
 END IF;
 RETURN cardinality(bad);
END $$;

CREATE FUNCTION web1.mark_new_points() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 PERFORM web1.mark_outliers(user_id,track_id,segment_no,min(seq)) FROM fresh GROUP BY user_id,track_id,segment_no;
 RETURN NULL;
END $$;
CREATE TRIGGER mark_points AFTER INSERT ON web1.points REFERENCING NEW TABLE AS fresh
 FOR EACH STATEMENT EXECUTE FUNCTION web1.mark_new_points();

-- "outliers": true in the settings shows them again.
CREATE FUNCTION web1.outliers_shown() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT coalesce((SELECT data->'outliers'='true'::jsonb FROM web1.settings WHERE user_id=web1.tenant()),false)
$$;
CREATE FUNCTION web1.outliers_switched() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF (NEW.data->'outliers') IS DISTINCT FROM (CASE WHEN TG_OP='UPDATE' THEN OLD.data->'outliers' END) THEN
  INSERT INTO web1.map_version(user_id) VALUES(NEW.user_id)
   ON CONFLICT(user_id) DO UPDATE SET version=web1.map_version.version+1,base=web1.map_version.base+1;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER outliers_switched AFTER INSERT OR UPDATE ON web1.settings
 FOR EACH ROW EXECUTE FUNCTION web1.outliers_switched();

-- web1.visible without outliers, for everything that draws or adds up. web1.visible itself stays complete: the
-- app sync hands every point back to the phone it came from.
CREATE VIEW web1.clean WITH (security_invoker=true) AS
 SELECT p.user_id,p.track_id,p.segment_no,p.seq,p.recorded_at,p.position,p.altitude_m,p.estimate,p.dem_source,p.bridge
 FROM web1.points p WHERE NOT p.hidden AND (NOT p.outlier OR (SELECT web1.outliers_shown()));
GRANT SELECT ON web1.clean TO web1_api;

REVOKE ALL ON FUNCTION web1.metres(float8,float8,float8,float8),web1.mark_outliers(uuid,uuid,int,int),
 web1.mark_new_points(),web1.outliers_shown(),web1.outliers_switched() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.outliers_shown() TO web1_api;

DO $$ BEGIN
 PERFORM web1.mark_outliers(user_id,track_id,segment_no,0) FROM web1.segments;
END $$;
UPDATE web1.map_version SET version=version+1,base=base+1;

-- The same for the functions that read the points themselves; otherwise as in 032 and 033.
CREATE OR REPLACE FUNCTION web1.legs(track uuid)
RETURNS TABLE(n int,seqno int,stamp timestamptz,geom geometry,height real,
              metres float8,seconds float8,reason text)
LANGUAGE sql STABLE AS $$
 WITH src AS (
 SELECT segment_no,seq,recorded_at,position,coalesce(altitude_m,estimate) AS altitude_m,hidden,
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
 SELECT segment_no,seq,recorded_at,position,altitude_m,CASE WHEN why IS NULL THEN d ELSE 0 END,
 CASE WHEN why IS NULL THEN dt ELSE 0 END,why FROM classified ORDER BY segment_no,seq
$$;

CREATE OR REPLACE FUNCTION web1.refresh_ways(p_year int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); b bigint; v bigint; fenced boolean; shown boolean:=web1.outliers_shown();
BEGIN
 IF owner_id IS NULL THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ways'||owner_id::text));
 SELECT coalesce((SELECT base FROM web1.map_version WHERE user_id=owner_id),0),
  coalesce((SELECT version FROM web1.year_versions WHERE user_id=owner_id AND year=p_year),0) INTO b,v;
 IF EXISTS(SELECT FROM web1.way_years WHERE user_id=owner_id AND year=p_year AND base=b AND version=v) THEN RETURN; END IF;
 fenced:=EXISTS(SELECT FROM web1.zones WHERE user_id=owner_id);
 DELETE FROM web1.ways WHERE user_id=owner_id AND year=p_year;
 INSERT INTO web1.ways(user_id,year,level,started,ended,cat,geom)
 WITH p AS (
  SELECT track_id,segment_no,seq,recorded_at,position,bridge,lag(recorded_at) OVER w pt,lag(seq) OVER w ps,lag(position) OVER w pp
  FROM web1.points WHERE user_id=owner_id AND NOT hidden AND (shown OR NOT outlier) AND abs(ST_Y(position))<=85.06
   AND recorded_at>=make_timestamptz(p_year,1,1,0,0,0,'UTC') AND recorded_at<make_timestamptz(p_year+1,1,1,0,0,0,'UTC')
  WINDOW w AS (PARTITION BY track_id,segment_no ORDER BY seq)
 ), d AS (
  SELECT *,ST_Distance(pp::geography,position::geography) metres,extract(epoch FROM recorded_at-pt)::float8 secs FROM p OFFSET 0
 ), s AS (
  SELECT *,CASE WHEN pt IS NULL OR seq<>ps+1 AND ps IS DISTINCT FROM bridge OR secs<=0 OR secs>300 OR metres/greatest(secs,1)>1200/3.6
   OR abs(ST_X(position)-ST_X(pp))>180
   OR fenced AND EXISTS(SELECT FROM web1.zones z WHERE z.user_id=owner_id AND ST_DWithin(z.center,ST_MakeLine(pp,position)::geography,z.radius))
   THEN 1 ELSE 0 END brk FROM d
 ), r AS (
  SELECT *,sum(brk) OVER (PARTITION BY track_id,segment_no ORDER BY seq) run FROM s
 ), chunks AS MATERIALIZED (
  SELECT track_id,segment_no,run,min(pt) started,max(recorded_at) ended,sum(metres) metres,sum(secs) secs,
   ST_Transform(ST_SetSRID(ST_MakeLine((array_agg(pp ORDER BY seq))[1]||array_agg(position ORDER BY seq)),4326),3857) geom
  FROM r WHERE brk=0 GROUP BY track_id,segment_no,run,date_trunc('hour',pt)
 ), runs AS MATERIALIZED (
  -- What the import says about the time, else the average speed as in the statistics.
  SELECT track_id,segment_no,run,coalesce((
   SELECT CASE WHEN e.mode ~* '(walk|foot|run|hik)' THEN 'walk' WHEN e.mode ~* '(cycl|bik)' THEN 'bike'
    WHEN e.mode ~* '(car|driv|vehic|taxi|motor)' THEN 'car' WHEN e.mode ~* '(train|bus|sub|tram|rail|ferry)' THEN 'transit'
    WHEN e.mode ~* '(fly|air)' THEN 'air' END
   FROM web1.events e WHERE e.user_id=owner_id AND e.kind='activity'
    AND e.started<=x.mid AND e.started>x.mid-interval '1 day' AND e.ended>x.mid ORDER BY e.started DESC LIMIT 1),
   CASE WHEN kmh<7 THEN 'walk' WHEN kmh<25 THEN 'bike' WHEN kmh<200 THEN 'car' ELSE 'air' END) cat
  FROM (SELECT track_id,segment_no,run,min(started)+(max(ended)-min(started))/2 mid,sum(metres)/greatest(sum(secs),1)*3.6 kmh
   FROM chunks GROUP BY 1,2,3) x
 ), ways AS MATERIALIZED (
  SELECT c.started,c.ended,r.cat,c.geom,greatest(ST_XMax(geom)-ST_XMin(geom),ST_YMax(geom)-ST_YMin(geom)) size
  FROM chunks c JOIN runs r USING(track_id,segment_no,run)
 ), levels(level,tol) AS (VALUES (5,1200.0::float8),(8,300),(11,60),(13,15))
 SELECT owner_id,p_year,14,started,ended,cat,geom FROM ways
 UNION ALL
 SELECT owner_id,p_year,level,started,ended,cat,ST_Simplify(geom,tol,true) FROM ways,levels WHERE size>=78271.5/2^level
 UNION ALL
 -- Of the ways smaller than a pixel, one per pixel and day is enough.
 SELECT * FROM (SELECT DISTINCT ON (level,floor(ST_XMin(geom)*2^level/78271.5),floor(ST_YMin(geom)*2^level/78271.5),(started AT TIME ZONE 'UTC')::date)
   owner_id,p_year,level,started,ended,cat,ST_Simplify(geom,tol,true) FROM ways,levels WHERE size<78271.5/2^level
   ORDER BY level,floor(ST_XMin(geom)*2^level/78271.5),floor(ST_YMin(geom)*2^level/78271.5),(started AT TIME ZONE 'UTC')::date,size DESC) t;
 INSERT INTO web1.way_years VALUES(owner_id,p_year,b,v)
  ON CONFLICT(user_id,year) DO UPDATE SET base=excluded.base,version=excluded.version;
END $$;

CREATE OR REPLACE FUNCTION web1.visits_near(p_lat float8,p_lon float8,p_radius int)
RETURNS TABLE(started timestamptz,ended timestamptz,points bigint,name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 WITH spot AS MATERIALIZED (
  SELECT ST_Point(p_lon,p_lat,4326) geom,
   ST_Expand(ST_Point(p_lon,p_lat,4326),p_radius/(111000*greatest(cos(radians(p_lat)),0.01)),p_radius/110000.0) box
 ), near AS MATERIALIZED (
  SELECT p.recorded_at t FROM spot s JOIN web1.points p ON p.position && s.box
  WHERE p.user_id=web1.tenant() AND NOT p.hidden AND (NOT p.outlier OR (SELECT web1.outliers_shown())) AND ST_DWithin(p.position::geography,s.geom::geography,p_radius)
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

INSERT INTO web1.migrations(version) VALUES(34);
COMMIT;
