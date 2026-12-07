// Loose typing used ONLY by the offline typecheck in this sandbox (the real package ships its own types).
declare module '@supabase/supabase-js' {
  export type Session = { user: { id: string; email?: string } };
  export type SupabaseClient = any;
  export function createClient(url: string, key: string, opts?: unknown): SupabaseClient;
}
