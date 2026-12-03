-- ============================================================================
-- CAMINO PASTORAL — ESQUEMA DE BASE DE DATOS, RLS Y STORAGE PARA SUPABASE
-- ============================================================================
-- Instrucciones:
-- 1. Abre el SQL Editor en tu proyecto de Supabase.
-- 2. Pega y ejecuta este script completo una sola vez.
-- 3. Verifica en Storage que los buckets 'people-photos' y 'ministry-requirements'
--    se hayan creado como PRIVADOS (public = false).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLAS PRINCIPALES
-- ----------------------------------------------------------------------------

-- Perfiles y roles de líderes (vinculado 1:1 con auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (role IN ('admin', 'ujier', 'lider_formacion', 'lider_ministerio', 'pendiente')),
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pre-asignaciones opcionales para nuevos usuarios que creará el administrador
CREATE TABLE IF NOT EXISTS public.user_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'ujier'
    CHECK (role IN ('admin', 'ujier', 'lider_formacion', 'lider_ministerio')),
  assigned_ministry_ids UUID[] NOT NULL DEFAULT '{}',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tabla central de personas para vincular visitante -> graduado -> ministerio
CREATE TABLE IF NOT EXISTS public.people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  phone TEXT,
  residence TEXT,
  photo_path TEXT,
  data_authorized BOOLEAN NOT NULL DEFAULT false,
  authorization_date DATE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Apartado 1: Registro de nuevos visitantes
CREATE TABLE IF NOT EXISTS public.visitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  residence TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  invited_by TEXT NOT NULL DEFAULT '',
  wants_contact BOOLEAN NOT NULL DEFAULT true,
  data_authorized BOOLEAN NOT NULL CHECK (data_authorized = true),
  authorization_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Historial de seguimientos realizados a visitantes
CREATE TABLE IF NOT EXISTS public.visitor_followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id UUID NOT NULL REFERENCES public.visitors(id) ON DELETE CASCADE,
  note TEXT NOT NULL CHECK (char_length(trim(note)) > 0),
  followup_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  author_name TEXT NOT NULL DEFAULT 'Líder',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Programas de formación
CREATE TABLE IF NOT EXISTS public.programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Apartado 2: Registro de graduados
CREATE TABLE IF NOT EXISTS public.graduates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL,
  graduation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  photo_path TEXT,
  photo_data_authorized BOOLEAN NOT NULL DEFAULT false,
  authorization_date DATE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ministerios
CREATE TABLE IF NOT EXISTS public.ministries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  requirements_image_path TEXT,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Asignación de líderes a ministerios específicos
CREATE TABLE IF NOT EXISTS public.ministry_leaders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ministry_id UUID NOT NULL REFERENCES public.ministries(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ministry_id, user_id)
);

