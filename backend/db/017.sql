BEGIN;
SET LOCAL lock_timeout='3s';
-- Additive: photos belong to a local day and optionally to a track (matched in the browser by EXIF time and GPS).
ALTER TABLE web1.photos ADD COLUMN day date, ADD COLUMN name text CHECK(length(name)<=200),
  ADD COLUMN taken timestamptz CHECK(isfinite(taken)), ADD COLUMN track text CHECK(length(track)<=80),
  ADD COLUMN dist integer CHECK(dist BETWEEN 0 AND 100000);
CREATE INDEX photo_day ON web1.photos(user_id,day);
INSERT INTO web1.migrations(version) VALUES(17);
COMMIT;
