BEGIN;
SET LOCAL lock_timeout='3s';
-- Only act on the authenticated tenant; never accept an owner from the caller.
CREATE FUNCTION web1.settle_import(job uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE refund bigint;
BEGIN
 UPDATE web1.imports SET state='done' WHERE user_id=web1.tenant() AND id=job AND state='preview'
 RETURNING greatest(size-total::bigint*256,0) INTO STRICT refund;
 UPDATE web1.accounts SET used_bytes=used_bytes-refund WHERE user_id=web1.tenant();
END $$;
CREATE FUNCTION web1.remove_import(job uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); bytes bigint;
BEGIN
 DELETE FROM web1.imports WHERE user_id=owner_id AND id=job AND state='done'
 RETURNING total::bigint*256 INTO bytes;
 IF NOT FOUND THEN RETURN false; END IF;
 DELETE FROM web1.tracks WHERE user_id=owner_id AND track_id=job;
 DELETE FROM web1.daily WHERE user_id=owner_id;
 UPDATE web1.accounts SET used_bytes=used_bytes-bytes WHERE user_id=owner_id;
 RETURN true;
END $$;
CREATE FUNCTION web1.remove_account(session_key bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant();
BEGIN
 IF NOT EXISTS (SELECT FROM web1.sessions WHERE digest=session_key AND user_id=owner_id AND expires>now()) THEN
  RETURN false;
 END IF;
 -- Avoid recreating a map-version row during cascading point/zone deletes.
 PERFORM set_config('web1.user_id','',true);
 DELETE FROM web1.users WHERE user_id=owner_id;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION web1.settle_import(uuid),web1.remove_import(uuid),web1.remove_account(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.settle_import(uuid),web1.remove_import(uuid),web1.remove_account(bytea) TO web1_api;
INSERT INTO web1.migrations(version) VALUES(12);
COMMIT;
