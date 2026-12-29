BEGIN;
INSERT INTO web1.users VALUES ('00000000-0000-0000-0000-0000000000d1'),('00000000-0000-0000-0000-0000000000d2');
SET LOCAL ROLE web1_api;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000d1';
INSERT INTO web1.tracks VALUES (web1.tenant(),'00000000-0000-0000-0000-0000000000e1');
INSERT INTO web1.segments SELECT web1.tenant(),'00000000-0000-0000-0000-0000000000e1',i FROM generate_series(0,3) i;
CREATE FUNCTION pg_temp.fix(seg int,n int,minute float8,x float8) RETURNS void LANGUAGE sql AS $$
 INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
 VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000e1',seg,n,'2024-06-01 10:00Z'::timestamptz+seg*interval '6 hours'+minute*interval '1 minute',ST_Point(x,53,4326))
$$;
CREATE FUNCTION pg_temp.marks(seg int) RETURNS text LANGUAGE sql AS $$
 SELECT string_agg(CASE WHEN outlier THEN 'x' WHEN bridge IS NOT NULL THEN bridge::text ELSE '.' END,'' ORDER BY seq) FROM web1.points WHERE segment_no=seg
$$;
DO $$
DECLARE i int; b bigint;
BEGIN
 -- One by one, as a phone sends them: 0.5 degrees (33 km) away and back within two minutes.
 SELECT base INTO b FROM web1.map_version;
 FOR i IN 0..5 LOOP PERFORM pg_temp.fix(0,i,i,CASE WHEN i=2 THEN 8.5 ELSE 8+i*.001 END); END LOOP;
 IF pg_temp.marks(0)<>'..x1..' THEN RAISE EXCEPTION 'single: %',pg_temp.marks(0); END IF;
 IF (SELECT base FROM web1.map_version)<>coalesce(b,1) THEN RAISE EXCEPTION 'recording drops all years'; END IF;
 -- A wrong place for three points.
 FOR i IN 0..7 LOOP PERFORM pg_temp.fix(1,i,i,CASE WHEN i BETWEEN 3 AND 5 THEN 8.5 ELSE 8 END); END LOOP;
 IF pg_temp.marks(1)<>'...xxx2.' THEN RAISE EXCEPTION 'run: %',pg_temp.marks(1); END IF;
 -- To the shop and back at 40 km/h, and a journey that goes on: both real.
 FOR i IN 0..6 LOOP PERFORM pg_temp.fix(2,i,i*3,8+.03*(3-abs(3-i))); END LOOP;
 IF pg_temp.marks(2)<>'.......' THEN RAISE EXCEPTION 'round trip: %',pg_temp.marks(2); END IF;
 FOR i IN 0..6 LOOP PERFORM pg_temp.fix(3,i,i,8+i*.1); END LOOP;
 IF pg_temp.marks(3)<>'.......' THEN RAISE EXCEPTION 'flight: %',pg_temp.marks(3); END IF;
 IF (SELECT count(*) FROM web1.clean)<>24 OR (SELECT count(*) FROM web1.visible)<>28 THEN RAISE EXCEPTION 'views'; END IF;
 IF (SELECT count(*) FROM web1.legs('00000000-0000-0000-0000-0000000000e1') WHERE reason='jump' OR metres>10000)<>0 THEN RAISE EXCEPTION 'legs'; END IF;
 PERFORM web1.refresh_ways(2024);
 IF EXISTS(SELECT FROM web1.ways WHERE level=14 AND started<'2024-06-01 12:00Z' AND ST_Length(geom)>2000)
  OR (SELECT count(*) FROM web1.ways WHERE level=14 AND started<'2024-06-01 12:00Z')<>1 THEN RAISE EXCEPTION 'ways'; END IF;
 -- Switched on again in the settings.
 SELECT base INTO b FROM web1.map_version;
 INSERT INTO web1.settings(user_id,data) VALUES(web1.tenant(),'{"outliers":true}');
 IF (SELECT count(*) FROM web1.clean)<>28 THEN RAISE EXCEPTION 'switch'; END IF;
 IF (SELECT base FROM web1.map_version)<=b THEN RAISE EXCEPTION 'caches kept'; END IF;
 SELECT base INTO b FROM web1.map_version;
 UPDATE web1.settings SET data=data||'{"theme":"dark"}';
 IF (SELECT base FROM web1.map_version)<>b THEN RAISE EXCEPTION 'other setting'; END IF;
 IF (SELECT code FROM web1.countries WHERE ST_Intersects(geom,ST_Point(8.21,53.14,4326)))<>'DE' THEN RAISE EXCEPTION 'countries'; END IF;
END $$;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000d2';
DO $$ BEGIN
 IF EXISTS(SELECT FROM web1.clean) OR web1.outliers_shown() THEN RAISE EXCEPTION 'read leak'; END IF;
END $$;
ROLLBACK;
