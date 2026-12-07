import { useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Logo } from '../components/Logo';
import { LangSwitch } from '../components/LangSwitch';
import { Button, Card, Chips, Field, Input, Notice, Select, useToast, cn } from '../components/ui';
import { Link, useNavigate } from '../lib/router';
import { useAuth, type AuthResult } from '../auth/AuthProvider';
import { useT } from '../i18n';
import { validateRegistration, type FieldErrors, type RegisterInput } from '../domain/registration';
import { DISTRICTS } from '../domain/geo';
import { categories } from '../domain/logic';
import type { Category, Role, Slot, Storage } from '../domain/types';

function AuthShell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/"><Logo /></Link><LangSwitch />
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16 pt-6 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-mute">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}

const ROLE_ICON: Record<string, IconName> = { donor: 'building', volunteer: 'heart', receiver: 'home', admin: 'shield' };

function ConfigNotice() {
  const { t } = useT();
  const { configured } = useAuth();
  if (configured) return null;
  return <div className="mb-6"><Notice tone="warn" title={t('auth.notConfigured.title')}>{t('auth.notConfigured')}</Notice></div>;
}

function OAuthButtons({ disabled }: { disabled?: boolean }) {
  const { t } = useT();
  const { signInWithProvider, configured } = useAuth();
  const [error, setError] = useState('');
  const go = async (p: 'google' | 'apple') => { setError(''); const r = await signInWithProvider(p); if (!r.ok) setError(r.error); };
  return (
    <div className="space-y-3">
      <Button variant="secondary" size="lg" className="w-full" disabled={disabled || !configured} onClick={() => go('google')} data-testid="oauth-google">{t('auth.google')}</Button>
      <Button variant="secondary" size="lg" className="w-full" disabled={disabled || !configured} onClick={() => go('apple')} data-testid="oauth-apple">{t('auth.apple')}</Button>
      {error && <p role="alert" className="text-sm text-red-600">{t(error)}</p>}
    </div>
  );
}

const Divider = ({ label }: { label: string }) => (
  <div className="my-5 flex items-center gap-3 text-xs text-mute"><span className="h-px flex-1 bg-line" />{label}<span className="h-px flex-1 bg-line" /></div>
);

export function Login() {
  const { t } = useT();
  const { signIn, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) { setError('val.required'); return; }
    setBusy(true);
    const r = await signIn(email, password);
    setBusy(false);
    if (!r.ok) setError(r.error); // success: the route redirects as soon as the profile is loaded
  };

  return (
    <AuthShell title={t('auth.login.title')} subtitle={t('auth.login.sub')}>
      <ConfigNotice />
      <Card className="max-w-md p-6">
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-4" noValidate>
          <Field label={t('field.email')}>{(id) => <Input id={id} type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} placeholder="name@example.kz" />}</Field>
          <Field label={t('field.password')}>{(id) => <Input id={id} type="password" autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} />}</Field>
          {error && <p role="alert" className="text-sm text-red-600" data-testid="login-error">{t(error)}</p>}
          <Button type="submit" className="w-full" size="lg" disabled={busy || !configured} data-testid="login-submit">{t('nav.signin')}</Button>
          <p className="text-center text-sm"><Link to="/forgot" className="text-forest hover:underline">{t('auth.forgot')}</Link></p>
        </form>
        <Divider label={t('auth.or')} />
        <OAuthButtons />
        <p className="mt-5 text-center text-sm text-mute">{t('auth.noAccount')} <Link to="/register" className="font-medium text-forest hover:underline">{t('nav.start')}</Link></p>
      </Card>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const { t } = useT();
  const { requestPasswordReset, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const submit = async () => {
    if (!email.trim()) { setError('val.required'); return; }
    const r = await requestPasswordReset(email);
    if (r.ok) setSent(true); else setError(r.error);
  };
  return (
    <AuthShell title={t('auth.forgot.title')} subtitle={t('auth.forgot.sub')}>
      <ConfigNotice />
      <Card className="max-w-md p-6">
        {sent ? <Notice tone="ok">{t('auth.forgot.sent')}</Notice> : (
          <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-4" noValidate>
            <Field label={t('field.email')}>{(id) => <Input id={id} type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} />}</Field>
            {error && <p role="alert" className="text-sm text-red-600">{t(error)}</p>}
            <Button type="submit" className="w-full" size="lg" disabled={!configured}>{t('auth.forgot.send')}</Button>
          </form>
        )}
        <p className="mt-5 text-center text-sm"><Link to="/login" className="text-forest hover:underline">{t('common.back')}</Link></p>
      </Card>
    </AuthShell>
  );
}

