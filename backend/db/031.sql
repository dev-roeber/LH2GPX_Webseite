BEGIN;
SET LOCAL lock_timeout='3s';
-- points_time was an exact copy of point_time (user_id,recorded_at) and never used.
DROP INDEX web1.points_time;
-- Caches of yearly data: "base" counts every change except plain point inserts, which only
-- touch the years they belong to. So live tracking never drops the cached years before it.
ALTER TABLE web1.map_version ADD COLUMN base bigint NOT NULL DEFAULT 1;
CREATE TABLE web1.year_versions(
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 year int,
 version bigint NOT NULL DEFAULT 1,
 PRIMARY KEY(user_id,year)
);
ALTER TABLE web1.year_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.year_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.year_versions TO web1_runtime USING(user_id=web1.tenant());
GRANT SELECT ON web1.year_versions TO web1_api;
CREATE OR REPLACE FUNCTION web1.invalidate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF web1.tenant() IS NOT NULL THEN
 INSERT INTO web1.map_version(user_id) VALUES(web1.tenant())
 ON CONFLICT(user_id) DO UPDATE SET version=web1.map_version.version+1,
  base=web1.map_version.base+CASE WHEN TG_TABLE_NAME='points' AND TG_OP='INSERT' THEN 0 ELSE 1 END;
 END IF;
 RETURN NULL;
END $$;
-- One day of margin on both sides covers local years in every time zone.
CREATE FUNCTION web1.years_touched() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 INSERT INTO web1.year_versions(user_id,year)
 SELECT DISTINCT f.user_id,extract(year FROM (f.recorded_at+d) AT TIME ZONE 'UTC')::int
 FROM fresh f,(VALUES(interval '-1 day'),(interval '1 day')) v(d) WHERE f.recorded_at IS NOT NULL
 ON CONFLICT(user_id,year) DO UPDATE SET version=web1.year_versions.version+1;
 RETURN NULL;
END $$;
CREATE TRIGGER years_changed AFTER INSERT ON web1.points
 REFERENCING NEW TABLE AS fresh FOR EACH STATEMENT EXECUTE FUNCTION web1.years_touched();
INSERT INTO web1.migrations(version) VALUES(31);
COMMIT;
