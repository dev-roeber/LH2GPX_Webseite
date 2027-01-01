BEGIN;
INSERT INTO web1.users VALUES ('00000000-0000-0000-0000-0000000000d3');
SET LOCAL ROLE web1_api;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000d3';
INSERT INTO web1.tracks VALUES (web1.tenant(),'00000000-0000-0000-0000-0000000000e3');
INSERT INTO web1.segments SELECT web1.tenant(),'00000000-0000-0000-0000-0000000000e3',i FROM generate_series(0,2) i;
-- One point every 10 s, x and y in metres around 53 N 8 E.
CREATE FUNCTION pg_temp.fix(seg int,n int,x float8,y float8) RETURNS void LANGUAGE sql AS $$
 INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
 VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000e3',seg,n,'2024-06-02 10:00Z'::timestamptz+seg*interval '3 hours'+n*interval '10 seconds',
  ST_Point(8+x/66919.0,53+y/111195.0,4326))
$$;
CREATE FUNCTION pg_temp.metres(seg int) RETURNS float8 LANGUAGE sql AS $$
 SELECT sum(metres) FROM web1.legs('00000000-0000-0000-0000-0000000000e3') WHERE n=seg
$$;
DO $$
DECLARE i int; one text;
BEGIN
 -- Eleven minutes on the sofa, sent one by one, then 300 m on foot: only the walk counts, in one straight line from there.
 FOR i IN 0..66 LOOP PERFORM pg_temp.fix(0,i,8*sin(i*2.1),8*cos(i*1.3)); END LOOP;
 IF pg_temp.metres(0)<>0 THEN RAISE EXCEPTION 'at rest: %',pg_temp.metres(0); END IF;
 FOR i IN 67..96 LOOP PERFORM pg_temp.fix(0,i,(i-66)*10+20,0); END LOOP;
 IF pg_temp.metres(0) NOT BETWEEN 300 AND 335 THEN RAISE EXCEPTION 'walk after rest: %',pg_temp.metres(0); END IF;
 -- Strolling at 1 km/h is no rest.
 FOR i IN 0..120 LOOP PERFORM pg_temp.fix(1,i,i*2.8,0); END LOOP;
 IF pg_temp.metres(1) NOT BETWEEN 330 AND 342 THEN RAISE EXCEPTION 'stroll: %',pg_temp.metres(1); END IF;
 -- Two minutes at a traffic light keep the rule out.
 FOR i IN 0..12 LOOP PERFORM pg_temp.fix(2,i,CASE WHEN i%2=0 THEN 5 ELSE 0 END,0); END LOOP;
 IF pg_temp.metres(2) NOT BETWEEN 59 AND 61 THEN RAISE EXCEPTION 'two minutes: %',pg_temp.metres(2); END IF;
 -- Marked one by one is the same as marked all at once.
 SELECT string_agg(segment_no||'.'||seq,',' ORDER BY segment_no,seq) INTO one FROM web1.clean WHERE still;
 IF (SELECT count(*) FROM web1.clean WHERE still)<>66 THEN RAISE EXCEPTION 'marks: %',one; END IF;
END $$;
RESET ROLE;
DO $$
DECLARE before text; BEGIN
 SELECT string_agg(segment_no||'.'||seq,',' ORDER BY segment_no,seq) INTO before FROM web1.points WHERE track_id='00000000-0000-0000-0000-0000000000e3' AND still;
 PERFORM web1.mark_still(user_id,track_id,segment_no,0) FROM web1.segments WHERE track_id='00000000-0000-0000-0000-0000000000e3';
 IF before IS DISTINCT FROM (SELECT string_agg(segment_no||'.'||seq,',' ORDER BY segment_no,seq) FROM web1.points WHERE track_id='00000000-0000-0000-0000-0000000000e3' AND still) THEN RAISE EXCEPTION 'one by one differs'; END IF;
END $$;
ROLLBACK;
