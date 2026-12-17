BEGIN;
CREATE ROLE web1_api LOGIN NOSUPERUSER NOBYPASSRLS;
GRANT web1_runtime TO web1_api;
CREATE TABLE web1.accounts(
 identity_hash bytea PRIMARY KEY CHECK(octet_length(identity_hash)=32),
 user_id uuid UNIQUE NOT NULL REFERENCES web1.users ON DELETE CASCADE,
 used_bytes bigint NOT NULL DEFAULT 0 CHECK(used_bytes BETWEEN 0 AND 1073741824)
);
CREATE TABLE web1.sessions(
 digest bytea PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES web1.users ON DELETE CASCADE,
 expires timestamptz NOT NULL DEFAULT now()+interval '12 hours'
);
CREATE INDEX session_expiry ON web1.sessions(expires);
CREATE TABLE web1.proofs(
 digest bytea PRIMARY KEY,
 expires timestamptz NOT NULL DEFAULT now()+interval '10 minutes'
);
CREATE TABLE web1.devices(
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 slot smallint CHECK(slot BETWEEN 1 AND 3),
 token_digest bytea UNIQUE NOT NULL,
 PRIMARY KEY(user_id, slot)
);
ALTER TABLE web1.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.devices FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.devices TO web1_runtime
 USING(user_id=web1.tenant()) WITH CHECK(user_id=web1.tenant());
GRANT SELECT,DELETE ON web1.devices TO web1_runtime;
CREATE FUNCTION web1.link_account(identity_key bytea, proof bytea, session_key bytea)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE uid uuid;
BEGIN
 DELETE FROM web1.proofs WHERE expires<=now();
 DELETE FROM web1.sessions WHERE expires<=now();
 INSERT INTO web1.proofs(digest) VALUES(proof);
 SELECT user_id INTO uid FROM web1.accounts WHERE identity_hash=identity_key;
 IF uid IS NULL THEN
  INSERT INTO web1.users DEFAULT VALUES RETURNING user_id INTO uid;
  INSERT INTO web1.accounts(identity_hash,user_id) VALUES(identity_key,uid);
 END IF;
 INSERT INTO web1.sessions(digest,user_id) VALUES(session_key,uid);
END $$;
CREATE FUNCTION web1.resolve_session(key bytea) RETURNS TABLE(uid uuid,used bigint)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.user_id,a.used_bytes FROM web1.sessions s JOIN web1.accounts a USING(user_id)
 WHERE s.digest=key AND s.expires>now()
$$;
CREATE FUNCTION web1.logout(key bytea) RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$ DELETE FROM web1.sessions WHERE digest=key $$;
CREATE FUNCTION web1.reserve(amount bigint) RETURNS boolean LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 UPDATE web1.accounts SET used_bytes=used_bytes+amount WHERE user_id=web1.tenant()
 AND amount BETWEEN 1 AND 1073741824-used_bytes RETURNING true
$$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA web1 FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.tenant() TO web1_runtime;
GRANT EXECUTE ON FUNCTION web1.link_account(bytea,bytea,bytea), web1.resolve_session(bytea),
 web1.logout(bytea),web1.reserve(bigint) TO web1_api;
INSERT INTO web1.migrations VALUES(2);
COMMIT;
