BEGIN;
INSERT INTO web1.users VALUES ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
SET LOCAL ROLE web1_runtime;
DO $$
BEGIN
 IF EXISTS(SELECT FROM web1.users) THEN RAISE EXCEPTION 'missing tenant'; END IF;
END $$;
SET LOCAL web1.user_id='00000000-0000-0000-0000-000000000001';
INSERT INTO web1.tracks SELECT user_id, user_id FROM web1.users;
INSERT INTO web1.segments SELECT user_id,track_id,0 FROM web1.tracks;
INSERT INTO web1.points SELECT user_id,track_id,0,0,now(),ST_Point(1,2,4326) FROM web1.tracks;
DO $$
BEGIN
 IF (SELECT count(*) FROM web1.points WHERE ST_Intersects(position,ST_MakeEnvelope(0,0,3,3,4326)))<>1 THEN RAISE EXCEPTION 'geo'; END IF;
 BEGIN
  UPDATE web1.points SET position=ST_Point(181,0,4326);
  RAISE EXCEPTION 'invalid longitude';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SET LOCAL web1.user_id='00000000-0000-0000-0000-000000000002';
DO $$
BEGIN
 IF EXISTS(SELECT FROM web1.points) OR EXISTS(SELECT FROM web1.tracks) OR EXISTS(SELECT FROM web1.segments)
 OR (SELECT count(*) FROM web1.users)<>1 THEN RAISE EXCEPTION 'read leak'; END IF;
 BEGIN
  INSERT INTO web1.tracks(user_id) VALUES ('00000000-0000-0000-0000-000000000001');
  RAISE EXCEPTION 'write leak';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 DELETE FROM web1.points;
 IF FOUND THEN RAISE EXCEPTION 'delete leak'; END IF;
END $$;
ROLLBACK;
DO $$ BEGIN
 IF web1.tenant() IS NOT NULL OR EXISTS(SELECT FROM web1.users) THEN RAISE EXCEPTION 'rollback'; END IF;
END $$;
