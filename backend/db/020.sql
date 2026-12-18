BEGIN;
SET LOCAL lock_timeout='3s';
-- Error monitoring without personal data: one row per fingerprint (kind+message+place), counted.
CREATE TABLE web1.errors(
 fingerprint text PRIMARY KEY CHECK(length(fingerprint)=64),
 kind text NOT NULL CHECK(kind IN ('client','api')),
 message text NOT NULL CHECK(length(message)<=500),
 place text NOT NULL DEFAULT '' CHECK(length(place)<=300),
 release text NOT NULL DEFAULT '' CHECK(length(release)<=40),
 count integer NOT NULL DEFAULT 1,
 first timestamptz NOT NULL DEFAULT now(),
 last timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX errors_last ON web1.errors(last DESC);
GRANT SELECT,INSERT,UPDATE ON web1.errors TO web1_api;
INSERT INTO web1.migrations(version) VALUES(20);
COMMIT;
