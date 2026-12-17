BEGIN;
SET LOCAL lock_timeout='3s';
-- Public share links. Only a frozen, privacy-filtered snapshot is stored; the
-- token itself is never stored, only its SHA-256 digest.
CREATE TABLE web1.shares (
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 id uuid DEFAULT gen_random_uuid(),
 digest bytea NOT NULL UNIQUE CHECK(length(digest)=32),
 kind text NOT NULL CHECK(kind IN ('track','wrapped')),
 track_id uuid,
 year int CHECK(year BETWEEN 1001 AND 9998),
 title text NOT NULL DEFAULT '' CHECK(length(title)<=80),
 payload jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL CHECK(expires_at<=created_at+interval '366 days'),
 PRIMARY KEY(user_id,id),
 FOREIGN KEY(user_id,track_id) REFERENCES web1.tracks ON DELETE CASCADE,
 CHECK((kind='track')=(track_id IS NOT NULL) AND (kind='wrapped')=(year IS NOT NULL))
);
CREATE INDEX share_expiry ON web1.shares(expires_at);
ALTER TABLE web1.shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.shares FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.shares TO web1_runtime USING(user_id=web1.tenant()) WITH CHECK(user_id=web1.tenant());
GRANT SELECT,INSERT,DELETE ON web1.shares TO web1_api;
-- Anonymous read by token digest; nothing else of the owner is reachable.
CREATE FUNCTION web1.shared(key bytea)
RETURNS TABLE(kind text,title text,payload jsonb,created_at timestamptz,expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT kind,title,payload,created_at,expires_at FROM web1.shares
 WHERE digest=key AND expires_at>now()
$$;
CREATE FUNCTION web1.expire_shares() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 DELETE FROM web1.shares WHERE expires_at<=now()
$$;
-- A new privacy zone invalidates every track snapshot of that owner, because
-- the snapshot was filtered with the old zones.
CREATE FUNCTION web1.zone_drops_shares() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 DELETE FROM web1.shares WHERE user_id=NEW.user_id AND kind='track';
 RETURN NEW;
END $$;
CREATE TRIGGER drop_shares AFTER INSERT ON web1.zones FOR EACH ROW EXECUTE FUNCTION web1.zone_drops_shares();
REVOKE ALL ON FUNCTION web1.shared(bytea),web1.expire_shares(),web1.zone_drops_shares() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.shared(bytea),web1.expire_shares() TO web1_api;
INSERT INTO web1.migrations(version) VALUES(14);
COMMIT;
