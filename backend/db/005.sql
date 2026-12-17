BEGIN;
CREATE TABLE web1.zones(
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 id uuid DEFAULT gen_random_uuid(),
 center geography(Point,4326) NOT NULL,
 radius int NOT NULL CHECK(radius BETWEEN 1 AND 100000),
 PRIMARY KEY(user_id,id)
);
CREATE INDEX zone_location ON web1.zones USING gist(center);
ALTER TABLE web1.zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.zones FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.zones TO web1_runtime USING(user_id=web1.tenant()) WITH CHECK(user_id=web1.tenant());
GRANT SELECT,INSERT,DELETE ON web1.zones TO web1_api;
CREATE VIEW web1.visible WITH (security_invoker=true) AS
 SELECT p.* FROM web1.points p WHERE NOT EXISTS(
 SELECT FROM web1.zones z WHERE z.user_id=p.user_id AND ST_DWithin(z.center,p.position::geography,z.radius));
GRANT SELECT ON web1.visible TO web1_api;
CREATE FUNCTION web1.legs(track uuid)
RETURNS TABLE(n int,seqno int,stamp timestamptz,geom geometry,height real,
              metres float8,seconds float8,reason text)
LANGUAGE sql STABLE AS $$
 WITH src AS (
 SELECT segment_no,seq,recorded_at,position,altitude_m,
 lag(position) OVER w prev,lag(recorded_at) OVER w prev_time
 FROM web1.points WHERE track_id=track WINDOW w AS (PARTITION BY segment_no ORDER BY seq)
 ), edges AS (
 SELECT *,ST_Distance(prev::geography,position::geography) d,
 extract(epoch FROM recorded_at-prev_time)::float8 dt
 FROM src WHERE NOT EXISTS(SELECT FROM web1.zones WHERE ST_DWithin(center,position::geography,radius))
 ), classified AS (
 SELECT *,CASE WHEN prev IS NULL THEN 'start'
 WHEN EXISTS(SELECT FROM web1.zones WHERE ST_DWithin(center,ST_MakeLine(prev,position)::geography,radius)) THEN 'private'
 WHEN dt<=0 OR dt>300 THEN 'gap'
 WHEN d/dt>1200.0/3.6 THEN 'jump' END why FROM edges
 )
 SELECT segment_no,seq,recorded_at,position,altitude_m,CASE WHEN why IS NULL THEN d ELSE 0 END,
 CASE WHEN why IS NULL THEN dt ELSE 0 END,why FROM classified ORDER BY segment_no,seq
$$;
REVOKE ALL ON FUNCTION web1.legs(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.legs(uuid) TO web1_api;
INSERT INTO web1.migrations VALUES(5);
COMMIT;
