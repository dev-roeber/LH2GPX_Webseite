BEGIN;
SET LOCAL lock_timeout='3s';
ALTER TABLE web1.imports ADD COLUMN quality jsonb;
INSERT INTO web1.migrations(version) VALUES(28);
COMMIT;
