BEGIN;
SET LOCAL lock_timeout='3s';
-- Additive: live progress of the server check (phase and fraction 0..1).
ALTER TABLE web1.imports ADD COLUMN phase text CHECK(length(phase)<=20),
  ADD COLUMN progress real CHECK(progress BETWEEN 0 AND 1);
INSERT INTO web1.migrations(version) VALUES(16);
COMMIT;
