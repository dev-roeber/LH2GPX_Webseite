BEGIN;
CREATE TABLE web1.daily (
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 day date, metres float8 NOT NULL, seconds float8 NOT NULL,
 PRIMARY KEY(user_id,day)
);
ALTER TABLE web1.daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.daily FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.daily TO web1_runtime USING(user_id=web1.tenant()) WITH CHECK(user_id=web1.tenant());
GRANT SELECT,DELETE,INSERT ON web1.daily TO web1_api;
ALTER TABLE web1.map_version ADD COLUMN calculated bigint;
GRANT UPDATE(calculated) ON web1.map_version TO web1_api;
CREATE FUNCTION web1.refresh_daily() RETURNS void LANGUAGE plpgsql AS $$
DECLARE v bigint;
BEGIN
 SELECT version INTO v FROM web1.map_version WHERE calculated IS DISTINCT FROM version FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 DELETE FROM web1.daily WHERE user_id=web1.tenant();
 INSERT INTO web1.daily
 WITH legs AS (
 SELECT stamp AT TIME ZONE 'UTC' finish, seconds, metres
 FROM web1.tracks CROSS JOIN LATERAL web1.legs(track_id) WHERE seconds>0
 ), split AS (
 SELECT finish,seconds,metres,finish-seconds*interval '1 second' AS start_at FROM legs
 ), portions AS (
 SELECT boundary::date AS day,metres/seconds speed,
 extract(epoch FROM least(finish,boundary+interval '1 day')-greatest(start_at,boundary)) duration
 FROM split CROSS JOIN LATERAL generate_series(date_trunc('day',start_at),date_trunc('day',finish),interval '1 day') boundary
 )
 SELECT web1.tenant(),day,sum(speed*duration),sum(duration) FROM portions WHERE duration>0 GROUP BY day;
 UPDATE web1.map_version SET calculated=v WHERE version=v;
END $$;
REVOKE ALL ON FUNCTION web1.refresh_daily() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION web1.refresh_daily() TO web1_api;
INSERT INTO web1.migrations VALUES(7);
COMMIT;
