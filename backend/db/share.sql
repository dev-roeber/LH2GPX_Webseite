BEGIN;
INSERT INTO web1.users VALUES ('00000000-0000-0000-0000-0000000000a1'),('00000000-0000-0000-0000-0000000000a2');
SET LOCAL ROLE web1_api;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000a1';
INSERT INTO web1.tracks VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1');
INSERT INTO web1.shares(user_id,digest,kind,track_id,payload,expires_at)
 VALUES (web1.tenant(),sha256('t1'),'track','00000000-0000-0000-0000-0000000000b1','{}',now()+interval '1 day');
INSERT INTO web1.shares(user_id,digest,kind,year,payload,expires_at)
 VALUES (web1.tenant(),sha256('t2'),'wrapped',2026,'{}',now()+interval '1 day');
DO $$
BEGIN
 IF (SELECT count(*) FROM web1.shared(sha256('t1')))<>1 THEN RAISE EXCEPTION 'public read'; END IF;
 BEGIN
  INSERT INTO web1.shares(user_id,digest,kind,year,payload,expires_at)
   VALUES (web1.tenant(),sha256('t3'),'wrapped',2026,'{}',now()+interval '2 years');
  RAISE EXCEPTION 'expiry unchecked';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000a2';
DO $$
BEGIN
 IF EXISTS(SELECT FROM web1.shares) THEN RAISE EXCEPTION 'read leak'; END IF;
 DELETE FROM web1.shares;
 IF FOUND THEN RAISE EXCEPTION 'delete leak'; END IF;
 BEGIN
  INSERT INTO web1.shares(user_id,digest,kind,year,payload,expires_at)
   VALUES ('00000000-0000-0000-0000-0000000000a1',sha256('t4'),'wrapped',2026,'{}',now()+interval '1 day');
  RAISE EXCEPTION 'write leak';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM web1.shared(sha256('t2')))<>1 THEN RAISE EXCEPTION 'token read'; END IF;
END $$;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000a1';
INSERT INTO web1.zones(user_id,center,radius) VALUES (web1.tenant(),ST_Point(0,0,4326)::geography,100);
DO $$
BEGIN
 IF EXISTS(SELECT FROM web1.shared(sha256('t1'))) THEN RAISE EXCEPTION 'zone kept track share'; END IF;
 IF NOT EXISTS(SELECT FROM web1.shared(sha256('t2'))) THEN RAISE EXCEPTION 'zone dropped review'; END IF;
END $$;
DELETE FROM web1.tracks;
ROLLBACK;
