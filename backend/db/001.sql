BEGIN;
CREATE EXTENSION IF NOT EXISTS postgis;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE ROLE web1_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE SCHEMA web1;
GRANT USAGE ON SCHEMA web1 TO web1_runtime;
CREATE TABLE web1.migrations(version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION web1.tenant() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('web1.user_id', true),'')::uuid $$;
CREATE TABLE web1.users (
 user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE web1.tracks (
 user_id uuid REFERENCES web1.users ON DELETE CASCADE,
 track_id uuid DEFAULT gen_random_uuid(),
 PRIMARY KEY(user_id,track_id)
);
CREATE TABLE web1.segments (
 user_id uuid, track_id uuid, segment_no integer CHECK(segment_no>=0),
 PRIMARY KEY(user_id,track_id,segment_no),
 FOREIGN KEY(user_id,track_id) REFERENCES web1.tracks ON DELETE CASCADE
);
CREATE TABLE web1.points (
 user_id uuid, track_id uuid, segment_no integer, seq integer CHECK(seq>=0),
 recorded_at timestamptz NOT NULL CHECK(isfinite(recorded_at)),
 position geometry(Point,4326) NOT NULL,
 altitude_m real,
 CHECK(NOT ST_IsEmpty(position) AND ST_X(position) BETWEEN -180 AND 180 AND ST_Y(position) BETWEEN -90 AND 90),
 PRIMARY KEY(user_id,track_id,segment_no,seq),
 FOREIGN KEY(user_id,track_id,segment_no) REFERENCES web1.segments ON DELETE CASCADE
);
CREATE INDEX points_location ON web1.points USING gist(position);
CREATE INDEX points_time ON web1.points(user_id,recorded_at);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['users','tracks','segments','points'] LOOP
  EXECUTE format('ALTER TABLE web1.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE web1.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY isolation ON web1.%I TO web1_runtime USING (user_id=web1.tenant()) WITH CHECK (user_id=web1.tenant())',t);
 END LOOP;
END $$;
GRANT SELECT ON web1.users TO web1_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON web1.tracks, web1.segments, web1.points TO web1_runtime;
INSERT INTO web1.migrations VALUES (1);
COMMIT;