-- Apartado 3: Personas en proceso de incorporación a un ministerio
CREATE TABLE IF NOT EXISTS public.ministry_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ministry_id UUID NOT NULL REFERENCES public.ministries(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  photo_path TEXT,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  status TEXT NOT NULL DEFAULT 'En proceso'
    CHECK (status IN ('En proceso', 'Completado', 'Pausado', 'Cancelado')),
  official_incorporation_date DATE,
  photo_data_authorized BOOLEAN NOT NULL DEFAULT false,
  authorization_date DATE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para búsqueda y filtros rápidos
CREATE INDEX IF NOT EXISTS idx_people_full_name ON public.people USING gin (to_tsvector('spanish', full_name));
CREATE INDEX IF NOT EXISTS idx_visitors_visit_date ON public.visitors (visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_visitors_person_id ON public.visitors (person_id);
CREATE INDEX IF NOT EXISTS idx_followups_visitor_id ON public.visitor_followups (visitor_id, followup_date DESC);
CREATE INDEX IF NOT EXISTS idx_graduates_program_date ON public.graduates (program_id, graduation_date DESC);
CREATE INDEX IF NOT EXISTS idx_graduates_person_id ON public.graduates (person_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_ministry ON public.ministry_enrollments (ministry_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_enrollments_person_id ON public.ministry_enrollments (person_id);
CREATE INDEX IF NOT EXISTS idx_ministry_leaders_user ON public.ministry_leaders (user_id, ministry_id);

-- ----------------------------------------------------------------------------
-- 2. DATOS INICIALES (PROGRAMAS Y MINISTERIOS)
-- ----------------------------------------------------------------------------

INSERT INTO public.programs (slug, name, description, sort_order) VALUES
  ('conectate-1', 'Conéctate 1', 'Primer paso de integración, bienvenida y fundamentos de la fe.', 1),
  ('conectate-2', 'Conéctate 2', 'Identidad en la familia de la iglesia, dones y propósito.', 2),
  ('discipulado-1', 'Discipulado 1', 'Crecimiento espiritual, hábitos devocionales y madurez cristiana.', 3),
  ('discipulado-2', 'Discipulado 2', 'Formación de carácter, liderazgo y preparación para servir.', 4)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.ministries (slug, name, description, sort_order) VALUES
  ('alabanza', 'Alabanza', 'Músicos, voces y equipo de adoración congregacional.', 1),
  ('ujieres', 'Ujieres', 'Anfitriones, bienvenida, orden y atención en reuniones.', 2),
  ('ninos', 'Niños', 'Enseñanza, cuidado y discipulado infantil.', 3),
  ('jovenes', 'Jóvenes', 'Acompañamiento, grupos y liderazgo juvenil.', 4),
  ('multimedia', 'Multimedia', 'Audio, proyección, transmisión y producción visual.', 5)
ON CONFLICT (slug) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. FUNCIONES AUXILIARES DE SEGURIDAD (SECURITY DEFINER SIN RECURSIÓN)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles
  WHERE id = auth.uid() AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() = 'admin';
$$;

CREATE OR REPLACE FUNCTION public.is_ministry_leader(target_ministry_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_active_user() AND (
    public.is_admin() OR (
      public.current_user_role() = 'lider_ministerio'
      AND EXISTS (
        SELECT 1 FROM public.ministry_leaders ml
        WHERE ml.ministry_id = target_ministry_id
          AND ml.user_id = auth.uid()
      )
    )
  );
$$;

-- Función segura para buscar una persona al vincularla desde Graduados o Ministerios
-- sin exponer teléfonos, direcciones ni datos de otros ministerios a roles no autorizados.
CREATE OR REPLACE FUNCTION public.search_people_for_linking(p_query TEXT)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  hint TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_active_user() OR public.current_user_role() = 'pendiente' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    CASE
      WHEN EXISTS (SELECT 1 FROM public.graduates g WHERE g.person_id = p.id) THEN 'Graduado registrado'
      WHEN EXISTS (SELECT 1 FROM public.visitors v WHERE v.person_id = p.id) THEN 'Visitante registrado'
      ELSE 'Persona registrada'
    END AS hint
  FROM public.people p
  WHERE p.full_name ILIKE '%' || trim(coalesce(p_query, '')) || '%'
  ORDER BY p.full_name ASC
  LIMIT 15;
END;
$$;

-- Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Trigger para restringir qué columnas puede editar un líder de ministerio en 'ministries'
CREATE OR REPLACE FUNCTION public.guard_ministry_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    NEW.slug = OLD.slug;
    NEW.name = OLD.name;
    NEW.description = OLD.description;
    NEW.sort_order = OLD.sort_order;
    NEW.is_active = OLD.is_active;
  END IF;
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Trigger al crearse un usuario en auth.users: crea su perfil y aplica invitación si existe
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv RECORD;
  v_ministry_id UUID;
BEGIN
  SELECT * INTO v_inv
  FROM public.user_invitations
  WHERE LOWER(email) = LOWER(NEW.email)
  LIMIT 1;

  IF FOUND THEN
    INSERT INTO public.profiles (id, email, full_name, role, is_active)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NULLIF(v_inv.full_name, ''), COALESCE(NEW.raw_user_meta_data->>'full_name', '')),
      v_inv.role,
      true
    )
    ON CONFLICT (id) DO UPDATE SET
      role = EXCLUDED.role,
      full_name = EXCLUDED.full_name,
      is_active = true;

    IF v_inv.role = 'lider_ministerio' AND array_length(v_inv.assigned_ministry_ids, 1) IS NOT NULL THEN
      FOREACH v_ministry_id IN ARRAY v_inv.assigned_ministry_ids
      LOOP
        INSERT INTO public.ministry_leaders (ministry_id, user_id)
        VALUES (v_ministry_id, NEW.id)
        ON CONFLICT (ministry_id, user_id) DO NOTHING;
      END LOOP;
    END IF;

    DELETE FROM public.user_invitations WHERE id = v_inv.id;
  ELSE
    INSERT INTO public.profiles (id, email, full_name, role, is_active)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      'pendiente',
      false
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_people_updated_at ON public.people;
CREATE TRIGGER trg_people_updated_at BEFORE UPDATE ON public.people
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_visitors_updated_at ON public.visitors;
CREATE TRIGGER trg_visitors_updated_at BEFORE UPDATE ON public.visitors
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_graduates_updated_at ON public.graduates;
CREATE TRIGGER trg_graduates_updated_at BEFORE UPDATE ON public.graduates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_enrollments_updated_at ON public.ministry_enrollments;
CREATE TRIGGER trg_enrollments_updated_at BEFORE UPDATE ON public.ministry_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_guard_ministry_update ON public.ministries;
CREATE TRIGGER trg_guard_ministry_update BEFORE UPDATE ON public.ministries
  FOR EACH ROW EXECUTE FUNCTION public.guard_ministry_update();

-- ----------------------------------------------------------------------------
-- 4. ACTIVAR ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitor_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.graduates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ministries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ministry_leaders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ministry_enrollments ENABLE ROW LEVEL SECURITY;

-- POLÍTICAS: profiles
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
CREATE POLICY "profiles_update_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_admin" ON public.profiles;
CREATE POLICY "profiles_insert_admin" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- POLÍTICAS: user_invitations
DROP POLICY IF EXISTS "invitations_admin_all" ON public.user_invitations;
CREATE POLICY "invitations_admin_all" ON public.user_invitations
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- POLÍTICAS: people
DROP POLICY IF EXISTS "people_select_scoped" ON public.people;
CREATE POLICY "people_select_scoped" ON public.people
  FOR SELECT TO authenticated
  USING (
    public.is_active_user() AND (
      public.is_admin()
      OR created_by = auth.uid()
      OR (
        public.current_user_role() = 'ujier'
        AND EXISTS (SELECT 1 FROM public.visitors v WHERE v.person_id = people.id)
      )
      OR (
        public.current_user_role() = 'lider_formacion'
        AND EXISTS (SELECT 1 FROM public.graduates g WHERE g.person_id = people.id)
      )
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND EXISTS (
          SELECT 1 FROM public.ministry_enrollments me
          WHERE me.person_id = people.id
            AND public.is_ministry_leader(me.ministry_id)
        )
      )
    )
  );

DROP POLICY IF EXISTS "people_insert_scoped" ON public.people;
CREATE POLICY "people_insert_scoped" ON public.people
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() IN ('admin', 'ujier', 'lider_formacion', 'lider_ministerio')
  );

DROP POLICY IF EXISTS "people_update_scoped" ON public.people;
CREATE POLICY "people_update_scoped" ON public.people
  FOR UPDATE TO authenticated
  USING (
    public.is_active_user() AND (
      public.is_admin()
      OR created_by = auth.uid()
      OR (
        public.current_user_role() = 'ujier'
        AND EXISTS (SELECT 1 FROM public.visitors v WHERE v.person_id = people.id)
      )
      OR (
        public.current_user_role() = 'lider_formacion'
        AND EXISTS (SELECT 1 FROM public.graduates g WHERE g.person_id = people.id)
      )
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND EXISTS (
          SELECT 1 FROM public.ministry_enrollments me
          WHERE me.person_id = people.id
            AND public.is_ministry_leader(me.ministry_id)
        )
      )
    )
  )
  WITH CHECK (public.is_active_user());

