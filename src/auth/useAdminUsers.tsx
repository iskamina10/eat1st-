// Admin-only view of all accounts. The database enforces access: only a profile with role 'admin'
// can read other people's rows (RLS) or change verification (admin_set_verification checks is_admin()).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import type { Role, Verification } from '../domain/types';

export interface AdminUser { id: string; name: string; email: string; role: Role | null; verified: Verification; createdAt: string }
interface Value {
  users: AdminUser[]; loading: boolean; error: boolean;
  reload: () => Promise<void>;
  setVerification: (id: string, status: Verification) => Promise<boolean>;
}
const Ctx = createContext<Value | null>(null);

export function AdminUsersProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    if (!supabase) { setLoading(false); setError(true); return; }
    const { data, error: err } = await supabase.from('profiles').select('id,email,role,display_name,verification,created_at').order('created_at', { ascending: false });
    if (err) { setError(true); setLoading(false); return; }
    setUsers((data ?? []).map((p) => ({ id: p.id, name: p.display_name || p.email, email: p.email, role: p.role, verified: p.verification, createdAt: p.created_at })));
    setError(false); setLoading(false);
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const setVerification = useCallback(async (id: string, status: Verification) => {
    if (!supabase) return false;
    const { error: err } = await supabase.rpc('admin_set_verification', { p_user: id, p_status: status });
    if (err) return false;
    await reload();
    return true;
  }, [reload]);

  const value = useMemo(() => ({ users, loading, error, reload, setVerification }), [users, loading, error, reload, setVerification]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAdminUsers() {
  const v = useContext(Ctx);
  if (!v) throw new Error('AdminUsersProvider missing');
  return v;
}
