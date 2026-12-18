BEGIN;
SET LOCAL lock_timeout='3s';
-- No GPS, device, session or raw account IDs in notifications. Identical routing
-- keys in one transaction coalesce automatically; the reader always checks RLS.
CREATE FUNCTION web1.notify_live() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE owner uuid;
BEGIN
 IF TG_OP='DELETE' THEN owner:=OLD.user_id; ELSE owner:=NEW.user_id; END IF;
 IF owner IS NOT NULL THEN
  PERFORM pg_notify('web1_live',encode(sha256(convert_to(owner::text,'UTF8')),'hex'));
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER notify_live_receipts AFTER INSERT OR DELETE ON web1.receipts
 FOR EACH ROW EXECUTE FUNCTION web1.notify_live();
CREATE TRIGGER notify_live_devices AFTER INSERT OR UPDATE OF enabled OR DELETE ON web1.devices
 FOR EACH ROW EXECUTE FUNCTION web1.notify_live();
CREATE TRIGGER notify_live_zones AFTER INSERT OR UPDATE OR DELETE ON web1.zones
 FOR EACH ROW EXECUTE FUNCTION web1.notify_live();
CREATE TRIGGER notify_live_sessions AFTER DELETE ON web1.sessions
 FOR EACH ROW EXECUTE FUNCTION web1.notify_live();
REVOKE ALL ON FUNCTION web1.notify_live() FROM PUBLIC;
CREATE INDEX receipts_track_live ON web1.receipts(user_id,track_id,device);
INSERT INTO web1.migrations(version) VALUES(22);
COMMIT;
