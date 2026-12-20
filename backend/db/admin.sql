BEGIN;
INSERT INTO web1.users(user_id) VALUES ('00000000-0000-0000-0000-00000000a001');
INSERT INTO web1.accounts(user_id, email, role) VALUES ('00000000-0000-0000-0000-00000000a001', 'admin@example.test', 'admin');
SET LOCAL ROLE web1_api;
SET LOCAL "web1.user_id" = '00000000-0000-0000-0000-00000000a001';
DO $$
DECLARE
    st jsonb;
BEGIN
    IF NOT web1.is_admin() THEN
        RAISE EXCEPTION 'expected admin';
    END IF;
    st := web1.admin_system_stats();
    IF (st->>'db_migration')::int < 26 THEN
        RAISE EXCEPTION 'unexpected db_migration: %', st;
    END IF;
    PERFORM * FROM web1.admin_user_counts();
    PERFORM * FROM web1.admin_user_devices('00000000-0000-0000-0000-00000000a001'::uuid);
END $$;
ROLLBACK;
