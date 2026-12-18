BEGIN;
INSERT INTO web1.users(user_id) VALUES ('00000000-0000-0000-0000-0000000000e1'),('00000000-0000-0000-0000-0000000000e2');
SET LOCAL ROLE web1_api;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000e1';
INSERT INTO web1.tracks(user_id,track_id) VALUES
 (web1.tenant(),'00000000-0000-0000-0000-0000000000f1'),
 (web1.tenant(),'00000000-0000-0000-0000-0000000000f2');
INSERT INTO web1.segments SELECT user_id,track_id,0 FROM web1.tracks;
INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
 VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000f1',0,0,'2023-02-01T10:00:00Z',ST_Point(-20,41,4326));
DO $$
BEGIN
 BEGIN
  INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
   VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000f2',0,0,'2023-02-01T10:00:00Z',ST_Point(-20,41,4326));
  RAISE EXCEPTION 'new duplicate was not rejected';
 EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
INSERT INTO web1.imports(user_id,id,size,state)
 VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000f2',1,'done');
INSERT INTO web1.point_refs VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000f2',0,0,'00000000-0000-0000-0000-0000000000f1',0,0);
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000e2';
DO $$
BEGIN
 IF EXISTS(SELECT FROM web1.point_refs) THEN RAISE EXCEPTION 'source reference leaked'; END IF;
END $$;
INSERT INTO web1.tracks(user_id,track_id) VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000f1');
INSERT INTO web1.segments SELECT user_id,track_id,0 FROM web1.tracks;
INSERT INTO web1.points(user_id,track_id,segment_no,seq,recorded_at,position)
 VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000f1',0,0,'2023-02-01T10:00:00Z',ST_Point(-20,41,4326));
DO $$
BEGIN
 IF (SELECT count(*) FROM web1.points)<>1 THEN RAISE EXCEPTION 'tenant-isolated identity failed'; END IF;
END $$;
ROLLBACK;
