// In-memory stand-in for @supabase/supabase-js, used ONLY by scripts/e2e-auth.mjs to drive the UI.
// It mimics the server rules written in supabase/migrations (role whitelist, admin-only reads and
// verification); the real rules are tested against Postgres in supabase/tests/rls_test.sql.
type Row = Record<string, any>;
const DB_KEY = 'mock.db', SESSION_KEY = 'mock.session';
const ROLES = ['donor', 'volunteer', 'receiver'];
const POINTS = [['Центр', 49.8032, 73.1094], ['Майкудук', 49.828, 73.0215], ['Юго-Восток', 49.7872, 73.146], ['Пришахтинск', 49.8208, 73.1688]].map(([n, lat, lng], i) => ({ id: 'cp-' + i, name: `Тестовая точка «${n}»`, district: n, address: 'Тестовая локация (адрес не задан)', capacity_kg: 300, storage: ['ambient', 'cold'], open: true, lat, lng, is_test: true }));
const load = (): { users: Row[]; profiles: Row[]; donor_profiles: Row[]; volunteer_profiles: Row[]; receiver_profiles: Row[]; collection_points: Row[] } => {
  try { const r = localStorage.getItem(DB_KEY); if (r) return JSON.parse(r); } catch { /* fresh */ }
  const id = 'admin-1';
  return {
    users: [{ id, email: 'admin@mock.test', password: 'AdminPass123', confirmed: true }],
    profiles: [{ id, email: 'admin@mock.test', role: 'admin', display_name: 'Admin', verification: 'verified', created_at: new Date().toISOString() }],
    donor_profiles: [], volunteer_profiles: [], receiver_profiles: [], collection_points: POINTS,
  };
};
let db = load();
const save = () => localStorage.setItem(DB_KEY, JSON.stringify(db));
const uid = () => 'u-' + Math.random().toString(36).slice(2, 10);
const listeners = new Set<(e: string, s: any) => void>();
const getSess = () => { try { const r = localStorage.getItem(SESSION_KEY); return r ? JSON.parse(r) : null; } catch { return null; } };
const setSess = (s: any, ev: string) => { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); setTimeout(() => listeners.forEach((l) => l(ev, s)), 0); };
const sessionFor = (userId: string) => { const u = db.users.find((x) => x.id === userId)!; return { user: { id: u.id, email: u.email } }; };
const me = () => getSess()?.user?.id as string | undefined;
const isAdmin = () => db.profiles.find((p) => p.id === me())?.role === 'admin';

function applyProfile(userId: string, role: string, m: Row) {
  if (!ROLES.includes(role)) throw { message: 'invalid role', code: '22023' };
  if (String(m.contact ?? '').replace(/\D/g, '').length < 7 || !m.district) throw { message: 'invalid contact', code: '22023' };
  let name = '';
  if (role === 'donor') { name = (m.business_name ?? '').trim(); if (!name || !m.address) throw { message: 'missing', code: '22023' }; db.donor_profiles.push({ user_id: userId, business_name: name, business_type: m.business_type ?? 'other', address: m.address }); }
  if (role === 'volunteer') { name = (m.name ?? '').trim(); if (!name) throw { message: 'missing', code: '22023' }; db.volunteer_profiles.push({ user_id: userId, availability_days: m.days ?? [], availability_slots: m.slots ?? [] }); }
  if (role === 'receiver') { name = (m.organization_name ?? '').trim(); if (!name || !m.address) throw { message: 'missing', code: '22023' }; db.receiver_profiles.push({ user_id: userId, organization_name: name, organization_type: m.organization_type ?? 'other', address: m.address, storage: m.storage ?? [], need_categories: m.need_categories ?? [] }); }
  Object.assign(db.profiles.find((p) => p.id === userId)!, { role, display_name: name, contact: m.contact, district: m.district, loc_x: m.loc_x ?? 50, loc_y: m.loc_y ?? 35 });
}

