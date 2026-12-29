BEGIN;
SET LOCAL lock_timeout='3s';

-- Ways laid onto the roads of OpenStreetMap by our own Valhalla (backend/ops/roads.py). Only a second picture for
-- the map: points, distances and exports stay what was measured. One row is one row of web1.ways at full detail,
-- M is the time in milliseconds. A row counts only while web1.road_years carries the current base, so a new
-- privacy zone or a removed import hides it at once.
CREATE TABLE web1.road_years(
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 year int,
 base bigint NOT NULL,
 version bigint NOT NULL,
 net text NOT NULL,
 PRIMARY KEY(user_id,year)
);
-- Pieces that were matched before, also without a result: only what is new goes to Valhalla.
CREATE TABLE web1.road_pieces(
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 year int,
 digest text,
 PRIMARY KEY(user_id,year,digest)
);
CREATE TABLE web1.roads(
 user_id uuid,
 track_id uuid,
 segment_no int,
 first_ms bigint,
 last_ms bigint NOT NULL,
 year int NOT NULL,
 digest text NOT NULL,
 geom geometry(LineStringM,4326) NOT NULL,
 PRIMARY KEY(user_id,track_id,segment_no,first_ms),
 FOREIGN KEY(user_id,track_id,segment_no) REFERENCES web1.segments ON DELETE CASCADE,
 FOREIGN KEY(user_id,year,digest) REFERENCES web1.road_pieces ON DELETE CASCADE
);
CREATE INDEX roads_piece ON web1.roads(user_id,year,digest);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['road_years','road_pieces','roads'] LOOP
  EXECUTE format('ALTER TABLE web1.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE web1.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY isolation ON web1.%I TO web1_runtime USING(user_id=web1.tenant())',t);
 END LOOP;
END $$;
GRANT SELECT ON web1.road_years,web1.road_pieces,web1.roads TO web1_api;

-- On unless "roads": false is in the settings.
CREATE FUNCTION web1.roads_on() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT coalesce((SELECT data->'roads'<>'false'::jsonb FROM web1.settings WHERE user_id=web1.tenant()),true)
$$;
CREATE OR REPLACE FUNCTION web1.outliers_switched() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE before jsonb:=CASE WHEN TG_OP='UPDATE' THEN OLD.data ELSE '{}'::jsonb END;
BEGIN
 IF (NEW.data->'outliers') IS DISTINCT FROM (before->'outliers') OR (NEW.data->'roads') IS DISTINCT FROM (before->'roads') THEN
  INSERT INTO web1.map_version(user_id) VALUES(NEW.user_id)
   ON CONFLICT(user_id) DO UPDATE SET version=web1.map_version.version+1,base=web1.map_version.base+1;
 END IF;
 RETURN NULL;
END $$;

-- Every step between two neighbouring points of a year that belongs to a way, with its unbroken run and means of
-- transport. The breaks and the reasoning are those of 033 and 034; refresh_ways() and road_work() share them.
CREATE FUNCTION web1.way_steps(p_owner uuid,p_year int)
RETURNS TABLE(track_id uuid,segment_no int,run bigint,cat text,seq int,pt timestamptz,pp geometry,recorded_at timestamptz,
 "position" geometry,metres float8,secs float8)