export function ResetPassword() {
  const { t } = useT();
  const { updatePassword } = useAuth();
  const nav = useNavigate();
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    if (pw.length < 8) { setError('val.password'); return; }
    const r: AuthResult = await updatePassword(pw);
    if (r.ok) nav('/'); else setError(r.error);
  };
  return (
    <AuthShell title={t('auth.reset.title')} subtitle={t('auth.reset.sub')}>
      <Card className="max-w-md p-6">
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-4" noValidate>
          <Field label={t('auth.reset.new')} hint={t('field.passwordHint')}>{(id) => <Input id={id} type="password" autoComplete="new-password" value={pw} onChange={(e) => { setPw(e.target.value); setError(''); }} />}</Field>
          {error && <p role="alert" className="text-sm text-red-600">{t(error)}</p>}
          <Button type="submit" className="w-full" size="lg">{t('auth.reset.save')}</Button>
        </form>
      </Card>
    </AuthShell>
  );
}



const emptyForm = () => ({
  email: '', password: '', contact: '', districtId: '', businessName: '', businessType: '', address: '', name: '',
  days: [] as number[], slots: [] as Slot[], organizationName: '', organizationType: '', needCategories: [] as Category[], storage: [] as Storage[],
});

type FormRole = Exclude<Role, 'admin'>;

export function RoleSelect({ onPick, signedIn }: { onPick?: (r: FormRole) => void; signedIn?: boolean }) {
  const { t } = useT();
  const nav = useNavigate();
  const pick = (r: FormRole) => (onPick ? onPick(r) : nav('/register/' + r));
  return (
    <AuthShell title={signedIn ? t('onboard.title') : t('reg.title')} subtitle={signedIn ? t('onboard.sub') : t('reg.sub')}>
      <ConfigNotice />
      <div className="grid gap-4 md:grid-cols-3">
        {(['donor', 'volunteer', 'receiver'] as const).map((r) => (
          <button key={r} onClick={() => pick(r)} data-testid={`role-${r}`}
            className="group rounded-xl border border-line bg-white p-6 text-left transition-all hover:-translate-y-0.5 hover:border-moss hover:shadow-md">
            <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-sage text-forest group-hover:bg-forest group-hover:text-white"><Icon name={ROLE_ICON[r]} size={23} /></span>
            <div className="mt-4 text-lg font-semibold">{t('role.' + r)}</div>
            <p className="mt-1 text-sm text-mute">{t('reg.roleDesc.' + r)}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-forest">{t('reg.choose')}<Icon name="arrowR" size={15} /></span>
          </button>
        ))}
      </div>
      {!signedIn && <>
        <div className="mt-8 max-w-md"><Divider label={t('auth.orOauth')} /><OAuthButtons /></div>
        <p className="mt-6 text-sm text-mute">{t('auth.haveAccount')} <Link to="/login" className="font-medium text-forest hover:underline">{t('nav.signin')}</Link></p>
      </>}
    </AuthShell>
  );
}

/** Shown after Google / Apple sign-in (or an incomplete sign-up) until a role and its details are saved. */
export function Onboarding() {
  const [role, setRole] = useState<FormRole | null>(null);
  if (!role) return <RoleSelect signedIn onPick={setRole} />;
  return <RegisterForm key={role} role={role} mode="onboarding" onBack={() => setRole(null)} />;
}

