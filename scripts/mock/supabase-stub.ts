// Used by the sandbox/offline build when the real @supabase/supabase-js package is not installed.
// The app never calls it unless VITE_SUPABASE_* are set, so the UI shows "auth server not connected".
export const createClient = (): never => { throw new Error('Supabase client is not available in this build'); };
export type Session = { user: { id: string } };
export type SupabaseClient = never;
