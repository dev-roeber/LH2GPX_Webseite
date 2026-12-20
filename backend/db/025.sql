BEGIN;
SET LOCAL lock_timeout='3s';

-- Unified DB account system: profiles, roles, quotas, auth identities (password, OIDC, passkey),
-- session metadata, short-lived auth challenges and privacy-preserving audit log.

ALTER TABLE web1.accounts DROP CONSTRAINT IF EXISTS accounts_pkey;
ALTER TABLE web1.accounts DROP CONSTRAINT IF EXISTS accounts_used_bytes_check;
ALTER TABLE web1.accounts ALTER COLUMN identity_hash DROP NOT NULL;
ALTER TABLE web1.accounts ADD PRIMARY KEY (user_id);
ALTER TABLE web1.accounts ADD CONSTRAINT accounts_identity_hash_unique UNIQUE (identity_hash);

ALTER TABLE web1.accounts
    ADD COLUMN email text,
    ADD COLUMN email_verified boolean NOT NULL DEFAULT false,
    ADD COLUMN display_name text NOT NULL DEFAULT '' CHECK (length(display_name) <= 120),
    ADD COLUMN role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    ADD COLUMN disabled boolean NOT NULL DEFAULT false,
    ADD COLUMN quota_bytes bigint NOT NULL DEFAULT 1073741824 CHECK (quota_bytes >= 0),
    ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN last_login_at timestamptz;

CREATE UNIQUE INDEX accounts_email_unique ON web1.accounts (lower(email)) WHERE email IS NOT NULL;
ALTER TABLE web1.accounts ADD CONSTRAINT accounts_used_within_quota CHECK (used_bytes >= 0 AND used_bytes <= quota_bytes);

ALTER TABLE web1.sessions
    ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN last_seen_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN user_agent text NOT NULL DEFAULT '' CHECK (length(user_agent) <= 240),
    ADD COLUMN ip_hint text NOT NULL DEFAULT '' CHECK (length(ip_hint) <= 64);

CREATE UNIQUE INDEX sessions_id_unique ON web1.sessions (id);
CREATE INDEX sessions_user_id ON web1.sessions (user_id, expires DESC);

CREATE TABLE web1.auth_identities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES web1.users ON DELETE CASCADE,
    provider text NOT NULL CHECK (provider IN ('password', 'google', 'apple', 'passkey')),
    subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 512),
    email text,
    secret_hash text,
    credential_data jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    UNIQUE (provider, subject)
);
CREATE INDEX auth_identities_user ON web1.auth_identities (user_id, provider);

CREATE TABLE web1.auth_challenges (
    id bytea PRIMARY KEY CHECK (octet_length(id) = 32),
    kind text NOT NULL CHECK (kind IN ('oidc', 'webauthn_reg', 'webauthn_auth')),
    payload jsonb NOT NULL,
    expires timestamptz NOT NULL
);
CREATE INDEX auth_challenges_expires ON web1.auth_challenges (expires);

CREATE TABLE web1.audit_log (
    id bigserial PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    actor_user_id uuid REFERENCES web1.users ON DELETE SET NULL,
    target_user_id uuid REFERENCES web1.users ON DELETE SET NULL,
    action text NOT NULL CHECK (length(action) BETWEEN 1 AND 80),
    detail jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_log_created ON web1.audit_log (created_at DESC);

CREATE OR REPLACE FUNCTION web1.resolve_session(key bytea) RETURNS TABLE(uid uuid, used bigint)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
    SELECT s.user_id, a.used_bytes
    FROM web1.sessions s
    JOIN web1.accounts a USING (user_id)
    WHERE s.digest = key AND s.expires > now() AND NOT a.disabled
$$;

CREATE OR REPLACE FUNCTION web1.reserve(amount bigint) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
    UPDATE web1.accounts
    SET used_bytes = used_bytes + amount
    WHERE user_id = web1.tenant()
      AND NOT disabled
      AND amount BETWEEN 1 AND quota_bytes - used_bytes
    RETURNING true
$$;

CREATE FUNCTION web1.create_account_with_identity(
    p_email text,
    p_email_verified boolean,
    p_display_name text,
    p_provider text,
    p_subject text,
    p_secret_hash text,
    p_credential_data jsonb,
    p_session_key bytea,
    p_session_ttl interval,
    p_user_agent text,
    p_ip_hint text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
    uid uuid;
BEGIN
    DELETE FROM web1.sessions WHERE expires <= now();
    INSERT INTO web1.users DEFAULT VALUES RETURNING user_id INTO uid;
    INSERT INTO web1.accounts (user_id, email, email_verified, display_name, last_login_at)
    VALUES (uid, NULLIF(lower(trim(p_email)), ''), p_email_verified, coalesce(p_display_name, ''), now());
    INSERT INTO web1.auth_identities (user_id, provider, subject, email, secret_hash, credential_data, last_used_at)
    VALUES (uid, p_provider, p_subject, NULLIF(lower(trim(p_email)), ''), p_secret_hash, coalesce(p_credential_data, '{}'::jsonb), now());
    INSERT INTO web1.sessions (digest, user_id, expires, user_agent, ip_hint)
    VALUES (p_session_key, uid, now() + p_session_ttl, coalesce(p_user_agent, ''), coalesce(p_ip_hint, ''));
    RETURN uid;
END $$;

CREATE FUNCTION web1.open_session(
    p_user_id uuid,
    p_session_key bytea,
    p_session_ttl interval,
    p_user_agent text,
    p_ip_hint text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
    DELETE FROM web1.sessions WHERE expires <= now();
    INSERT INTO web1.sessions (digest, user_id, expires, user_agent, ip_hint)
    VALUES (p_session_key, p_user_id, now() + p_session_ttl, coalesce(p_user_agent, ''), coalesce(p_ip_hint, ''));
    UPDATE web1.accounts SET last_login_at = now() WHERE user_id = p_user_id;
END $$;

REVOKE ALL ON FUNCTION
    web1.create_account_with_identity(text, boolean, text, text, text, text, jsonb, bytea, interval, text, text),
    web1.open_session(uuid, bytea, interval, text, text)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
    web1.create_account_with_identity(text, boolean, text, text, text, text, jsonb, bytea, interval, text, text),
    web1.open_session(uuid, bytea, interval, text, text)
TO web1_api;

GRANT SELECT, UPDATE ON web1.accounts TO web1_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON web1.auth_identities, web1.auth_challenges, web1.sessions TO web1_api;
GRANT SELECT, INSERT ON web1.audit_log TO web1_api;
GRANT USAGE, SELECT ON SEQUENCE web1.audit_log_id_seq TO web1_api;

INSERT INTO web1.migrations(version) VALUES (25);
COMMIT;
