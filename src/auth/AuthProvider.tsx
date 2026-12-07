// Authentication state backed by Supabase Auth + the `profiles` tables (see supabase/migrations).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { toProfileMeta, type RegisterInput } from '../domain/registration';
import type { Role, Slot, Storage, Verification } from '../domain/types';

export interface Profile {
  id: string; email: string; role: Role | null; name: string; verification: Verification; createdAt: string;
  contact: string; district: string; location: { x: number; y: number };
  donor?: { businessName: string; businessType: string; address: string };
  volunteer?: { days: number[]; slots: Slot[] };
  receiver?: { organizationName: string; organizationType: string; address: string; storage: Storage[]; needCategories: string[] };
}

type Status = 'loading' | 'out' | 'in';
export type Provider = 'google' | 'apple';
export type AuthResult = { ok: true; needsConfirmation?: boolean } | { ok: false; error: string };

interface AuthValue {
  configured: boolean;
  status: Status;
  profile: Profile | null;
  /** true while the user arrived through a password-recovery e-mail link */
  recovery: boolean;
  signUp: (input: RegisterInput) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signInWithProvider: (p: Provider) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
  completeOnboarding: (input: RegisterInput) => Promise<AuthResult>;
  refreshProfile: () => Promise<void>;
}
const Ctx = createContext<AuthValue | null>(null);

const NOT_CONFIGURED: AuthResult = { ok: false, error: 'auth.notConfigured' };
const origin = () => window.location.origin + import.meta.env.BASE_URL; // works on a sub-path such as /eat1st/

function mapError(err: { message?: string; status?: number; code?: string } | null): string {
  const m = (err?.message ?? '').toLowerCase();
  const c = err?.code ?? '';
  if (c === 'invalid_credentials' || m.includes('invalid login credentials')) return 'auth.invalid';
  if (c === 'email_not_confirmed' || m.includes('email not confirmed')) return 'auth.notConfirmed';
  if (c === 'user_already_exists' || m.includes('already registered')) return 'val.emailTaken';
  if (c === 'weak_password' || m.includes('password should be')) return 'val.password';
  if (err?.status === 429 || m.includes('rate limit')) return 'auth.rate';
  if (c === 'validation_failed' || m.includes('provider is not enabled') || m.includes('unsupported provider')) return 'auth.providerOff';
  if (m.includes('role already set')) return 'auth.roleSet';
  return 'auth.error';
}

async function loadProfile(userId: string): Promise<Profile | null> {
  if (!supabase) return null;
  const { data: p, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error || !p) return null;
  const out: Profile = {
    id: p.id, email: p.email, role: p.role, name: p.display_name ?? '', verification: p.verification, createdAt: p.created_at,
    contact: p.contact ?? '', district: p.district ?? '', location: { x: Number(p.loc_x ?? 50), y: Number(p.loc_y ?? 35) },
  };
  if (p.role === 'donor') {
    const { data } = await supabase.from('donor_profiles').select('*').eq('user_id', userId).maybeSingle();
    if (data) out.donor = { businessName: data.business_name, businessType: data.business_type, address: data.address };
  } else if (p.role === 'volunteer') {
    const { data } = await supabase.from('volunteer_profiles').select('*').eq('user_id', userId).maybeSingle();
    if (data) out.volunteer = { days: data.availability_days, slots: data.availability_slots };
  } else if (p.role === 'receiver') {
    const { data } = await supabase.from('receiver_profiles').select('*').eq('user_id', userId).maybeSingle();
    if (data) out.receiver = { organizationName: data.organization_name, organizationType: data.organization_type, address: data.address, storage: data.storage, needCategories: data.need_categories };
  }
  return out;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(isSupabaseConfigured);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [recovery, setRecovery] = useState(false);

  // 1) session: restore from storage, then follow changes
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) { setSession(data.session); setBooting(false); } });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // keep this callback synchronous: awaiting supabase calls in here can deadlock the client
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') { setProfile(null); setRecovery(false); }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  // 2) profile row(s) for the signed-in user
  const userId = session?.user.id ?? null;
  const refreshProfile = useCallback(async () => {
    if (!userId) { setProfile(null); return; }
    setProfile(await loadProfile(userId));
  }, [userId]);
  useEffect(() => {
    if (!userId) { setProfile(null); setProfileLoading(false); return; }
    let alive = true;
    setProfileLoading(true);
    loadProfile(userId).then((p) => { if (alive) { setProfile(p); setProfileLoading(false); } });
    return () => { alive = false; };
  }, [userId]);

  const signUp = useCallback<AuthValue['signUp']>(async (input) => {
    if (!supabase) return NOT_CONFIGURED;
    const meta = toProfileMeta(input);
    const { data, error } = await supabase.auth.signUp({
      email: input.email.trim().toLowerCase(), password: input.password,
      options: { emailRedirectTo: origin(), data: { role: input.role, ...meta } },
    });
    if (error) return { ok: false, error: mapError(error) };
    // With "Confirm e-mail" on, an already registered address returns a user without identities.
    if (data.user && data.user.identities && data.user.identities.length === 0) return { ok: false, error: 'val.emailTaken' };
    return { ok: true, needsConfirmation: !data.session };
  }, []);

  const signIn = useCallback<AuthValue['signIn']>(async (email, password) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    return error ? { ok: false, error: mapError(error) } : { ok: true };
  }, []);

  const signInWithProvider = useCallback<AuthValue['signInWithProvider']>(async (provider) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: origin() } });
    return error ? { ok: false, error: mapError(error) } : { ok: true };
  }, []);

  const signOut = useCallback(async () => { if (supabase) await supabase.auth.signOut(); setProfile(null); }, []);

  const requestPasswordReset = useCallback<AuthValue['requestPasswordReset']>(async (email) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: origin() });
    return error ? { ok: false, error: mapError(error) } : { ok: true };
  }, []);

  const updatePassword = useCallback<AuthValue['updatePassword']>(async (password) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, error: mapError(error) };
    setRecovery(false);
    return { ok: true };
  }, []);

  const completeOnboarding = useCallback<AuthValue['completeOnboarding']>(async (input) => {
    if (!supabase) return NOT_CONFIGURED;
    const { error } = await supabase.rpc('complete_onboarding', { p_role: input.role, p_meta: toProfileMeta(input) });
    if (error) return { ok: false, error: mapError(error) };
    await refreshProfile();
    return { ok: true };
  }, [refreshProfile]);

  const status: Status = booting || (userId !== null && profileLoading) ? 'loading' : session ? 'in' : 'out';
  const value = useMemo<AuthValue>(() => ({
    configured: isSupabaseConfigured, status, profile, recovery, signUp, signIn, signInWithProvider, signOut,
    requestPasswordReset, updatePassword, completeOnboarding, refreshProfile,
  }), [status, profile, recovery, signUp, signIn, signInWithProvider, signOut, requestPasswordReset, updatePassword, completeOnboarding, refreshProfile]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('AuthProvider missing');
  return v;
}