class Query {
  private filters: [string, any][] = []; private ordered = false; private one = false;
  constructor(private table: string, private cols: string) {}
  eq(k: string, v: any) { this.filters.push([k, v]); return this; }
  order() { this.ordered = true; return this; }
  maybeSingle() { this.one = true; return this; }
  then(res: (v: any) => any) {
    if (this.table === 'collection_points') return Promise.resolve({ data: (db as any).collection_points, error: null }).then(res);
    if (this.table === 'receivers_directory') {
      const viewer = db.profiles.find((p) => p.id === me());
      const rows = viewer?.verification === 'verified'
        ? db.receiver_profiles.flatMap((r) => { const p = db.profiles.find((x) => x.id === r.user_id)!; return p.verification === 'verified' ? [{ id: p.id, organization_name: r.organization_name, organization_type: r.organization_type, address: r.address, loc_x: p.loc_x, loc_y: p.loc_y, need_categories: r.need_categories }] : []; })
        : [];
      return Promise.resolve({ data: rows, error: null }).then(res);
    }
    let rows: Row[] = ((db as any)[this.table] as Row[]).filter((r) => this.filters.every(([k, v]) => r[k] === v));
    const key = this.table === 'profiles' ? 'id' : 'user_id';
    if (!isAdmin()) rows = rows.filter((r) => r[key] === me());
    if (this.cols !== '*') rows = rows.map((r) => ({ ...r }));
    return Promise.resolve(this.one ? { data: rows[0] ?? null, error: null } : { data: rows, error: null }).then(res);
  }
}

export const createClient = () => ({
  auth: {
    async getSession() { return { data: { session: getSess() } }; },
    onAuthStateChange(cb: (e: string, s: any) => void) { listeners.add(cb); return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }; },
    async signUp({ email, password, options }: any) {
      email = email.toLowerCase();
      if (db.users.some((u) => u.email === email)) return { data: { user: { identities: [] }, session: null }, error: null };
      const id = uid(); const confirmed = (window as any).__mockAutoConfirm === true;
      db.users.push({ id, email, password, confirmed }); db.profiles.push({ id, email, role: null, display_name: '', verification: 'pending', created_at: new Date().toISOString() });
      const m = options?.data ?? {}; if (ROLES.includes(m.role)) { try { applyProfile(id, m.role, m); } catch { /* leave empty */ } }
      save();
      if (confirmed) { setSess(sessionFor(id), 'SIGNED_IN'); return { data: { user: { identities: [{}] }, session: sessionFor(id) }, error: null }; }
      return { data: { user: { identities: [{}] }, session: null }, error: null };
    },
    async signInWithPassword({ email, password }: any) {
      const u = db.users.find((x) => x.email === email.toLowerCase());
      if (!u || u.password !== password) return { data: {}, error: { message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 } };
      if (!u.confirmed) return { data: {}, error: { message: 'Email not confirmed', code: 'email_not_confirmed', status: 400 } };
      setSess(sessionFor(u.id), 'SIGNED_IN'); return { data: { session: sessionFor(u.id) }, error: null };
    },
    async signInWithOAuth({ provider }: any) {
      if (provider === 'apple') return { data: {}, error: { message: 'Unsupported provider: provider is not enabled', code: 'validation_failed', status: 400 } };
      let u = db.users.find((x) => x.email === 'google.user@mock.test');
      if (!u) { u = { id: uid(), email: 'google.user@mock.test', password: '', confirmed: true }; db.users.push(u); db.profiles.push({ id: u.id, email: u.email, role: null, display_name: 'Google User', verification: 'pending', created_at: new Date().toISOString() }); save(); }
      setSess(sessionFor(u.id), 'SIGNED_IN'); return { data: {}, error: null };
    },
    async signOut() { setSess(null, 'SIGNED_OUT'); return { error: null }; },
    async resetPasswordForEmail() { return { data: {}, error: null }; },
    async updateUser({ password }: any) { const u = db.users.find((x) => x.id === me()); if (u) { u.password = password; save(); } return { data: {}, error: null }; },
  },
  from(table: string, ) { return { select: (cols: string) => new Query(table, cols) }; },
  async rpc(fn: string, args: any) {
    try {
      if (fn === 'complete_onboarding') {
        const p = db.profiles.find((x) => x.id === me()); if (!p) throw { message: 'not authenticated' };
        if (p.role) throw { message: 'role already set', code: '42501' };
        applyProfile(p.id, args.p_role, args.p_meta ?? {}); save(); return { data: null, error: null };
      }
      if (fn === 'admin_set_verification') {
        if (!isAdmin()) throw { message: 'forbidden', code: '42501' };
        const p = db.profiles.find((x) => x.id === args.p_user && x.role !== 'admin'); if (!p) throw { message: 'user not found' };
        p.verification = args.p_status; save(); return { data: null, error: null };
      }
      throw { message: 'unknown function' };
    } catch (e: any) { return { data: null, error: e }; }
  },
});
// test hooks (never present in a real build)
(window as any).__mockConfirmEmail = (email: string) => { const u = db.users.find((x) => x.email === email.toLowerCase()); if (u) { u.confirmed = true; save(); } };
(window as any).__mockRecovery = () => { const a = db.users.find((u) => u.email === 'admin@mock.test')!; setSess(sessionFor(a.id), 'PASSWORD_RECOVERY'); };
export type Session = any; export type SupabaseClient = any;
