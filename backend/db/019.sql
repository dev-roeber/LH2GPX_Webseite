BEGIN;
SET LOCAL lock_timeout='3s';
-- Additive: number of parsed points already stored in preview; a retried import resumes there.
ALTER TABLE web1.imports ADD COLUMN checkpoint integer NOT NULL DEFAULT 0 CHECK(checkpoint>=0);
INSERT INTO web1.migrations(version) VALUES(19);
COMMIT;
