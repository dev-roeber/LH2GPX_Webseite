BEGIN;
INSERT INTO web1.users VALUES ('00000000-0000-0000-0000-0000000000a1'),('00000000-0000-0000-0000-0000000000a2');
SET LOCAL ROLE web1_api;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000a1';
INSERT INTO web1.tracks VALUES (web1.tenant(),'00000000-0000-0000-0000-0000000000b1');
INSERT INTO web1.segments VALUES (web1.tenant(),'00000000-0000-0000-0000-0000000000b1',0);
INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
 SELECT web1.tenant(),'00000000-0000-0000-0000-0000000000b1',0,i,'2024-06-01 10:50Z'::timestamptz+i*interval '1 minute',ST_Point(8+i*.01,53,4326)
 FROM generate_series(0,29) i;
INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
 VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000b1',0,30,'2025-06-01 12:00Z',ST_Point(8,53,4326));
DO $$
DECLARE y int;
BEGIN
 IF (SELECT array_agg(s) FROM web1.stale_ways() s)<>ARRAY[2025,2024] THEN RAISE EXCEPTION 'stale years'; END IF;
 FOR y IN SELECT * FROM web1.stale_ways() LOOP PERFORM web1.refresh_ways(y); END LOOP;
 IF EXISTS(SELECT FROM web1.stale_ways()) THEN RAISE EXCEPTION 'still stale'; END IF;
 -- 29 km in 30 min: car. The full hour splits the way, both parts share the point in between.
 IF (SELECT array_agg(ST_NPoints(geom)||cat ORDER BY started) FROM web1.ways WHERE level=14)<>ARRAY['11car','20car'] THEN RAISE EXCEPTION 'wrong ways'; END IF;
 IF (SELECT count(DISTINCT level) FROM web1.ways)<>5 THEN RAISE EXCEPTION 'levels'; END IF;
 IF web1.day_colour('2026-12-29')<>7 OR web1.day_colour('2024-02-29')<>4 OR web1.day_colour('2019-01-01')<>5 THEN RAISE EXCEPTION 'colours differ from the app'; END IF;
 BEGIN
  DELETE FROM web1.ways;
  RAISE EXCEPTION 'ways writable';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
  VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000b1',0,31,'2025-06-01 12:01Z',ST_Point(8.01,53,4326));
 IF (SELECT array_agg(s) FROM web1.stale_ways() s)<>ARRAY[2025] THEN RAISE EXCEPTION 'other year stale'; END IF;
END $$;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000a2';
DO $$ BEGIN
 IF EXISTS(SELECT FROM web1.ways) OR EXISTS(SELECT FROM web1.way_years) OR EXISTS(SELECT FROM web1.stale_ways()) THEN RAISE EXCEPTION 'read leak'; END IF;
END $$;
ROLLBACK;
