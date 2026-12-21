-- ============================================================================
-- M27: MISSION 2027 — SUPABASE POSTGRESQL SCHEMA
-- Run this entire script once in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Settings table (stores recruitment_open flag)
CREATE TABLE IF NOT EXISTS public.m27_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT INTO public.m27_settings (key, value)
VALUES ('recruitment_open', '1')
ON CONFLICT (key) DO NOTHING;

-- 2. Registrations table
CREATE TABLE IF NOT EXISTS public.m27_registrations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    agent_id TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    department TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    codename TEXT NOT NULL DEFAULT '',
    agreed BOOLEAN NOT NULL DEFAULT TRUE,
    ip_hash TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_m27_registrations_email_lower
    ON public.m27_registrations (LOWER(email));

-- 3. Lock down tables with RLS (only service_role key from backend can access)
ALTER TABLE public.m27_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.m27_registrations ENABLE ROW LEVEL SECURITY;

-- 4. Atomic registration function (prevents race conditions on Agent ID)
CREATE OR REPLACE FUNCTION public.register_m27_agent(
    p_full_name TEXT,
    p_email TEXT,
    p_department TEXT,
    p_academic_year TEXT,
    p_codename TEXT,
    p_ip_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_open TEXT;
    v_existing_id TEXT;
    v_seq BIGINT;
    v_agent_id TEXT;
    v_created_at TIMESTAMPTZ;
BEGIN
    SELECT value INTO v_open
    FROM public.m27_settings
    WHERE key = 'recruitment_open';

    IF COALESCE(v_open, '1') <> '1' THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 403,
            'error', 'RECRUITMENT_CLOSED',
            'message', 'RECRUITMENT WINDOW CLOSED. M27 HAS STOPPED ACCEPTING NEW AGENTS.'
        );
    END IF;

    SELECT agent_id INTO v_existing_id
    FROM public.m27_registrations
    WHERE LOWER(email) = LOWER(p_email)
    LIMIT 1;

    IF v_existing_id IS NOT NULL THEN
        RETURN jsonb_build_object(
            'ok', false,
            'code', 409,
            'error', 'DUPLICATE_EMAIL',
            'message', 'THIS EMAIL IS ALREADY ENROLLED IN THE M27 ARCHIVE.'
        );
    END IF;

    -- Reserve next identity value atomically and insert
    INSERT INTO public.m27_registrations (
        agent_id, full_name, email, department, academic_year, codename, agreed, ip_hash
    )
    VALUES (
        'TEMP-' || gen_random_uuid()::TEXT,
        p_full_name,
        LOWER(p_email),
        p_department,
        p_academic_year,
        COALESCE(p_codename, ''),
        TRUE,
        COALESCE(p_ip_hash, '')
    )
    RETURNING id, created_at INTO v_seq, v_created_at;

    v_agent_id := 'M27-AG-' || LPAD(v_seq::TEXT, 3, '0');

    UPDATE public.m27_registrations
    SET agent_id = v_agent_id
    WHERE id = v_seq;

    RETURN jsonb_build_object(
        'ok', true,
        'code', 201,
        'agentId', v_agent_id,
        'fullName', p_full_name,
        'codename', NULLIF(p_codename, ''),
        'status', 'RECRUIT',
        'clearance', 'LEVEL 01',
        'registeredAt', v_created_at
    );
END;
$$;
