BEGIN;
CREATE TABLE web1.imports (
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 id uuid DEFAULT gen_random_uuid(),
 size bigint NOT NULL CHECK(size BETWEEN 1 AND 1073741824),
 received bigint NOT NULL DEFAULT 0 CHECK(received BETWEEN 0 AND size),
 state text NOT NULL DEFAULT 'upload' CHECK(state IN ('upload','queued','running','preview','failed','done')),
 created timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0,
 lease timestamptz,
 total integer NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id,id)
);
CREATE INDEX import_queue ON web1.imports(state,created);
CREATE TABLE web1.chunks (
 user_id uuid, id uuid, start_byte bigint, content bytea NOT NULL,
 PRIMARY KEY(user_id,id,start_byte),
 FOREIGN KEY(user_id,id) REFERENCES web1.imports ON DELETE CASCADE
);
CREATE TABLE web1.preview (
 user_id uuid, id uuid, seq integer, recorded_at timestamptz NOT NULL,
 position geometry(Point,4326) NOT NULL,
 PRIMARY KEY(user_id,id,seq),
 UNIQUE(user_id,id,recorded_at,position),
 FOREIGN KEY(user_id,id) REFERENCES web1.imports ON DELETE CASCADE
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['imports','chunks','preview'] LOOP
  EXECUTE format('ALTER TABLE web1.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE web1.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY isolation ON web1.%I TO web1_runtime USING (user_id=web1.tenant()) WITH CHECK (user_id=web1.tenant())',t);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON web1.%I TO web1_api',t);
 END LOOP;
END $$;
CREATE FUNCTION web1.cancel_import(job uuid) RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 WITH removed AS (DELETE FROM web1.imports WHERE user_id=web1.tenant() AND id=job AND state<>'done' RETURNING size)
 UPDATE web1.accounts SET used_bytes=used_bytes-removed.size FROM removed WHERE user_id=web1.tenant()
$$;
CREATE FUNCTION web1.claim() RETURNS TABLE(owner_id uuid, job uuid, attempt int)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 WITH next AS (SELECT user_id,id FROM web1.imports WHERE state='queued' OR (state='running' AND lease<now())
 ORDER BY created FOR UPDATE SKIP LOCKED LIMIT 1)
 UPDATE web1.imports i SET state='running',attempts=attempts+1,lease=now()+interval '10 minutes'
 FROM next WHERE i.id=next.id AND i.user_id=next.user_id RETURNING i.user_id,i.id,i.attempts
$$;
REVOKE ALL ON FUNCTION web1.cancel_import(uuid),web1.claim() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.cancel_import(uuid),web1.claim() TO web1_api;
INSERT INTO web1.migrations VALUES(3);
COMMIT;
