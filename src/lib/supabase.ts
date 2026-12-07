// Supabase browser client. Only the public URL and the anon (publishable) key belong here —
// never the service_role key. Row level security in the database is what protects the data.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = /^https?:\/\//.test(url) && anonKey.length > 20;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        flowType: 'pkce',            // OAuth and e-mail links return as ?code=… (works with the hash router)
        persistSession: true,        // session kept in localStorage by supabase-js
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
