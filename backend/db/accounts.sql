BEGIN;
SET LOCAL ROLE web1_api;
SELECT web1.link_account(sha256('a'),sha256('proof'),sha256('session'));
DO $$
DECLARE uid uuid;
BEGIN
 SELECT s.uid INTO STRICT uid FROM web1.resolve_session(sha256('session')) s;
 PERFORM set_config('web1.user_id',uid::text,true);
 IF web1.reserve(1073741824) IS NOT TRUE OR web1.reserve(1) IS TRUE OR web1.reserve(-1) IS TRUE THEN
  RAISE EXCEPTION 'quota'; END IF;
 BEGIN
  PERFORM web1.link_account(sha256('a'),sha256('proof'),sha256('replay'));
  RAISE EXCEPTION 'replay';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 PERFORM web1.logout(sha256('session'));
 IF EXISTS(SELECT FROM web1.resolve_session(sha256('session'))) THEN RAISE EXCEPTION 'logout'; END IF;
END $$;
ROLLBACK;
