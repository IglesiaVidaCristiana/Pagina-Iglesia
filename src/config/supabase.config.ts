/**
 * CONFIGURACIÓN ÚNICA DE SUPABASE (SOLO FRONTEND ESTÁTICO)
 *
 * Reemplaza los valores de ejemplo con los de tu proyecto en Supabase:
 * Dashboard de Supabase -> Settings -> API -> Project URL y Project API Keys (anon public).
 *
 * IMPORTANTE: Utiliza únicamente la clave pública "anon" (nunca claves privadas de servidor).
 * La seguridad real se aplica en la base de datos mediante Row Level Security (RLS).
 */
export const SUPABASE_CONFIG = {
  url:
    import.meta.env.VITE_SUPABASE_URL?.trim() ||
    'https://vdwivdvrsvkgumdqxqay.supabase.co',
  anonKey:
    import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    'sb_publishable_5kA3kjPEWGXYHa3uNeNaIQ_yr7XmWKP',
} as const;

export const STORAGE_BUCKETS = {
  peoplePhotos: 'people-photos',
  ministryRequirements: 'ministry-requirements',
} as const;

export const SIGNED_URL_EXPIRY_SECONDS = 300; // 5 minutos

export function isSupabaseConfigured(): boolean {
  const {url, anonKey} = SUPABASE_CONFIG;
  if (!url || !anonKey) return false;
  if (url.includes('TU-PROYECTO') || anonKey.includes('TU_SUPABASE_ANON_KEY')) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