DROP POLICY IF EXISTS "people_delete_admin" ON public.people;
CREATE POLICY "people_delete_admin" ON public.people
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- POLÍTICAS: visitors (Admin y Ujier)
DROP POLICY IF EXISTS "visitors_select" ON public.visitors;
CREATE POLICY "visitors_select" ON public.visitors
  FOR SELECT TO authenticated
  USING (public.is_active_user() AND public.current_user_role() IN ('admin', 'ujier'));

DROP POLICY IF EXISTS "visitors_insert" ON public.visitors;
CREATE POLICY "visitors_insert" ON public.visitors
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user() AND public.current_user_role() IN ('admin', 'ujier'));

DROP POLICY IF EXISTS "visitors_update" ON public.visitors;
CREATE POLICY "visitors_update" ON public.visitors
  FOR UPDATE TO authenticated
  USING (public.is_active_user() AND public.current_user_role() IN ('admin', 'ujier'))
  WITH CHECK (public.is_active_user() AND public.current_user_role() IN ('admin', 'ujier'));

DROP POLICY IF EXISTS "visitors_delete" ON public.visitors;
CREATE POLICY "visitors_delete" ON public.visitors
  FOR DELETE TO authenticated
  USING (
    public.is_admin()
    OR (public.current_user_role() = 'ujier' AND created_by = auth.uid())
  );

