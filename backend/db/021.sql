BEGIN;
SET LOCAL lock_timeout='3s';
-- Reserved after the independent monitoring migration 020. Additive only.
-- Existing duplicates are not silently deleted or rewritten.
ALTER TABLE web1.points ADD COLUMN dedup_new boolean NOT NULL DEFAULT false;
ALTER TABLE web1.points ALTER COLUMN dedup_new SET DEFAULT true;
CREATE UNIQUE INDEX points_new_exact ON web1.points(user_id,recorded_at,ST_X(position),ST_Y(position))
 WHERE dedup_new;

-- One source position in an import may refer to a point owned by another track.
-- On explicit deletion, points still referenced by an import are reassigned rather
-- than copied. A point's physical storage is charged exactly once.
CREATE TABLE web1.point_refs(
 user_id uuid NOT NULL,
 import_id uuid NOT NULL,
 source_segment integer NOT NULL CHECK(source_segment>=0),
 source_seq integer NOT NULL CHECK(source_seq>=0),
 point_track uuid NOT NULL,
 point_segment integer NOT NULL,
 point_seq integer NOT NULL,
 PRIMARY KEY(user_id,import_id,source_segment,source_seq),
 FOREIGN KEY(user_id,import_id) REFERENCES web1.imports(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,import_id,source_segment) REFERENCES web1.segments(user_id,track_id,segment_no) ON DELETE CASCADE,
 FOREIGN KEY(user_id,point_track,point_segment,point_seq)
  REFERENCES web1.points(user_id,track_id,segment_no,seq) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX point_refs_target ON web1.point_refs(user_id,point_track,point_segment,point_seq);
ALTER TABLE web1.point_refs ENABLE ROW LEVEL SECURITY;
ALTER TABLE web1.point_refs FORCE ROW LEVEL SECURITY;
CREATE POLICY isolation ON web1.point_refs TO web1_runtime
 USING(user_id=web1.tenant()) WITH CHECK(user_id=web1.tenant());
GRANT SELECT,INSERT ON web1.point_refs TO web1_api;

CREATE FUNCTION web1.rehome_referenced_points(old_track uuid) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); moved_count bigint:=0; dest record;
BEGIN
 IF owner_id IS NULL THEN RETURN 0; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(owner_id::text));
 FOR dest IN
  WITH targets AS (
   SELECT DISTINCT ON (r.point_segment,r.point_seq)
    r.point_segment,r.point_seq,r.import_id,r.source_segment,r.source_seq
   FROM web1.point_refs r JOIN web1.imports i
    ON i.user_id=r.user_id AND i.id=r.import_id AND i.state='done'
   WHERE r.user_id=owner_id AND r.point_track=old_track AND r.import_id<>old_track
   ORDER BY r.point_segment,r.point_seq,r.import_id,r.source_segment,r.source_seq
  ), moved AS (
   UPDATE web1.points p SET track_id=t.import_id,segment_no=t.source_segment,seq=t.source_seq
    FROM targets t WHERE p.user_id=owner_id AND p.track_id=old_track
      AND p.segment_no=t.point_segment AND p.seq=t.point_seq
    RETURNING p.track_id
  ), totals AS (SELECT track_id,count(*)::int AS n FROM moved GROUP BY track_id)
  UPDATE web1.imports i SET total=i.total+t.n FROM totals t
   WHERE i.user_id=owner_id AND i.id=t.track_id
   RETURNING i.id,t.n
 LOOP
  moved_count:=moved_count+dest.n;
  -- Point UPDATE does not trigger the INSERT-based sync feed; explicitly reload
  -- the receiving track. The removed track's existing trigger sends a tombstone.
  PERFORM web1.note(owner_id,'track',dest.id,false);
 END LOOP;
 -- A point now physically owned by its reference's import no longer needs
 -- an extra metadata row. Other imports keep their references to the new owner.
 DELETE FROM web1.point_refs WHERE user_id=owner_id AND import_id=point_track;
 RETURN moved_count;
END $$;
REVOKE ALL ON FUNCTION web1.rehome_referenced_points(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION web1.remove_import(job uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); bytes bigint; transferred bigint;
BEGIN
 IF owner_id IS NULL THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(owner_id::text));
 IF NOT EXISTS(SELECT FROM web1.imports WHERE user_id=owner_id AND id=job AND state='done')
 THEN RETURN false; END IF;
 transferred:=web1.rehome_referenced_points(job);
 DELETE FROM web1.imports WHERE user_id=owner_id AND id=job AND state='done'
  RETURNING (greatest(total::bigint-transferred,0)+events)*256 INTO bytes;
 IF NOT FOUND THEN RETURN false; END IF;
 DELETE FROM web1.tracks WHERE user_id=owner_id AND track_id=job;
 DELETE FROM web1.daily WHERE user_id=owner_id;
 UPDATE web1.accounts SET used_bytes=greatest(used_bytes-bytes,0) WHERE user_id=owner_id;
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION web1.remove_track(track uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner_id uuid:=web1.tenant(); bytes bigint;
BEGIN
 IF owner_id IS NULL THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(owner_id::text));
 IF EXISTS(SELECT FROM web1.imports WHERE user_id=owner_id AND id=track AND state='done') THEN
  RETURN web1.remove_import(track);
 END IF;
 IF NOT EXISTS(SELECT FROM web1.tracks WHERE user_id=owner_id AND track_id=track)
 THEN RETURN false; END IF;
 PERFORM web1.rehome_referenced_points(track);
 SELECT count(*)*256 INTO bytes FROM web1.points WHERE user_id=owner_id AND track_id=track;
 DELETE FROM web1.tracks WHERE user_id=owner_id AND track_id=track;
 DELETE FROM web1.daily WHERE user_id=owner_id;
 UPDATE web1.accounts SET used_bytes=greatest(used_bytes-bytes,0) WHERE user_id=owner_id;
 RETURN true;
END $$;
INSERT INTO web1.migrations(version) VALUES(21);
COMMIT;
