BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='10s';
-- Preserve column order, caller's RLS and the original privacy-zone predicate.
CREATE OR REPLACE VIEW web1.visible WITH (security_invoker=true) AS
 SELECT p.user_id,p.track_id,p.segment_no,p.seq,p.recorded_at,p.position,
        p.altitude_m,p.estimate,p.dem_source
 FROM web1.points p WHERE NOT EXISTS(
 SELECT FROM web1.zones z WHERE z.user_id=p.user_id AND ST_DWithin(z.center,p.position::geography,z.radius));
SET LOCAL ROLE web1_api;
PREPARE verify_live AS SELECT recorded_at,ST_Y(position),ST_X(position),coalesce(altitude_m,estimate),dem_source FROM web1.visible JOIN web1.receipts USING(user_id,track_id) JOIN web1.devices ON token_digest=device WHERE enabled ORDER BY recorded_at DESC LIMIT 1;
DEALLOCATE verify_live;
RESET ROLE;
INSERT INTO web1.migrations(version) VALUES(11);
COMMIT;