export function RegisterForm({ role, mode = 'signup', onBack }: { role: FormRole; mode?: 'signup' | 'onboarding'; onBack?: () => void }) {
  const { t, lang } = useT();
  const { signUp, completeOnboarding, profile, signOut, configured } = useAuth();
  const onboarding = mode === 'onboarding';
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const nav = useNavigate();
  const [f, setF] = useState(() => ({ ...emptyForm(), name: mode === 'onboarding' ? profile?.name ?? '' : '' }));
  const [errs, setErrs] = useState<FieldErrors>({});
  const [done, setDone] = useState<string | null>(null);
  const set = <K extends keyof ReturnType<typeof emptyForm>>(k: K, v: ReturnType<typeof emptyForm>[K]) => { setF((p) => ({ ...p, [k]: v })); setErrs((e) => { const { [k as string]: _, ...rest } = e; return rest; }); };
  const e = (k: string) => (errs[k] ? t(errs[k]) : undefined);

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const input: RegisterInput = { role, ...f, email: onboarding ? profile?.email ?? '' : f.email };
    const v = validateRegistration(input, !onboarding);
    setErrs(v);
    if (Object.keys(v).length) { toast(t('val.fixErrors'), 'error'); return; }
    setBusy(true);
    const res = onboarding ? await completeOnboarding(input) : await signUp(input);
    setBusy(false);
    if (!res.ok) { toast(t(res.error), 'error'); return; }
    if (!onboarding && res.needsConfirmation) setDone(f.email.trim().toLowerCase());
    // otherwise a session exists: the router sends the person to their dashboard once the profile loads
  };

  if (done) {
    return (
      <AuthShell title={t('reg.done.title')}>
        <Card className="max-w-xl p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage text-forest"><Icon name="mail" size={28} /></span>
          <p className="mt-4 text-mute" data-testid="confirm-sent">{t('reg.done.text')} <b className="text-ink">{done}</b></p>
          <div className="mt-4"><Notice tone="warn" icon="shield">{t('reg.done.unverified')}</Notice></div>
          <Button className="mt-6" size="lg" onClick={() => nav('/login')} data-testid="reg-enter">{t('nav.signin')}</Button>
        </Card>
      </AuthShell>
    );
  }

  const bizTypes = ['restaurant', 'bakery', 'supermarket', 'cafe', 'other'];
  const orgTypes = ['orphanage', 'community', 'foundation', 'shelter', 'other'];
  const days = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: d, label: t('day.' + d) }));
  const slots = (['morning', 'afternoon', 'evening'] as Slot[]).map((s) => ({ value: s, label: t('slot.' + s) }));
  const storages = (['ambient', 'cold', 'frozen'] as Storage[]).map((s) => ({ value: s, label: t('storage.' + s) }));

  return (
    <AuthShell title={t('reg.form.title.' + role)} subtitle={t('reg.form.sub')}>
      <ConfigNotice />
      <form onSubmit={submit} noValidate className="max-w-3xl space-y-6">
        <Card className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {role === 'donor' && <>
              <Field label={t('field.businessName')} required error={e('businessName')}>{(id) => <Input id={id} value={f.businessName} error={!!errs.businessName} onChange={(x) => set('businessName', x.target.value)} />}</Field>
              <Field label={t('field.businessType')} required error={e('businessType')}>{(id) => (
                <Select id={id} value={f.businessType} error={!!errs.businessType} onChange={(x) => set('businessType', x.target.value)}>
                  <option value="">{t('common.choose')}</option>{bizTypes.map((b) => <option key={b} value={b}>{t('biz.' + b)}</option>)}
                </Select>)}</Field>
            </>}
            {role === 'volunteer' && <Field label={t('field.fullName')} required error={e('name')} className="sm:col-span-2">{(id) => <Input id={id} value={f.name} error={!!errs.name} onChange={(x) => set('name', x.target.value)} />}</Field>}
            {role === 'receiver' && <>
              <Field label={t('field.orgName')} required error={e('organizationName')}>{(id) => <Input id={id} value={f.organizationName} error={!!errs.organizationName} onChange={(x) => set('organizationName', x.target.value)} />}</Field>
              <Field label={t('field.orgType')} required error={e('organizationType')}>{(id) => (
                <Select id={id} value={f.organizationType} error={!!errs.organizationType} onChange={(x) => set('organizationType', x.target.value)}>
                  <option value="">{t('common.choose')}</option>{orgTypes.map((b) => <option key={b} value={b}>{t('org.' + b)}</option>)}
                </Select>)}</Field>
            </>}
            {role !== 'volunteer' && <Field label={t('field.address')} required error={e('address')} className="sm:col-span-2">{(id) => <Input id={id} value={f.address} error={!!errs.address} onChange={(x) => set('address', x.target.value)} placeholder={t('field.addressPh')} />}</Field>}
            <Field label={t('field.district')} required error={e('districtId')} hint={t('field.districtHint')}>{(id) => (
              <Select id={id} value={f.districtId} error={!!errs.districtId} onChange={(x) => set('districtId', x.target.value)}>
                <option value="">{t('common.choose')}</option>{DISTRICTS.map((d) => <option key={d.id} value={d.id}>{d.name[lang]}</option>)}
              </Select>)}</Field>
            <Field label={t('field.contact')} required error={e('contact')}>{(id) => <Input id={id} type="tel" value={f.contact} error={!!errs.contact} onChange={(x) => set('contact', x.target.value)} placeholder="+7 7__ ___ __ __" />}</Field>
          </div>

          {role === 'volunteer' && <>
            <Field label={t('field.days')} required error={e('days')}>{() => <Chips multi options={days} value={f.days} onChange={(v) => set('days', v)} label={t('field.days')} />}</Field>
            <Field label={t('field.slots')} required error={e('slots')}>{() => <Chips multi options={slots} value={f.slots} onChange={(v) => set('slots', v)} label={t('field.slots')} />}</Field>
          </>}
          {role === 'receiver' && <>
            <Field label={t('field.storage')} required error={e('storage')} hint={t('field.storageHint')}>{() => <Chips multi options={storages} value={f.storage} onChange={(v) => set('storage', v)} label={t('field.storage')} />}</Field>
            <Field label={t('field.needs')} hint={t('field.needsHint')}>{() => <Chips multi options={categories.map((c) => ({ value: c, label: t('cat.' + c) }))} value={f.needCategories} onChange={(v) => set('needCategories', v)} label={t('field.needs')} />}</Field>
          </>}
        </Card>

        {!onboarding && <Card className="space-y-4 p-6">
          <h2 className="text-sm font-semibold">{t('reg.account')}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('field.email')} required error={e('email')}>{(id) => <Input id={id} type="email" autoComplete="off" value={f.email} error={!!errs.email} onChange={(x) => set('email', x.target.value)} />}</Field>
            <Field label={t('field.password')} required error={e('password')} hint={t('field.passwordHint')}>{(id) => <Input id={id} type="password" autoComplete="new-password" value={f.password} error={!!errs.password} onChange={(x) => set('password', x.target.value)} />}</Field>
          </div>
        </Card>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" disabled={busy || !configured} data-testid="reg-submit">{onboarding ? t('onboard.save') : t('reg.submit')}</Button>
          <Button variant="secondary" size="lg" onClick={() => (onboarding ? onBack?.() : nav('/register'))}>{t('common.back')}</Button>
          {onboarding && <Button variant="ghost" size="lg" onClick={() => void signOut()}>{t('nav.logout')}</Button>}
        </div>
      </form>
    </AuthShell>
  );
}
void cn;