-- POLÍTICAS: visitor_followups (Admin y Ujier)
DROP POLICY IF EXISTS "followups_select" ON public.visitor_followups;
CREATE POLICY "followups_select" ON public.visitor_followups
  FOR SELECT TO authenticated
  USING (public.is_active_user() AND public.current_user_role() IN ('admin', 'ujier'));

DROP POLICY IF EXISTS "followups_insert" ON public.visitor_followups;
CREATE POLICY "followups_insert" ON public.visitor_followups
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_user() AND public.current_user_role() IN ('admin', 'ujier'));

DROP POLICY IF EXISTS "followups_delete" ON public.visitor_followups;
CREATE POLICY "followups_delete" ON public.visitor_followups
  FOR DELETE TO authenticated
  USING (public.is_admin() OR author_id = auth.uid());

-- POLÍTICAS: programs (Admin, Líder de formación y Ujier lectura; Admin escritura)
DROP POLICY IF EXISTS "programs_select" ON public.programs;
CREATE POLICY "programs_select" ON public.programs
  FOR SELECT TO authenticated
  USING (public.is_active_user() AND public.current_user_role() IN ('admin', 'lider_formacion', 'ujier'));

DROP POLICY IF EXISTS "programs_admin_write" ON public.programs;
CREATE POLICY "programs_admin_write" ON public.programs
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- POLÍTICAS: graduates (Admin y Líder de formación)
DROP POLICY IF EXISTS "graduates_all" ON public.graduates;
CREATE POLICY "graduates_all" ON public.graduates
  FOR ALL TO authenticated
  USING (public.is_active_user() AND public.current_user_role() IN ('admin', 'lider_formacion'))
  WITH CHECK (public.is_active_user() AND public.current_user_role() IN ('admin', 'lider_formacion'));

-- POLÍTICAS: ministries (Admin ve todos; Líder de ministerio SOLO los suyos)
DROP POLICY IF EXISTS "ministries_select" ON public.ministries;
CREATE POLICY "ministries_select" ON public.ministries
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (
      public.current_user_role() = 'lider_ministerio'
      AND public.is_ministry_leader(id)
    )
  );

DROP POLICY IF EXISTS "ministries_insert_admin" ON public.ministries;
CREATE POLICY "ministries_insert_admin" ON public.ministries
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "ministries_delete_admin" ON public.ministries;
CREATE POLICY "ministries_delete_admin" ON public.ministries
  FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "ministries_update_scoped" ON public.ministries;
CREATE POLICY "ministries_update_scoped" ON public.ministries
  FOR UPDATE TO authenticated
  USING (public.is_ministry_leader(id))
  WITH CHECK (public.is_ministry_leader(id));

