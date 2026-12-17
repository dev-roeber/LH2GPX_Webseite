BEGIN;
ALTER TABLE web1.preview ADD COLUMN segment integer NOT NULL DEFAULT 0, ADD COLUMN altitude real;
ALTER TABLE web1.imports ADD COLUMN touched timestamptz NOT NULL DEFAULT now();
CREATE INDEX expiry ON web1.imports(touched) WHERE state<>'done';
CREATE FUNCTION web1.expire_uploads() RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 WITH stale AS (
 SELECT user_id,id FROM web1.imports WHERE state<>'done' AND touched<=now()-interval '7 days'
 ORDER BY touched FOR UPDATE SKIP LOCKED LIMIT 10),
 removed AS (DELETE FROM web1.imports i USING stale s WHERE i.user_id=s.user_id AND i.id=s.id RETURNING i.user_id,i.size),
 totals AS (SELECT user_id,sum(size) bytes FROM removed GROUP BY user_id)
 UPDATE web1.accounts a SET used_bytes=a.used_bytes-t.bytes FROM totals t WHERE a.user_id=t.user_id
$$;
REVOKE ALL ON FUNCTION web1.expire_uploads() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.expire_uploads() TO web1_api;
INSERT INTO web1.migrations VALUES(4);
COMMIT;
