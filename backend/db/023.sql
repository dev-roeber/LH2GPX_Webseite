BEGIN;
SET LOCAL lock_timeout='3s';
-- Place names from the self-hosted Photon geocoder, cached per ~100 m cell (visit positions rounded to 3 decimals).
-- Public map data only, no user id. Filled on the host by backend/ops/geonames.sh.
CREATE TABLE web1.geonames(
 lat numeric(6,3) NOT NULL CHECK(lat BETWEEN -90 AND 90),
 lon numeric(6,3) NOT NULL CHECK(lon BETWEEN -180 AND 180),
 name text NOT NULL DEFAULT '' CHECK(length(name)<=160),
 at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(lat,lon)
);
GRANT SELECT ON web1.geonames TO web1_api;
INSERT INTO web1.migrations(version) VALUES(23);
COMMIT;
