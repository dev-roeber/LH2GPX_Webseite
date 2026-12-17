BEGIN;
CREATE TABLE web1.map_version (user_id uuid PRIMARY KEY REFERENCES web1.users ON DELETE CASCADE,
 version bigint NOT NULL DEFAULT 1);
ALTER TABLE web1.map_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.map_version FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.map_version TO web1_runtime USING(user_id=web1.tenant());
GRANT SELECT ON web1.map_version TO web1_api;
CREATE FUNCTION web1.invalidate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF web1.tenant() IS NOT NULL THEN
 INSERT INTO web1.map_version(user_id) VALUES(web1.tenant())
 ON CONFLICT(user_id) DO UPDATE SET version=web1.map_version.version+1;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER changed AFTER INSERT OR UPDATE OR DELETE ON web1.points
 FOR EACH STATEMENT EXECUTE FUNCTION web1.invalidate();
CREATE TRIGGER changed AFTER INSERT OR UPDATE OR DELETE ON web1.zones
 FOR EACH STATEMENT EXECUTE FUNCTION web1.invalidate();
CREATE FUNCTION web1.tile(z int,x int,y int,first_at timestamptz,last_at timestamptz)
RETURNS bytea LANGUAGE sql STABLE AS $$
 WITH tile AS (SELECT ST_TileEnvelope(z,x,y) bounds),
 source AS (SELECT ST_Transform(position,3857) p,bounds FROM web1.visible,tile
 WHERE position && ST_Transform(bounds,4326)
 AND recorded_at>=first_at AND recorded_at<last_at),
 cells AS (SELECT ST_SnapToGrid(p,40075016.68557849/(2^z*128)) cell,
 count(*) weight FROM source GROUP BY 1),
 features AS (SELECT weight,ST_AsMVTGeom(cell,bounds,4096,0,true) geom FROM cells,tile)
 SELECT ST_AsMVT(features,'heat',4096,'geom') FROM features
$$;
REVOKE ALL ON FUNCTION web1.tile(int,int,int,timestamptz,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.tile(int,int,int,timestamptz,timestamptz) TO web1_api;
INSERT INTO web1.migrations VALUES(6);
COMMIT;