LANGUAGE sql STABLE SET search_path=pg_catalog,public,pg_temp AS $$
 WITH p AS (
  SELECT track_id,segment_no,seq,recorded_at,position,bridge,lag(recorded_at) OVER w pt,lag(seq) OVER w ps,lag(position) OVER w pp
  FROM web1.points WHERE user_id=p_owner AND NOT hidden AND (NOT outlier OR (SELECT web1.outliers_shown())) AND abs(ST_Y(position))<=85.06
   AND recorded_at>=make_timestamptz(p_year,1,1,0,0,0,'UTC') AND recorded_at<make_timestamptz(p_year+1,1,1,0,0,0,'UTC')
  WINDOW w AS (PARTITION BY track_id,segment_no ORDER BY seq)
 ), d AS (
  SELECT *,ST_Distance(pp::geography,position::geography) metres,extract(epoch FROM recorded_at-pt)::float8 secs FROM p OFFSET 0
 ), s AS (
  SELECT *,CASE WHEN pt IS NULL OR seq<>ps+1 AND ps IS DISTINCT FROM bridge OR secs<=0 OR secs>300 OR metres/greatest(secs,1)>1200/3.6
   OR abs(ST_X(position)-ST_X(pp))>180
   OR (SELECT EXISTS(SELECT FROM web1.zones WHERE user_id=p_owner))
    AND EXISTS(SELECT FROM web1.zones z WHERE z.user_id=p_owner AND ST_DWithin(z.center,ST_MakeLine(pp,position)::geography,z.radius))
   THEN 1 ELSE 0 END brk FROM d
 ), r AS (
  SELECT *,sum(brk) OVER (PARTITION BY track_id,segment_no ORDER BY seq) run FROM s
 ), steps AS MATERIALIZED (SELECT * FROM r WHERE brk=0
 ), runs AS MATERIALIZED (
  -- What the import says about the time, else the average speed as in the statistics.
  SELECT track_id,segment_no,run,coalesce((
   SELECT CASE WHEN e.mode ~* '(walk|foot|run|hik)' THEN 'walk' WHEN e.mode ~* '(cycl|bik)' THEN 'bike'
    WHEN e.mode ~* '(car|driv|vehic|taxi|motor)' THEN 'car' WHEN e.mode ~* '(train|bus|sub|tram|rail|ferry)' THEN 'transit'
    WHEN e.mode ~* '(fly|air)' THEN 'air' END
   FROM web1.events e WHERE e.user_id=p_owner AND e.kind='activity'
    AND e.started<=x.mid AND e.started>x.mid-interval '1 day' AND e.ended>x.mid ORDER BY e.started DESC LIMIT 1),
   CASE WHEN kmh<7 THEN 'walk' WHEN kmh<25 THEN 'bike' WHEN kmh<200 THEN 'car' ELSE 'air' END) cat
  FROM (SELECT track_id,segment_no,run,min(pt)+(max(recorded_at)-min(pt))/2 mid,sum(metres)/greatest(sum(secs),1)*3.6 kmh
   FROM steps GROUP BY 1,2,3) x
 )
 SELECT s.track_id,s.segment_no,s.run,r.cat,s.seq,s.pt,s.pp,s.recorded_at,s.position,s.metres,s.secs FROM steps s JOIN runs r USING(track_id,segment_no,run)
$$;

