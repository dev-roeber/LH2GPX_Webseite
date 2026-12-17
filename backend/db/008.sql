BEGIN;
ALTER TABLE web1.preview ADD COLUMN estimate real, ADD COLUMN dem_source text;
ALTER TABLE web1.points ADD COLUMN estimate real, ADD COLUMN dem_source text;
ALTER TABLE web1.points ADD CHECK ((estimate IS NULL)=(dem_source IS NULL) AND (estimate IS NULL OR altitude_m IS NULL));
CREATE OR REPLACE FUNCTION web1.legs(track uuid)
RETURNS TABLE(n int,seqno int,stamp timestamptz,geom geometry,height real,
              metres float8,seconds float8,reason text)
LANGUAGE sql STABLE AS $$
 WITH src AS (
 SELECT segment_no,seq,recorded_at,position,coalesce(altitude_m,estimate) AS altitude_m,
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
INSERT INTO web1.migrations VALUES(8);
COMMIT;