-- POLÍTICAS: ministry_leaders
DROP POLICY IF EXISTS "ministry_leaders_select" ON public.ministry_leaders;
CREATE POLICY "ministry_leaders_select" ON public.ministry_leaders
  FOR SELECT TO authenticated
  USING (public.is_admin() OR user_id = auth.uid());

DROP POLICY IF EXISTS "ministry_leaders_admin_write" ON public.ministry_leaders;
CREATE POLICY "ministry_leaders_admin_write" ON public.ministry_leaders
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- POLÍTICAS: ministry_enrollments (Admin ve todo; Líder de ministerio SOLO sus ministerios)
DROP POLICY IF EXISTS "enrollments_scoped_all" ON public.ministry_enrollments;
CREATE POLICY "enrollments_scoped_all" ON public.ministry_enrollments
  FOR ALL TO authenticated
  USING (public.is_ministry_leader(ministry_id))
  WITH CHECK (public.is_ministry_leader(ministry_id));

-- ----------------------------------------------------------------------------
-- 5. BUCKETS DE STORAGE PRIVADOS Y POLÍTICAS DE ACCESO
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('people-photos', 'people-photos', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('ministry-requirements', 'ministry-requirements', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Políticas para bucket privado 'people-photos'
-- Estructura de rutas:
--   graduates/<program_id>/<archivo>.jpg
--   ministries/<ministry_id>/<archivo>.jpg
DROP POLICY IF EXISTS "people_photos_select" ON storage.objects;
CREATE POLICY "people_photos_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'people-photos'
    AND public.is_active_user()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() = 'lider_formacion'
        AND (storage.foldername(name))[1] = 'graduates'
      )
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND (storage.foldername(name))[1] = 'ministries'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_ministry_leader(((storage.foldername(name))[2])::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "people_photos_insert" ON storage.objects;
CREATE POLICY "people_photos_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'people-photos'
    AND public.is_active_user()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() = 'lider_formacion'
        AND (storage.foldername(name))[1] = 'graduates'
      )
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND (storage.foldername(name))[1] = 'ministries'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_ministry_leader(((storage.foldername(name))[2])::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "people_photos_update" ON storage.objects;
CREATE POLICY "people_photos_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'people-photos'
    AND public.is_active_user()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() = 'lider_formacion'
        AND (storage.foldername(name))[1] = 'graduates'
      )
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND (storage.foldername(name))[1] = 'ministries'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_ministry_leader(((storage.foldername(name))[2])::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "people_photos_delete" ON storage.objects;
CREATE POLICY "people_photos_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'people-photos'
    AND public.is_active_user()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() = 'lider_formacion'
        AND (storage.foldername(name))[1] = 'graduates'
      )
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND (storage.foldername(name))[1] = 'ministries'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_ministry_leader(((storage.foldername(name))[2])::uuid)
      )
    )
  );

-- Políticas para bucket privado 'ministry-requirements'
-- Estructura de rutas: <ministry_id>/<archivo>.jpg
DROP POLICY IF EXISTS "ministry_req_select" ON storage.objects;
CREATE POLICY "ministry_req_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'ministry-requirements'
    AND public.is_active_user()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_ministry_leader(((storage.foldername(name))[1])::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "ministry_req_insert" ON storage.objects;
CREATE POLICY "ministry_req_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'ministry-requirements'
    AND public.is_active_user()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_ministry_leader(((storage.foldername(name))[1])::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "ministry_req_update" ON storage.objects;
CREATE POLICY "ministry_req_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'ministry-requirements'
    AND public.is_active_user()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_ministry_leader(((storage.foldername(name))[1])::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "ministry_req_delete" ON storage.objects;
CREATE POLICY "ministry_req_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'ministry-requirements'
    AND public.is_active_user()
    AND (
      public.is_admin()
      OR (
        public.current_user_role() = 'lider_ministerio'
        AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND public.is_ministry_leader(((storage.foldername(name))[1])::uuid)
      )
    )
  );
