BEGIN;
INSERT INTO web1.users VALUES ('00000000-0000-0000-0000-0000000000f1'),('00000000-0000-0000-0000-0000000000f2');
SET LOCAL ROLE web1_api;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000f1';
INSERT INTO web1.tracks VALUES (web1.tenant(),'00000000-0000-0000-0000-0000000000f3');
INSERT INTO web1.segments VALUES (web1.tenant(),'00000000-0000-0000-0000-0000000000f3',0);
INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
 SELECT web1.tenant(),'00000000-0000-0000-0000-0000000000f3',0,i,'2024-06-01 10:50Z'::timestamptz+i*interval '1 minute',ST_Point(8+i*.01,53,4326)
 FROM generate_series(0,29) i;
DO $$
DECLARE w record; y record; full_way text:='LINESTRING M(8 53 1717239000000,8.05 53.01 1717239300000,8.1 53 1717239600000)'; id uuid:='00000000-0000-0000-0000-0000000000f3';
BEGIN
 SELECT * INTO y FROM web1.stale_roads('n1');
 IF y.year<>2024 OR y.version<>1 THEN RAISE EXCEPTION 'stale'; END IF;
 SELECT * INTO STRICT w FROM web1.road_work(2024,'n1');
 IF w.cat<>'car' OR json_array_length(w.points)<>30 OR w.points->0->>2<>'1717239000000' THEN RAISE EXCEPTION 'work %',w; END IF;
 -- The first hour gets a road, the second stays as recorded.
 PERFORM web1.road_save(2024,w.digest,id,0,json_build_array(json_build_array(1717239000000,1717239600000,full_way)));
 IF EXISTS(SELECT FROM web1.roads_of(id,0,0,9e12::bigint)) THEN RAISE EXCEPTION 'shown before the year is finished'; END IF;
 PERFORM web1.refresh_ways(2024);
 PERFORM web1.road_finish(2024,y.base,y.version,'n1',ARRAY[w.digest]);
 IF NOT EXISTS(SELECT FROM web1.stale_ways()) OR EXISTS(SELECT FROM web1.stale_roads('n1')) OR NOT EXISTS(SELECT FROM web1.stale_roads('n2')) THEN RAISE EXCEPTION 'finish'; END IF;
 PERFORM web1.refresh_ways(2024);
 IF (SELECT array_agg(ST_NPoints(geom) ORDER BY started) FROM web1.ways WHERE level=14)<>ARRAY[3,20] THEN RAISE EXCEPTION 'ways'; END IF;
 IF (SELECT points IS NOT NULL FROM web1.road_work(2024,'n1')) THEN RAISE EXCEPTION 'matched twice'; END IF;
 IF (SELECT points[2][1] FROM web1.roads_of(id,0,1717239000000,1717239600000))<>53.01 THEN RAISE EXCEPTION 'points'; END IF;
 -- Points and distances stay as recorded.
 IF (SELECT count(*) FROM web1.legs(id))<>30 THEN RAISE EXCEPTION 'legs'; END IF;
 -- A new privacy zone beside the recorded way, on the road: gone at once, and also after matching again.
 INSERT INTO web1.zones(user_id,center,radius) VALUES(web1.tenant(),ST_Point(8.05,53.01,4326)::geography,300);
 IF EXISTS(SELECT FROM web1.roads_of(id,0,0,9e12::bigint)) THEN RAISE EXCEPTION 'zone'; END IF;
 SELECT * INTO STRICT y FROM web1.stale_roads('n1');
 PERFORM web1.road_finish(2024,y.base,y.version,'n1',ARRAY[w.digest]);
 PERFORM web1.refresh_ways(2024);
 IF EXISTS(SELECT FROM web1.roads_of(id,0,0,9e12::bigint)) OR (SELECT ST_NPoints(geom) FROM web1.ways WHERE level=14 ORDER BY started LIMIT 1)<>11 THEN RAISE EXCEPTION 'zone after matching'; END IF;
 DELETE FROM web1.zones;
 -- Switched off: recorded ways, nothing to do.
 INSERT INTO web1.settings(user_id,data) VALUES(web1.tenant(),'{"roads":false}');
 IF EXISTS(SELECT FROM web1.stale_roads('n1')) OR EXISTS(SELECT FROM web1.roads_of(id,0,0,9e12::bigint)) THEN RAISE EXCEPTION 'off'; END IF;
 PERFORM web1.refresh_ways(2024);
 IF (SELECT ST_NPoints(geom) FROM web1.ways WHERE level=14 ORDER BY started LIMIT 1)<>11 THEN RAISE EXCEPTION 'off ways'; END IF;
 UPDATE web1.settings SET data='{}';
 IF NOT EXISTS(SELECT FROM web1.stale_roads('n1')) THEN RAISE EXCEPTION 'on again'; END IF;
 -- Pieces that no longer exist take their lines along.
 PERFORM web1.road_finish(2024,y.base,y.version,'n1','{}');
 IF EXISTS(SELECT FROM web1.roads) THEN RAISE EXCEPTION 'leftovers'; END IF;
END $$;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000f2';
DO $$ BEGIN
 IF EXISTS(SELECT FROM web1.road_years) OR EXISTS(SELECT FROM web1.road_pieces) OR EXISTS(SELECT FROM web1.stale_roads('n1')) THEN RAISE EXCEPTION 'read leak'; END IF;
END $$;
ROLLBACK;
