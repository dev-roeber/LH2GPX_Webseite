BEGIN;
SET LOCAL lock_timeout='3s';
-- Additive: original file name of an upload for the import overview.
ALTER TABLE web1.imports ADD COLUMN name text CHECK(length(name)<=200);
INSERT INTO web1.migrations(version) VALUES(15);
COMMIT;
