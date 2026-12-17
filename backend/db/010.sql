BEGIN;
CREATE TABLE web1.pairings (
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 id uuid DEFAULT gen_random_uuid(),session_hash bytea NOT NULL REFERENCES web1.sessions ON DELETE CASCADE,
 code bytea UNIQUE NOT NULL, claim bytea, device_name text,
 expires timestamptz NOT NULL DEFAULT now()+interval '120 seconds',
 PRIMARY KEY(user_id,id)
);
CREATE TABLE web1.receipts (
 user_id uuid,track_id uuid,device bytea NOT NULL,batch uuid NOT NULL,points int NOT NULL,
 PRIMARY KEY(user_id,device,batch),
 FOREIGN KEY(user_id,track_id) REFERENCES web1.tracks ON DELETE CASCADE
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['pairings','receipts'] LOOP
  EXECUTE format('ALTER TABLE web1.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE web1.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY isolation ON web1.%I TO web1_runtime USING (user_id=web1.tenant()) WITH CHECK (user_id=web1.tenant())',t);
 END LOOP;
END $$;
GRANT SELECT,INSERT,DELETE ON web1.pairings TO web1_api;
GRANT SELECT,INSERT ON web1.receipts TO web1_api;
ALTER TABLE web1.devices ADD COLUMN label text, ADD COLUMN enabled boolean NOT NULL DEFAULT false;
GRANT INSERT,UPDATE(enabled) ON web1.devices TO web1_api;
CREATE FUNCTION web1.claim_pair(pin bytea,device_name_arg text,credential bytea)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 UPDATE web1.pairings SET claim=credential,device_name=device_name_arg
 WHERE code=pin AND claim IS NULL AND expires>now() RETURNING true
$$;
CREATE FUNCTION web1.receiver(token bytea) RETURNS uuid LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 SELECT user_id FROM web1.devices WHERE token_digest=token AND enabled FOR SHARE
$$;
REVOKE ALL ON FUNCTION web1.claim_pair(bytea,text,bytea),web1.receiver(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.claim_pair(bytea,text,bytea),web1.receiver(bytea) TO web1_api;
INSERT INTO web1.migrations VALUES(10);
COMMIT;
