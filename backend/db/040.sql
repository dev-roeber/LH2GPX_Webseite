BEGIN;
SET LOCAL lock_timeout='3s';

-- Pairing without refreshing by hand. Additive: apps that only send code and name pair as before.
ALTER TABLE web1.pairings ADD COLUMN platform text CHECK(platform IN ('ios','android')), ADD COLUMN model text CHECK(length(model)<=48);
ALTER TABLE web1.devices ADD COLUMN platform text CHECK(platform IN ('ios','android')), ADD COLUMN model text CHECK(length(model)<=48),
 ADD COLUMN paired_at timestamptz;
ALTER TABLE web1.devices ALTER COLUMN paired_at SET DEFAULT now();

-- Last sync per device in a table of its own: web1.syncer() holds a share lock on the device row, so writing there
-- would make parallel requests of one app wait for each other.
CREATE TABLE web1.device_seen(
 user_id uuid, slot smallint, seen timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,slot), FOREIGN KEY(user_id,slot) REFERENCES web1.devices ON DELETE CASCADE
);
ALTER TABLE web1.device_seen ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.device_seen FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.device_seen TO web1_runtime USING(user_id=web1.tenant()) WITH CHECK(user_id=web1.tenant());
GRANT SELECT,INSERT,UPDATE ON web1.device_seen TO web1_api;

-- Claims a code and says why it failed. The owner gets five minutes from the claim on to confirm.
CREATE FUNCTION web1.claim_device(pin bytea,device_name_arg text,credential bytea,platform_arg text,model_arg text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE p web1.pairings;
BEGIN
 SELECT * INTO p FROM web1.pairings WHERE code=pin FOR UPDATE;
 IF NOT FOUND THEN RETURN 'unknown'; END IF;
 IF p.expires<=now() THEN RETURN 'expired'; END IF;
 IF p.claim IS NOT NULL THEN RETURN 'used'; END IF;
 IF (SELECT count(*) FROM web1.devices WHERE user_id=p.user_id)>=3 THEN RETURN 'full'; END IF;
 UPDATE web1.pairings SET claim=credential,device_name=device_name_arg,platform=platform_arg,model=model_arg,
  expires=now()+interval '5 minutes' WHERE user_id=p.user_id AND id=p.id;
 RETURN 'ok';
END $$;
-- What a token stands for: a request that waits for the owner, a paired device, or nothing (no row).
CREATE FUNCTION web1.device_state(token bytea)
RETURNS TABLE(owner uuid,state text,expires timestamptz,label text,sync boolean,tracking boolean)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT user_id,'ready',NULL::timestamptz,label,sync,enabled FROM web1.devices WHERE token_digest=token
 UNION ALL SELECT user_id,'pending',expires,device_name,false,false FROM web1.pairings WHERE claim=token AND expires>now()
 LIMIT 1
$$;
REVOKE ALL ON FUNCTION web1.claim_device(bytea,text,bytea,text,text),web1.device_state(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.claim_device(bytea,text,bytea,text,text),web1.device_state(bytea) TO web1_api;

-- Wake the waiting page and the waiting app (opaque routing key only, see 022.sql).
CREATE TRIGGER notify_live_pairings AFTER UPDATE OR DELETE ON web1.pairings
 FOR EACH ROW EXECUTE FUNCTION web1.notify_live();
CREATE TRIGGER notify_live_allowed AFTER UPDATE OF sync ON web1.devices
 FOR EACH ROW EXECUTE FUNCTION web1.notify_live();
INSERT INTO web1.migrations(version) VALUES(40);
COMMIT;