CREATE OR REPLACE FUNCTION web1.refresh_ways(p_year int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); b bigint; v bigint; matched boolean;
BEGIN
 IF owner_id IS NULL THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ways'||owner_id::text));
 SELECT coalesce((SELECT base FROM web1.map_version WHERE user_id=owner_id),0),
  coalesce((SELECT version FROM web1.year_versions WHERE user_id=owner_id AND year=p_year),0) INTO b,v;
 IF EXISTS(SELECT FROM web1.way_years WHERE user_id=owner_id AND year=p_year AND base=b AND version=v) THEN RETURN; END IF;
 matched:=web1.roads_on() AND EXISTS(SELECT FROM web1.road_years WHERE user_id=owner_id AND year=p_year AND base=b);
 DELETE FROM web1.ways WHERE user_id=owner_id AND year=p_year;
 INSERT INTO web1.ways(user_id,year,level,started,ended,cat,geom)
 WITH chunks AS MATERIALIZED (
  SELECT track_id,segment_no,min(cat) cat,min(pt) started,max(recorded_at) ended,
   ST_Transform(ST_SetSRID(ST_MakeLine((array_agg(pp ORDER BY seq))[1]||array_agg(position ORDER BY seq)),4326),3857) geom
  FROM web1.way_steps(owner_id,p_year) GROUP BY track_id,segment_no,run,date_trunc('hour',pt)
 ), laid AS MATERIALIZED (
  SELECT c.started,c.ended,c.cat,coalesce(ST_Transform(ST_Force2D(m.geom),3857),c.geom) geom FROM chunks c
   LEFT JOIN web1.roads m ON matched AND m.user_id=owner_id AND m.year=p_year AND m.track_id=c.track_id AND m.segment_no=c.segment_no
    AND m.first_ms=(extract(epoch FROM c.started)*1000)::bigint AND m.last_ms=(extract(epoch FROM c.ended)*1000)::bigint
    AND NOT EXISTS(SELECT FROM web1.zones z WHERE z.user_id=owner_id AND ST_DWithin(z.center,m.geom::geography,z.radius))
 ), ways AS MATERIALIZED (
  SELECT *,greatest(ST_XMax(geom)-ST_XMin(geom),ST_YMax(geom)-ST_YMin(geom)) size FROM laid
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

-- Years whose roads are missing or older than their points or than the road network.
CREATE FUNCTION web1.stale_roads(p_net text) RETURNS TABLE(year int,base bigint,version bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 WITH ends AS (SELECT (SELECT recorded_at FROM web1.points WHERE user_id=web1.tenant() ORDER BY recorded_at LIMIT 1) a,
  (SELECT recorded_at FROM web1.points WHERE user_id=web1.tenant() ORDER BY recorded_at DESC LIMIT 1) b),
 years AS (SELECT y FROM ends,generate_series(extract(year FROM a AT TIME ZONE 'UTC')::int,extract(year FROM b AT TIME ZONE 'UTC')::int) y
  WHERE EXISTS(SELECT FROM web1.points WHERE user_id=web1.tenant()
   AND recorded_at>=make_timestamptz(y,1,1,0,0,0,'UTC') AND recorded_at<make_timestamptz(y+1,1,1,0,0,0,'UTC')))
 SELECT y,m.base,coalesce(n.version,0) FROM years JOIN web1.map_version m ON m.user_id=web1.tenant()
  LEFT JOIN web1.year_versions n ON n.user_id=m.user_id AND n.year=y
  LEFT JOIN web1.road_years r ON r.user_id=m.user_id AND r.year=y
 WHERE web1.roads_on() AND (r.year IS NULL OR r.base<>m.base OR r.version<>coalesce(n.version,0) OR r.net<>p_net) ORDER BY y DESC
$$;

-- What has to be matched: pieces of about 300 points that end on the hour, as the rows of web1.ways do. Pieces
-- that are done come back without points.
CREATE FUNCTION web1.road_work(p_year int,p_net text)
RETURNS TABLE(digest text,cat text,track_id uuid,segment_no int,points json)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 WITH s AS MATERIALIZED (
  SELECT * FROM web1.way_steps(web1.tenant(),p_year) WHERE cat IN ('walk','bike','car')
 ), h AS (
  SELECT track_id,segment_no,run,date_trunc('hour',pt) h,
   (sum(count(*)) OVER (PARTITION BY track_id,segment_no,run ORDER BY date_trunc('hour',pt))-count(*))::int/300 part
  FROM s GROUP BY 1,2,3,4
 ), p AS (
  SELECT md5(concat_ws('|',p_net,s.cat,s.track_id,s.segment_no,
    string_agg(ST_X(s.position)||' '||ST_Y(s.position)||' '||extract(epoch FROM s.recorded_at),',' ORDER BY s.seq),
    min(s.pt),(array_agg(s.pp ORDER BY s.seq))[1]::text)) digest,
   s.cat,s.track_id,s.segment_no,
   array_agg(ARRAY[ST_Y(s.position),ST_X(s.position),(extract(epoch FROM s.recorded_at)*1000)::bigint] ORDER BY s.seq) rest,
   (array_agg(ARRAY[ST_Y(s.pp),ST_X(s.pp),(extract(epoch FROM s.pt)*1000)::bigint] ORDER BY s.seq))[1:1] first
  FROM s JOIN h ON h.track_id=s.track_id AND h.segment_no=s.segment_no AND h.run=s.run AND h.h=date_trunc('hour',s.pt)
  GROUP BY s.track_id,s.segment_no,s.run,s.cat,h.part HAVING sum(s.metres)>=100
 )
 SELECT p.digest,p.cat,p.track_id,p.segment_no,CASE WHEN d.digest IS NULL THEN array_to_json(p.first||p.rest) END
 FROM p LEFT JOIN web1.road_pieces d ON d.user_id=web1.tenant() AND d.year=p_year AND d.digest=p.digest
$$;

-- lines: [[first_ms,last_ms,"LINESTRING M(...)"],...]
CREATE FUNCTION web1.road_save(p_year int,p_digest text,p_track uuid,p_segment int,p_lines json) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 -- Imports can be deleted while Valhalla is still working on them.
 PERFORM FROM web1.segments WHERE user_id=web1.tenant() AND track_id=p_track AND segment_no=p_segment FOR KEY SHARE;
 IF NOT FOUND THEN RETURN; END IF;
 INSERT INTO web1.road_pieces VALUES(web1.tenant(),p_year,p_digest) ON CONFLICT DO NOTHING;
 INSERT INTO web1.roads(user_id,track_id,segment_no,first_ms,last_ms,year,digest,geom)
  SELECT web1.tenant(),p_track,p_segment,(l->>0)::bigint,(l->>1)::bigint,p_year,p_digest,ST_GeomFromText(l->>2,4326)
  FROM json_array_elements(p_lines) l
  ON CONFLICT(user_id,track_id,segment_no,first_ms) DO UPDATE
   SET last_ms=excluded.last_ms,year=excluded.year,digest=excluded.digest,geom=excluded.geom;
END $$;

-- The year is matched: forget pieces that no longer exist and have its ways drawn again.
CREATE FUNCTION web1.road_finish(p_year int,p_base bigint,p_version bigint,p_net text,p_keep text[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant();
BEGIN
 IF owner_id IS NULL THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ways'||owner_id::text));
 DELETE FROM web1.road_pieces WHERE user_id=owner_id AND year=p_year AND digest<>ALL(p_keep);
 INSERT INTO web1.road_years VALUES(owner_id,p_year,p_base,p_version,p_net)
  ON CONFLICT(user_id,year) DO UPDATE SET base=excluded.base,version=excluded.version,net=excluded.net;
 IF EXISTS(SELECT FROM web1.roads WHERE user_id=owner_id AND year=p_year) THEN
  DELETE FROM web1.way_years WHERE user_id=owner_id AND year=p_year;
  UPDATE web1.map_version SET version=version+1 WHERE user_id=owner_id;
 END IF;
END $$;

-- The laid lines that overlap a stretch, for its replay.
CREATE FUNCTION web1.roads_of(p_track uuid,p_segment int,p_from bigint,p_to bigint)
RETURNS TABLE(first_ms bigint,last_ms bigint,points float8[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 SELECT r.first_ms,r.last_ms,(SELECT array_agg(ARRAY[ST_Y(d.geom),ST_X(d.geom),ST_M(d.geom)] ORDER BY d.path) FROM ST_DumpPoints(r.geom) d)
 FROM web1.roads r JOIN web1.road_years y ON y.user_id=r.user_id AND y.year=r.year
  JOIN web1.map_version m ON m.user_id=r.user_id AND m.base=y.base
 WHERE r.user_id=web1.tenant() AND web1.roads_on() AND r.track_id=p_track AND r.segment_no=p_segment
  AND r.first_ms<p_to AND r.last_ms>p_from
  AND NOT EXISTS(SELECT FROM web1.zones z WHERE z.user_id=r.user_id AND ST_DWithin(z.center,r.geom::geography,z.radius))
 ORDER BY r.first_ms
$$;

REVOKE ALL ON FUNCTION web1.roads_on(),web1.way_steps(uuid,int),web1.stale_roads(text),web1.road_work(int,text),
 web1.road_save(int,text,uuid,int,json),web1.road_finish(int,bigint,bigint,text,text[]),web1.roads_of(uuid,int,bigint,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.roads_on(),web1.stale_roads(text),web1.road_work(int,text),
 web1.road_save(int,text,uuid,int,json),web1.road_finish(int,bigint,bigint,text,text[]),web1.roads_of(uuid,int,bigint,bigint) TO web1_api;

INSERT INTO web1.migrations(version) VALUES(36);
COMMIT;
