BEGIN;
CREATE TABLE web1.photos (
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 id uuid DEFAULT gen_random_uuid(), created timestamptz NOT NULL DEFAULT now(),
 content bytea NOT NULL,
 PRIMARY KEY(user_id,id)
);
CREATE TABLE web1.exports (
 user_id uuid,track_id uuid,id uuid DEFAULT gen_random_uuid(),format text NOT NULL,
 estimated boolean NOT NULL,version bigint,content bytea,
 state text NOT NULL DEFAULT 'queued',created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,id),
 FOREIGN KEY(user_id,track_id) REFERENCES web1.tracks ON DELETE CASCADE
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['photos','exports'] LOOP
  EXECUTE format('ALTER TABLE web1.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE web1.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY isolation ON web1.%I TO web1_runtime USING (user_id=web1.tenant()) WITH CHECK (user_id=web1.tenant())',t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON web1.%I TO web1_api',t);
 END LOOP;
END $$;
CREATE FUNCTION web1.export_next() RETURNS TABLE(owner_id uuid,job uuid)
 LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT user_id,id FROM web1.exports WHERE state='queued' ORDER BY created FOR UPDATE SKIP LOCKED LIMIT 1
$$;
CREATE FUNCTION web1.expire_exports() RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 DELETE FROM web1.exports WHERE created<now()-interval '1 hour'
$$;
CREATE FUNCTION web1.remove_photo(photo uuid) RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 WITH removed AS (DELETE FROM web1.photos WHERE user_id=web1.tenant() AND id=photo RETURNING octet_length(content) bytes)
 UPDATE web1.accounts SET used_bytes=used_bytes-removed.bytes FROM removed WHERE user_id=web1.tenant()
$$;
REVOKE ALL ON FUNCTION web1.export_next(),web1.expire_exports(),web1.remove_photo(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.export_next(),web1.expire_exports(),web1.remove_photo(uuid) TO web1_api;
INSERT INTO web1.migrations VALUES(9);
COMMIT;
