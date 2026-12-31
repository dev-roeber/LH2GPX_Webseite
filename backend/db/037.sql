BEGIN;
SET LOCAL lock_timeout='3s';

-- Notices of the account, the same on the website and in the apps. The key says what a notice is about and is
-- worked out alike everywhere (memory:2026-12-31, month:2026-12, recording:<client id>), so nothing appears twice.
-- read_at and dismissed_at are only ever set, never taken back.
CREATE TABLE web1.notices(
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 key text CHECK(key ~ '^[a-z][a-z_]{0,19}:[A-Za-z0-9:._-]{1,80}$'),
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 body text NOT NULL DEFAULT '' CHECK(length(body)<=500),
 link text CHECK(length(link)<=120),
 created timestamptz NOT NULL DEFAULT now(),
 due timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 dismissed_at timestamptz,
 PRIMARY KEY(user_id,key)
);
CREATE INDEX notices_due ON web1.notices(user_id,due);
ALTER TABLE web1.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.notices FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.notices TO web1_runtime USING(user_id=web1.tenant()) WITH CHECK(user_id=web1.tenant());
GRANT SELECT,INSERT,DELETE,UPDATE(title,body,link,due,read_at,dismissed_at) ON web1.notices TO web1_api;

-- A finished or failed import tells the owner on every device.
CREATE FUNCTION web1.import_notice() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 INSERT INTO web1.notices(user_id,key,title,body,link) VALUES(NEW.user_id,'import:'||NEW.id||':'||NEW.state,
  CASE NEW.state WHEN 'done' THEN 'Import fertig' ELSE 'Import fehlgeschlagen' END,
  coalesce(nullif(NEW.name,''),'Datei')||CASE NEW.state WHEN 'done' THEN ' ist jetzt in deinem Webkonto.'
   ELSE ' konnte nicht gelesen werden.' END,'import='||NEW.id)
 ON CONFLICT(user_id,key) DO NOTHING;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION web1.import_notice() FROM PUBLIC;
CREATE TRIGGER notice AFTER UPDATE OF state ON web1.imports FOR EACH ROW
 WHEN (NEW.state IS DISTINCT FROM OLD.state AND NEW.state IN('done','failed')) EXECUTE FUNCTION web1.import_notice();

INSERT INTO web1.migrations(version) VALUES(37);
COMMIT;
