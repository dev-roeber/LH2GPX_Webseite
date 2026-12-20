BEGIN;
SET LOCAL lock_timeout='3s';

-- Defense-in-depth admin helpers (bypass RLS only after verifying active admin tenant).
GRANT DELETE ON web1.errors TO web1_api;

CREATE FUNCTION web1.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
    SELECT EXISTS (
        SELECT 1 FROM web1.accounts
        WHERE user_id = web1.tenant() AND role = 'admin' AND NOT disabled
    )
$$;

CREATE FUNCTION web1.admin_system_stats() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
    result jsonb;
BEGIN
    IF NOT web1.is_admin() THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    SELECT jsonb_build_object(
        'devices_total', (SELECT count(*) FROM web1.devices),
        'devices_sync_enabled', (SELECT count(*) FROM web1.devices WHERE sync),
        'imports_by_state', coalesce((SELECT jsonb_object_agg(state, cnt) FROM (SELECT state, count(*) cnt FROM web1.imports GROUP BY state) s), '{}'::jsonb),
        'exports_by_state', coalesce((SELECT jsonb_object_agg(state, cnt) FROM (SELECT state, count(*) cnt FROM web1.exports GROUP BY state) s), '{}'::jsonb),
        'shares_active', (SELECT count(*) FROM web1.shares WHERE expires_at > now()),
        'errors_24h', (SELECT coalesce(sum(count), 0) FROM web1.errors WHERE last > now() - interval '24 hours'),
        'errors_unique', (SELECT count(*) FROM web1.errors),
        'db_migration', (SELECT max(version) FROM web1.migrations)
    ) INTO result;
    RETURN result;
END $$;

CREATE FUNCTION web1.admin_user_counts() RETURNS TABLE(user_id uuid, devices_count bigint, imports_count bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
    IF NOT web1.is_admin() THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT a.user_id,
           (SELECT count(*) FROM web1.devices d WHERE d.user_id = a.user_id),
           (SELECT count(*) FROM web1.imports i WHERE i.user_id = a.user_id)
    FROM web1.accounts a;
END $$;

CREATE FUNCTION web1.admin_user_devices(p_target uuid) RETURNS TABLE(slot smallint, label text, enabled boolean, sync boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
    IF NOT web1.is_admin() THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    RETURN QUERY
    SELECT d.slot, d.label, d.enabled, d.sync
    FROM web1.devices d
    WHERE d.user_id = p_target
    ORDER BY d.slot;
END $$;

CREATE FUNCTION web1.admin_delete_user(p_target uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
    IF NOT web1.is_admin() THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    IF p_target = web1.tenant() THEN
        RAISE EXCEPTION 'cannot_delete_self' USING ERRCODE = '22023';
    END IF;
    DELETE FROM web1.users WHERE user_id = p_target;
    RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION
    web1.is_admin(),
    web1.admin_system_stats(),
    web1.admin_user_counts(),
    web1.admin_user_devices(uuid),
    web1.admin_delete_user(uuid)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
    web1.is_admin(),
    web1.admin_system_stats(),
    web1.admin_user_counts(),
    web1.admin_user_devices(uuid),
    web1.admin_delete_user(uuid)
TO web1_api;

INSERT INTO web1.migrations(version) VALUES (26);
COMMIT;
