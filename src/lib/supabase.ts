import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import {
  SIGNED_URL_EXPIRY_SECONDS,
  SUPABASE_CONFIG,
  isSupabaseConfigured,
} from '@/src/config/supabase.config';

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!clientInstance) {
    const url = isSupabaseConfigured()
      ? SUPABASE_CONFIG.url
      : 'https://placeholder-no-configurado.supabase.co';
    const key = isSupabaseConfigured()
      ? SUPABASE_CONFIG.anonKey
      : 'placeholder-anon-key';

    clientInstance = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return clientInstance;
}

export const supabase = getSupabaseClient();

// Caché breve en memoria para URLs firmadas (evita solicitar la misma URL repetidamente)
interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

const signedUrlCache = new Map<string, CachedSignedUrl>();

export async function getSignedStorageUrl(
  bucket: string,
  path: string | null | undefined
): Promise<string | null> {
  if (!path || !isSupabaseConfigured()) return null;

  const cacheKey = `${bucket}:${path}`;
  const cached = signedUrlCache.get(cacheKey);
  const now = Date.now();
  // Reutilizar si aún quedan más de 45 segundos de vigencia
  if (cached && cached.expiresAt - now > 45_000) {
    return cached.url;
  }

  const {data, error} = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, SIGNED_URL_EXPIRY_SECONDS);

  if (error || !data?.signedUrl) {
    return null;
  }

  signedUrlCache.set(cacheKey, {
    url: data.signedUrl,
    expiresAt: now + SIGNED_URL_EXPIRY_SECONDS * 1000,
  });

  return data.signedUrl;
}

export function invalidateSignedUrlCache(bucket: string, path: string | null | undefined) {
  if (!path) return;
  signedUrlCache.delete(`${bucket}:${path}`);
}
