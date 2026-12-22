BEGIN;
SET LOCAL lock_timeout='3s';
-- Transferred bytes of the website, one row per hour and kind. No addresses, paths or accounts.
CREATE TABLE web1.traffic(
 hour timestamptz NOT NULL CHECK(hour=date_trunc('hour',hour)),
 kind text NOT NULL CHECK(kind IN ('page','code','media','geo','api','other')),
 sent bigint NOT NULL DEFAULT 0 CHECK(sent>=0),
 received bigint NOT NULL DEFAULT 0 CHECK(received>=0),
 requests bigint NOT NULL DEFAULT 0 CHECK(requests>=0),
 PRIMARY KEY(hour,kind)
);
GRANT SELECT,INSERT,UPDATE ON web1.traffic TO web1_api;
INSERT INTO web1.migrations(version) VALUES(30);
COMMIT;
