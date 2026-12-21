BEGIN;
SET LOCAL lock_timeout='3s';
ALTER TABLE web1.points ADD COLUMN accuracy_m real CHECK (accuracy_m BETWEEN 0 AND 100000);
INSERT INTO web1.migrations(version) VALUES(29);
COMMIT;
