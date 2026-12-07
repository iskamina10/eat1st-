// Operational state (donations, tasks, transfers, notifications).
//
// Identity comes from Supabase Auth (see ../auth). The operational data below is NOT in the database
// yet (Stage 2): it is kept per signed-in user in this browser's localStorage, so it is never shared
// between people. The UI says so (DashboardLayout banner).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth, type Profile } from '../auth/AuthProvider';
import { buildInitialState, SCHEMA } from './initial';
import { loadDirectory } from '../auth/directory';
import { recompute, uid } from './logic';
import type { Frequency, Need, Priority, Result, State, Unit, User } from './types';

const keyFor = (userId: string) => `eat1st.ops.v${SCHEMA}.${userId}`;

/** Mirrors the signed-in person's profile into the state so the existing screens can read it. Idempotent. */
export function mergeProfile(s: State, p: Profile): void {
  if (!p.role) return;
  const user: User = { id: p.id, name: p.name, email: p.email, role: p.role, verified: p.verification, createdAt: p.createdAt };
  const i = s.users.findIndex((u) => u.id === p.id);
  if (i >= 0) s.users[i] = user; else s.users.push(user);
  const location = p.location;
  if (p.role === 'donor' && p.donor) {
    const rec = { userId: p.id, businessName: p.donor.businessName, businessType: p.donor.businessType as never, address: p.donor.address, contact: p.contact, location };
    const j = s.donors.findIndex((d) => d.userId === p.id); if (j >= 0) s.donors[j] = rec; else s.donors.push(rec);
  } else if (p.role === 'volunteer' && p.volunteer) {
    const old = s.volunteers.find((v) => v.userId === p.id);
    const rec = { userId: p.id, contact: p.contact, availability: { days: p.volunteer.days, slots: p.volunteer.slots }, location, district: p.district, completedTasks: old?.completedTasks ?? 0, kgDelivered: old?.kgDelivered ?? 0 };
    const j = s.volunteers.findIndex((v) => v.userId === p.id); if (j >= 0) s.volunteers[j] = rec; else s.volunteers.push(rec);
  } else if (p.role === 'receiver' && p.receiver) {
    const old = s.receivers.find((r) => r.userId === p.id);
    const needs: Need[] = old?.needs ?? p.receiver.needCategories.map((c) => ({ id: uid('need'), category: c as never, quantity: 20, unit: 'packages' as Unit, priority: 'medium' as Priority, frequency: 'weekly' as Frequency, storageNote: '' }));
    const rec = { userId: p.id, organizationName: p.receiver.organizationName, organizationType: p.receiver.organizationType as never, address: p.receiver.address, contact: p.contact, location, storage: old?.storage ?? p.receiver.storage as never, storageCapacityKg: old?.storageCapacityKg ?? 100, needs };
    const j = s.receivers.findIndex((r) => r.userId === p.id); if (j >= 0) s.receivers[j] = rec; else s.receivers.push(rec);
  }
}

function load(profile: Profile | null): State {
  let s: State | null = null;
  if (profile) {
    try {
      const raw = localStorage.getItem(keyFor(profile.id));
      if (raw) { const parsed = JSON.parse(raw) as State; if (parsed.schema === SCHEMA) s = parsed; }
    } catch { /* start empty */ }
  }
  s ??= buildInitialState();
  if (profile) mergeProfile(s, profile);
  return s;
}

interface StoreValue {
  state: State;
  me: User | null;
  /** Run a mutation against the latest state. The mutation runs synchronously; only successful results are committed. */
  act: <T>(fn: (draft: State) => Result<T>) => Result<T>;
  logout: () => void;
  persistError: boolean;
}
const Ctx = createContext<StoreValue | null>(null);

function OpsStore({ profile, children }: { profile: Profile | null; children: ReactNode }) {
  const { signOut } = useAuth();
  const [state, setState] = useState<State>(() => load(profile));
  const ref = useRef(state);
  const [persistError, setPersistError] = useState(false);
  const uidRef = profile?.id ?? null;

  const commit = useCallback((next: State) => {
    ref.current = next;
    setState(next);
    if (!uidRef) return;
    try { localStorage.setItem(keyFor(uidRef), JSON.stringify(next)); setPersistError(false); } catch { setPersistError(true); }
  }, [uidRef]);

  // profile changed on the server (e.g. an admin verified the account)
  useEffect(() => {
    if (!profile) return;
    const draft = structuredClone(ref.current);
    mergeProfile(draft, profile);
    commit(draft);
  }, [profile, commit]);

  // shared directory: collection points + verified organisations (read-only, from the database)
  useEffect(() => {
    if (!profile?.role) return;
    let alive = true;
    loadDirectory().then((dir) => {
      if (!alive || !dir) return;
      const draft = structuredClone(ref.current);
      if (dir.points.length) draft.points = dir.points;
      draft.orgDirectory = dir.orgs.filter((o) => o.id !== profile.id);
      commit(draft);
    });
    return () => { alive = false; };
  }, [profile?.id, profile?.role, profile?.verification, commit]);

  const act = useCallback(<T,>(fn: (draft: State) => Result<T>): Result<T> => {
    const draft = structuredClone(ref.current);
    const res = fn(draft);
    if (res.ok) { recompute(draft); commit(draft); }
    return res;
  }, [commit]);

  const logout = useCallback(() => { void signOut(); }, [signOut]);

  const me = useMemo<User | null>(
    () => (profile?.role ? { id: profile.id, name: profile.name, email: profile.email, role: profile.role, verified: profile.verification, createdAt: profile.createdAt } : null),
    [profile],
  );
  const value = useMemo(() => ({ state, me, act, logout, persistError }), [state, me, act, logout, persistError]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  // a fresh store per signed-in person, so two accounts in one browser never see each other's data
  return <OpsStore key={profile?.id ?? 'anon'} profile={profile}>{children}</OpsStore>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('StoreProvider missing');
  return v;
}
