import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

function getSupabaseUrl(): string {
  const url = Deno.env.get('SUPABASE_URL');
  if (!url) {
    throw new Error('Missing SUPABASE_URL environment variable.');
  }
  return url;
}

function getServiceRoleKey(): string {
  const direct = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (direct) return direct;

  const secretKeysRaw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (secretKeysRaw) {
    const parsed = JSON.parse(secretKeysRaw) as Record<string, string>;
    const keyName = parsed.default;
    if (keyName && Deno.env.get(keyName)) {
      return Deno.env.get(keyName)!;
    }
  }
  throw new Error('Missing service role / secret key environment variable.');
}

function getAnonOrPublishableKey(): string {
  const direct = Deno.env.get('SUPABASE_ANON_KEY');
  if (direct) return direct;

  const pubKeysRaw = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  if (pubKeysRaw) {
    const parsed = JSON.parse(pubKeysRaw) as Record<string, string>;
    const keyName = parsed.default;
    if (keyName && Deno.env.get(keyName)) {
      return Deno.env.get(keyName)!;
    }
  }
  throw new Error('Missing SUPABASE_ANON_KEY / publishable key environment variable.');
}

export function createAdminClient(): SupabaseClient {
  return createClient(getSupabaseUrl(), getServiceRoleKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function createAnonClient(authHeader?: string | null): SupabaseClient {
  return createClient(getSupabaseUrl(), getAnonOrPublishableKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    ...(authHeader
      ? {
          global: {
            headers: { Authorization: authHeader },
          },
        }
      : {}),
  });
}
