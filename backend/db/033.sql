BEGIN;
SET LOCAL lock_timeout='3s';

-- 1. Finished ways for the map tiles, rebuilt per year when its points change. A tile used to join up
-- hundreds of thousands of points on every first look; now it only picks the lines that touch it. That
-- also shows ways that cross a tile without a point in it.
-- One row is at most one hour of an unbroken stretch: small enough for every zoom, and any whole day can
-- be told apart in every time zone. level 14 is the full line, the others are simplified up to that zoom.
CREATE TABLE web1.ways(
 user_id uuid NOT NULL REFERENCES web1.users ON DELETE CASCADE,
 year int NOT NULL,
 level smallint NOT NULL,
 started timestamptz NOT NULL,
 ended timestamptz NOT NULL,
 cat text NOT NULL CHECK(cat IN ('walk','bike','car','transit','air','other')),
 geom geometry(LineString,3857) NOT NULL
);
CREATE INDEX ways_owner ON web1.ways(user_id,level,started);
CREATE INDEX ways_year ON web1.ways(user_id,year);
CREATE TABLE web1.way_years(
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 year int,
 base bigint NOT NULL,
 version bigint NOT NULL,
 PRIMARY KEY(user_id,year)
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['ways','way_years'] LOOP
  EXECUTE format('ALTER TABLE web1.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE web1.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY isolation ON web1.%I TO web1_runtime USING(user_id=web1.tenant())',t);
 END LOOP;
END $$;
GRANT SELECT ON web1.ways,web1.way_years TO web1_api;

-- One of eight colours per day. dist/geo.js: a*31+char over 'YYYY-MM-DD', the last three bits. As 31 is -1
-- modulo 8, that is the digits added and subtracted in turn; written out as one
-- expression, so that the planner can inline it: it runs for every row.
CREATE FUNCTION web1.day_colour(day date) RETURNS int LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
 SELECT (47-date_part('year',day)::int/1000+date_part('year',day)::int/100%10-date_part('year',day)::int/10%10+date_part('year',day)::int%10
  +date_part('month',day)::int/10-date_part('month',day)::int%10-date_part('day',day)::int/10+date_part('day',day)::int%10)%8
$$;

-- Years whose lines are missing or older than their points.
CREATE FUNCTION web1.stale_ways() RETURNS SETOF int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 WITH v AS (SELECT coalesce((SELECT base FROM web1.map_version WHERE user_id=web1.tenant()),0) base),
 ends AS (SELECT (SELECT recorded_at FROM web1.points WHERE user_id=web1.tenant() ORDER BY recorded_at LIMIT 1) a,
  (SELECT recorded_at FROM web1.points WHERE user_id=web1.tenant() ORDER BY recorded_at DESC LIMIT 1) b),
 years AS (
  SELECT y FROM ends,generate_series(extract(year FROM a AT TIME ZONE 'UTC')::int,extract(year FROM b AT TIME ZONE 'UTC')::int) y
   WHERE EXISTS(SELECT FROM web1.points WHERE user_id=web1.tenant()
    AND recorded_at>=make_timestamptz(y,1,1,0,0,0,'UTC') AND recorded_at<make_timestamptz(y+1,1,1,0,0,0,'UTC'))
  UNION SELECT year FROM web1.way_years WHERE user_id=web1.tenant()
 )
 SELECT y FROM years CROSS JOIN v
  LEFT JOIN web1.way_years w ON w.user_id=web1.tenant() AND w.year=y
  LEFT JOIN web1.year_versions n ON n.user_id=web1.tenant() AND n.year=y
 WHERE w.year IS NULL OR w.base<>v.base OR w.version<>coalesce(n.version,0) ORDER BY y DESC
$$;

-- Builds one year. Same breaks as in the app: over 300 s, over 1200 km/h, hidden points and zones between
-- two points; also at the date line. The versions are read before the points: whatever is written in
-- between makes the year stale again.
CREATE FUNCTION web1.refresh_ways(p_year int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); b bigint; v bigint; fenced boolean;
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
  SELECT track_id,segment_no,seq,recorded_at,position,lag(recorded_at) OVER w pt,lag(seq) OVER w ps,lag(position) OVER w pp
  FROM web1.points WHERE user_id=owner_id AND NOT hidden AND abs(ST_Y(position))<=85.06
   AND recorded_at>=make_timestamptz(p_year,1,1,0,0,0,'UTC') AND recorded_at<make_timestamptz(p_year+1,1,1,0,0,0,'UTC')
  WINDOW w AS (PARTITION BY track_id,segment_no ORDER BY seq)
 ), d AS (
  SELECT *,ST_Distance(pp::geography,position::geography) metres,extract(epoch FROM recorded_at-pt)::float8 secs FROM p OFFSET 0
 ), s AS (
  SELECT *,CASE WHEN pt IS NULL OR seq<>ps+1 OR secs<=0 OR secs>300 OR metres/greatest(secs,1)>1200/3.6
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

-- For preparing them in the background: who changed, not what.
CREATE FUNCTION web1.map_versions() RETURNS TABLE(owner_id uuid,version bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT user_id,version FROM web1.map_version
$$;
REVOKE ALL ON FUNCTION web1.day_colour(date),web1.stale_ways(),web1.refresh_ways(int),web1.map_versions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.day_colour(date),web1.stale_ways(),web1.refresh_ways(int),web1.map_versions() TO web1_api;

-- 2. Hourly weather of past days never changes: keep it over restarts. Place rounded to about 1 km, no
-- reference to an account.
CREATE TABLE web1.weather(
 lat real NOT NULL CHECK(lat BETWEEN -90 AND 90),
 lon real NOT NULL CHECK(lon BETWEEN -180 AND 180),
 day date NOT NULL,
 values jsonb NOT NULL,
 used date NOT NULL DEFAULT current_date,
 PRIMARY KEY(lat,lon,day)
);
CREATE INDEX weather_used ON web1.weather(used);
GRANT SELECT,INSERT,DELETE,UPDATE(used) ON web1.weather TO web1_api;

INSERT INTO web1.migrations(version) VALUES(33);
COMMIT;
