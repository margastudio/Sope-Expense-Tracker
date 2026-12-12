import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface PublicSupabaseConfig {
  supabaseConfigured: boolean;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
}

let cachedConfigPromise: Promise<PublicSupabaseConfig> | null = null;
let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

function readEnvFallback(): PublicSupabaseConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const url = (env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (env.VITE_SUPABASE_ANON_KEY || '').trim();
  return {
    supabaseConfigured: Boolean(url && anonKey),
    supabaseUrl: url || null,
    supabaseAnonKey: anonKey || null,
  };
}

export async function fetchPublicSupabaseConfig(): Promise<PublicSupabaseConfig> {
  if (!cachedConfigPromise) {
    cachedConfigPromise = (async () => {
      try {
        const res = await fetch('/api/public-config', {
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          const data = (await res.json()) as Partial<PublicSupabaseConfig>;
          if (data.supabaseConfigured && data.supabaseUrl && data.supabaseAnonKey) {
            return {
              supabaseConfigured: true,
              supabaseUrl: data.supabaseUrl,
              supabaseAnonKey: data.supabaseAnonKey,
            };
          }
        }
      } catch {
        // Fallback to build-time VITE_ env vars
      }
      return readEnvFallback();
    })();
  }
  return cachedConfigPromise;
}

export async function getBrowserSupabaseClient(): Promise<{
  client: SupabaseClient | null;
  config: PublicSupabaseConfig;
}> {
  const config = await fetchPublicSupabaseConfig();
  if (!config.supabaseConfigured || !config.supabaseUrl || !config.supabaseAnonKey) {
    return { client: null, config };
  }

  const nextKey = `${config.supabaseUrl}::${config.supabaseAnonKey}`;
  if (!cachedClient || cachedKey !== nextKey) {
    cachedClient = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    cachedKey = nextKey;
  }

  return { client: cachedClient, config };
}
