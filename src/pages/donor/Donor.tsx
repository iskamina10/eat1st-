import { useMemo, useRef, useState } from 'react';
import { DashboardLayout, type NavItem } from '../../components/DashboardLayout';
import { Icon } from '../../components/Icon';
import { DonationBadge, DONATION_STEPS } from '../../components/status';
import { NotificationsPage, useMyNotifications } from '../../components/Notifications';
import { AreaChart } from '../../components/charts';
import { MapView, type Marker } from '../../components/MapView';
import { Button, ButtonLink, Card, Check, EmptyState, Field, Input, Notice, PageHeader, Select, Stat, Stepper, Tabs, Textarea, useToast, Badge } from '../../components/ui';
import { useStore } from '../../domain/store';
import { useT } from '../../i18n';
import { useNavigate, usePath } from '../../lib/router';
import { addDays, publishDonation, todayStr, validateDonation, type DonationInput, type FieldErrors } from '../../domain/actions';
import { DEFAULT_UNIT_WEIGHT, categories, checkPointFor, donationKg, nearestCompatiblePoint, pointFreeKg, rescuedKg, remainingQty, userName } from '../../domain/logic';
import { distanceKm } from '../../domain/geo';
import { fmtDate, fmtNum, fmtWindow, fileToDataUrl, timeAgo } from '../../lib/format';
import type { Donation, Storage, Unit } from '../../domain/types';

export function DonorApp() {
  const { t } = useT();
  const path = usePath();
  const { unread } = useMyNotifications();
  const nav: NavItem[] = [
    { to: '/donor', label: t('nav.overview'), icon: 'home', exact: true },
    { to: '/donor/create', label: t('donor.nav.create'), icon: 'plus' },
    { to: '/donor/donations', label: t('donor.nav.donations'), icon: 'package' },
    { to: '/donor/points', label: t('donor.nav.points'), icon: 'warehouse' },
    { to: '/donor/notifications', label: t('notif.title'), icon: 'bell', badge: unread || undefined },
  ];
  return (
    <DashboardLayout nav={nav}>
      {path === '/donor/create' ? <CreateDonation /> : path === '/donor/donations' ? <DonationsList /> : path === '/donor/points' ? <PointsPage /> : path === '/donor/notifications' ? <NotificationsPage /> : <Overview />}
    </DashboardLayout>
  );
}

function useMyDonations() {
  const { state, me } = useStore();
  return state.donations.filter((d) => d.donorId === me?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function Overview() {
  const { t, lang } = useT();
  const { state, me } = useStore();
  const mine = useMyDonations();
  const { list } = useMyNotifications();
  const active = mine.filter((d) => d.status !== 'received').length;
  const done = mine.filter((d) => d.status === 'received').length;
  const kg = rescuedKg(state, me!.id);
  // weekly kg for the last 8 weeks
  const weekly = useMemo(() => {
    const out = Array.from({ length: 8 }, (_, i) => ({ label: fmtDate(lang, new Date(Date.now() - (7 - i) * 7 * 864e5).toISOString()), value: 0 }));
    for (const tr of state.transfers) {
      if (tr.status !== 'received' && tr.status !== 'confirmed') continue;
      const d = state.donations.find((x) => x.id === tr.donationId);
      if (!d || d.donorId !== me!.id) continue;
      const wk = Math.floor((Date.now() - new Date(tr.receivedAt ?? d.createdAt).getTime()) / (7 * 864e5));
      if (wk >= 0 && wk < 8) out[7 - wk].value += tr.quantity * d.unitWeightKg;
    }
    return out.map((o) => ({ ...o, value: Math.round(o.value * 10) / 10 }));
  }, [state, me, lang]);

  return (
    <div>
      <PageHeader title={t('donor.title')} subtitle={t('donor.sub')} actions={<ButtonLink href="#/donor/create" icon="plus">{t('donor.nav.create')}</ButtonLink>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon="package" label={t('donor.stat.total')} value={mine.length} />
        <Stat icon="leaf" label={t('donor.stat.kg')} value={fmtNum(lang, kg)} hint={t('common.kg')} />
        <Stat icon="clock" label={t('donor.stat.active')} value={active} tone="amber" />
        <Stat icon="checkCircle" label={t('donor.stat.completed')} value={done} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">{t('donor.chart.title')}</h2>
          <AreaChart data={weekly} unit={t('common.kg')} ariaLabel={t('donor.chart.title')} />
        </Card>
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-3 text-sm font-semibold">{t('common.recent')}</div>
          {list.length === 0 ? <div className="p-5"><EmptyState icon="bell" title={t('notif.empty')} /></div> : (
            <ul className="divide-y divide-line">
              {list.slice(0, 5).map((n) => (
                <li key={n.id} className="px-5 py-3"><div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{n.title[lang]}</span><span className="shrink-0 text-[11px] text-mute">{timeAgo(lang, n.createdAt, t)}</span></div><div className="mt-0.5 text-[13px] text-mute">{n.message[lang]}</div></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function DonationsList() {
  const { t, lang } = useT();
  const { state } = useStore();
  const mine = useMyDonations();
  const [tab, setTab] = useState<'all' | 'active' | 'done'>('all');
  const shown = mine.filter((d) => tab === 'all' || (tab === 'done' ? d.status === 'received' : d.status !== 'received'));
  return (
    <div>
      <PageHeader title={t('donor.nav.donations')} subtitle={t('donor.list.sub')} actions={<ButtonLink href="#/donor/create" icon="plus">{t('donor.nav.create')}</ButtonLink>} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'all', label: t('common.all'), count: mine.length },
        { id: 'active', label: t('common.active'), count: mine.filter((d) => d.status !== 'received').length },
        { id: 'done', label: t('common.completed'), count: mine.filter((d) => d.status === 'received').length },
      ]} />
      {shown.length === 0 ? (
        <EmptyState icon="package" title={t('donor.empty.title')} text={t('donor.empty.text')} action={<ButtonLink href="#/donor/create" icon="plus">{t('donor.nav.create')}</ButtonLink>} />
      ) : (
        <div className="space-y-4">
          {shown.map((d) => <DonationCard key={d.id} d={d} />)}
        </div>
      )}
    </div>
  );
}

function DonationCard({ d }: { d: Donation }) {
  const { t, lang } = useT();
  const { state } = useStore();
  const task = state.tasks.find((x) => x.donationId === d.id);
  const transfers = state.transfers.filter((x) => x.donationId === d.id);
  const point = state.points.find((p) => p.id === d.collectionPointId);
  const step = DONATION_STEPS.indexOf(d.status);
  const receiver = transfers[0] && state.receivers.find((r) => r.userId === transfers[0].receiverId);
  return (
    <Card className="p-5" data-testid="donation-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {d.image ? <img src={d.image} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-sage text-forest"><Icon name="package" size={24} /></span>}
          <div className="min-w-0">
            <div className="truncate font-semibold">{d.productName}</div>
            <div className="mt-0.5 text-[13px] text-mute">{t('cat.' + d.category)} · {d.quantity} {t('unit.' + d.unit)} · ≈{donationKg(d)} {t('common.kg')}</div>
            <div className="text-[13px] text-mute">{t('field.expiry')}: {fmtDate(lang, d.expirationDate)} · {t('donor.pickup')}: {fmtWindow(lang, d.pickupFrom, d.pickupTo)}</div>
          </div>
        </div>
        <DonationBadge s={d.status} />
      </div>
      <div className="mt-5 overflow-x-auto"><div className="min-w-[520px]"><Stepper steps={DONATION_STEPS.map((s) => t('status.donation.' + s))} current={d.status === 'received' ? DONATION_STEPS.length : step} /></div></div>
      <div className="mt-4 grid gap-2 border-t border-line pt-3 text-[13px] sm:grid-cols-3">
        <div><span className="text-mute">{t('donor.volunteer')}: </span><span className="font-medium">{task?.volunteerId ? userName(state, task.volunteerId) : t('donor.noVolunteer')}</span></div>
        <div><span className="text-mute">{t('field.point')}: </span><span className="font-medium">{point?.name}</span></div>
        <div><span className="text-mute">{t('donor.receiver')}: </span><span className="font-medium">{receiver?.organizationName ?? t('donor.noReceiver')}</span>{transfers.length > 0 && remainingQty(state, d) > 0 && <Badge tone="neutral">{t('donor.partial', { n: remainingQty(state, d), unit: t('unit.' + d.unit) })}</Badge>}</div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- Create donation
const blank = (): DonationInput => ({
  productName: '', category: '', description: '', quantity: 0, unit: 'packages', unitWeightKg: DEFAULT_UNIT_WEIGHT.packages, image: undefined,
  expirationDate: '', windowDate: todayStr(), fromTime: '', toTime: '', pickupAddress: '', storage: '', storageNote: '', collectionPointId: '',
  safety: { sealed: false, dates: false, notExpired: false, storage: false, responsibility: false },
});

function CreateDonation() {
  const { t, lang } = useT();
  const { state, act, me } = useStore();
  const toast = useToast();
  const go = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const donor = state.donors.find((d) => d.userId === me!.id)!;
  const [f, setF] = useState<DonationInput>(() => ({ ...blank(), pickupAddress: donor.address }));
  const [errs, setErrs] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const update = (patch: Partial<DonationInput>) => {
    const next = { ...f, ...patch };
    setF(next);
    if (submitted) setErrs(validateDonation(state, me!.id, next));
  };
  const err = (k: string) => (errs[k] ? t(errs[k]) : undefined);
  const kg = f.quantity > 0 ? Math.round(f.quantity * f.unitWeightKg * 10) / 10 : 0;

  const pointOptions = useMemo(() => state.points.map((p) => {
    const chk = f.storage && kg > 0 ? checkPointFor(state, p, f.storage as Storage, kg) : { ok: true as const };
    return { p, chk, km: distanceKm(donor.location, p.location), free: pointFreeKg(state, p) };
  }), [state, f.storage, kg, donor.location]);

  const setUnit = (u: Unit) => update({ unit: u, unitWeightKg: DEFAULT_UNIT_WEIGHT[u] });
  const suggestPoint = () => {
    if (!f.storage || kg <= 0) return;
    const p = nearestCompatiblePoint(state, donor.location, f.storage as Storage, kg);
    if (p) update({ collectionPointId: p.id });
  };

  const fillExample = () => {
    const now = new Date();
    const from = new Date(now.getTime() + 30 * 60e3), to = new Date(now.getTime() + 4 * 3600e3);
    const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const sameDay = to.getDate() === now.getDate();
    const p = nearestCompatiblePoint(state, donor.location, 'ambient', 8);
    const ex: DonationInput = {
      productName: 'Хлеб нарезной, запечатанная упаковка', category: 'bakery', description: 'Нераспроданный хлеб в заводской упаковке, срок годности указан на этикетке.',
      quantity: 20, unit: 'packages', unitWeightKg: 0.4, image: undefined, expirationDate: addDays(todayStr(), 4),
      windowDate: todayStr(), fromTime: sameDay ? hhmm(from) : '09:00', toTime: sameDay ? hhmm(to) : '18:00',
      pickupAddress: donor.address, storage: 'ambient', storageNote: t('donor.example.storage'), collectionPointId: p?.id ?? '',
      safety: { sealed: true, dates: true, notExpired: true, storage: true, responsibility: true },
    };
    setF(ex); setErrs({}); setSubmitted(false);
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast(t('val.imageType'), 'error'); return; }
    try { update({ image: await fileToDataUrl(file) }); } catch { toast(t('val.imageRead'), 'error'); }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const v = validateDonation(state, me!.id, f);
    setErrs(v);
    if (Object.keys(v).length) {
      toast(v._form ? t(v._form) : t('val.fixErrors'), 'error');
      setTimeout(() => document.querySelector('[aria-invalid="true"], [data-err="1"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30);
      return;
    }
    setBusy(true);
    const res = act((s) => publishDonation(s, me!.id, f));
    setBusy(false);
    if (!res.ok) { toast(t(res.error), 'error'); return; }
    toast(t('donor.published', { n: res.data.notified }));
    go('/donor/donations');
  };

  const safetyItems: { k: keyof DonationInput['safety']; label: string }[] = [
    { k: 'sealed', label: t('safety.sealed') }, { k: 'dates', label: t('safety.dates') }, { k: 'notExpired', label: t('safety.notExpired') },
    { k: 'storage', label: t('safety.storage') }, { k: 'responsibility', label: t('safety.responsibility') },
  ];
  const today = todayStr();

  return (
    <div>
      <PageHeader title={t('donor.nav.create')} subtitle={t('donor.create.sub')} actions={<Button variant="secondary" icon="sparkle" onClick={fillExample} data-testid="fill-example">{t('donor.fillExample')}</Button>} />
      {me!.verified !== 'verified' && <div className="mb-5"><Notice tone="warn" icon="lock">{t('err.notVerified')}</Notice></div>}
      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card className="space-y-4 p-6">
            <h2 className="text-sm font-semibold">{t('donor.sec.product')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('field.product')} required error={err('productName')} className="sm:col-span-2">{(id) => <Input id={id} value={f.productName} error={!!errs.productName} onChange={(e) => update({ productName: e.target.value })} data-testid="f-product" />}</Field>
              <Field label={t('field.category')} required error={err('category')}>{(id) => (
                <Select id={id} value={f.category} error={!!errs.category} onChange={(e) => update({ category: e.target.value as any })} data-testid="f-category">
                  <option value="">{t('common.choose')}</option>{categories.map((c) => <option key={c} value={c}>{t('cat.' + c)}</option>)}
                </Select>)}</Field>
              <Field label={t('field.expiry')} required error={err('expirationDate')} hint={t('field.expiryHint')}>{(id) => <Input id={id} type="date" min={today} value={f.expirationDate} error={!!errs.expirationDate} onChange={(e) => update({ expirationDate: e.target.value })} data-testid="f-expiry" />}</Field>
              <Field label={t('field.quantity')} required error={err('quantity')}>{(id) => <Input id={id} type="number" min={0} step="any" value={f.quantity || ''} error={!!errs.quantity} onChange={(e) => update({ quantity: Number(e.target.value) })} data-testid="f-qty" />}</Field>
              <Field label={t('field.unit')} required>{(id) => (
                <Select id={id} value={f.unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                  {(['packages', 'kg', 'pieces'] as Unit[]).map((u) => <option key={u} value={u}>{t('unit.' + u)}</option>)}
                </Select>)}</Field>
              {f.unit !== 'kg' && <Field label={t('field.unitWeight')} error={err('unitWeightKg')} hint={kg > 0 ? t('field.totalKg', { kg }) : t('field.unitWeightHint')}>{(id) => <Input id={id} type="number" min={0} step="0.05" value={f.unitWeightKg || ''} error={!!errs.unitWeightKg} onChange={(e) => update({ unitWeightKg: Number(e.target.value) })} />}</Field>}
              <Field label={t('field.description')} className="sm:col-span-2">{(id) => <Textarea id={id} rows={2} value={f.description} onChange={(e) => update({ description: e.target.value })} />}</Field>
              <div className="sm:col-span-2">
                <div className="mb-1.5 text-[13px] font-medium">{t('field.image')}</div>
                <div className="flex items-center gap-3">
                  {f.image ? <img src={f.image} alt="" className="h-16 w-16 rounded-lg object-cover" /> : <span className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-line text-mute"><Icon name="image" /></span>}
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} data-testid="f-image" />
                  <Button variant="secondary" size="sm" icon="image" onClick={() => fileRef.current?.click()}>{f.image ? t('common.replace') : t('common.upload')}</Button>
                  {f.image && <Button variant="ghost" size="sm" onClick={() => update({ image: undefined })}>{t('common.remove')}</Button>}
                </div>
                <p className="mt-1 text-xs text-mute">{t('field.imageHint')}</p>
              </div>
            </div>
          </Card>

          <Card className="space-y-4 p-6">
            <h2 className="text-sm font-semibold">{t('donor.sec.logistics')}</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('field.pickupDate')} required error={err('windowDate')}>{(id) => <Input id={id} type="date" min={today} value={f.windowDate} error={!!errs.windowDate} onChange={(e) => update({ windowDate: e.target.value })} />}</Field>
              <Field label={t('field.from')} required>{(id) => <Input id={id} type="time" value={f.fromTime} onChange={(e) => update({ fromTime: e.target.value })} data-testid="f-from" />}</Field>
              <Field label={t('field.to')} required error={err('toTime')}>{(id) => <Input id={id} type="time" value={f.toTime} error={!!errs.toTime} onChange={(e) => update({ toTime: e.target.value })} data-testid="f-to" />}</Field>
              <Field label={t('field.pickupAddress')} required error={err('pickupAddress')} className="sm:col-span-3">{(id) => <Input id={id} value={f.pickupAddress} error={!!errs.pickupAddress} onChange={(e) => update({ pickupAddress: e.target.value })} />}</Field>
              <Field label={t('field.storage')} required error={err('storage')}>{(id) => (
                <Select id={id} value={f.storage} error={!!errs.storage} onChange={(e) => update({ storage: e.target.value as any })} data-testid="f-storage">
                  <option value="">{t('common.choose')}</option>{(['ambient', 'cold', 'frozen'] as Storage[]).map((s) => <option key={s} value={s}>{t('storage.' + s)}</option>)}
                </Select>)}</Field>
              <Field label={t('field.storageNote')} className="sm:col-span-2">{(id) => <Input id={id} value={f.storageNote} onChange={(e) => update({ storageNote: e.target.value })} placeholder={t('field.storageNotePh')} />}</Field>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between"><span className="text-[13px] font-medium">{t('field.point')} <span className="text-red-600">*</span></span><button type="button" onClick={suggestPoint} disabled={!f.storage || kg <= 0} className="text-xs font-medium text-moss hover:underline disabled:opacity-40" data-testid="suggest-point">{t('donor.suggestPoint')}</button></div>
              <div className="grid gap-2 sm:grid-cols-2" data-err={errs.collectionPointId ? '1' : undefined}>
                {pointOptions.map(({ p, chk, km, free }) => {
                  const on = f.collectionPointId === p.id;
                  return (
                    <button type="button" key={p.id} disabled={!chk.ok} onClick={() => update({ collectionPointId: p.id })} data-testid={`point-${p.id}`}
                      className={`rounded-lg border p-3 text-left text-[13px] transition-colors ${on ? 'border-forest bg-sage/70' : 'border-line bg-white hover:bg-sage/40'} disabled:cursor-not-allowed disabled:opacity-55`}>
                      <div className="flex items-center justify-between font-medium"><span>{p.name}</span><span className="text-xs text-mute">{km} {t('common.km')}</span></div>
                      <div className="mt-0.5 text-mute">{t('point.free')}: {fmtNum(lang, free)} {t('common.kg')} · {p.storageConditions.map((s) => t('storage.short.' + s)).join(', ')}</div>
                      {!chk.ok && <div className="mt-1 text-xs font-medium text-red-600">{t(chk.error)}</div>}
                    </button>
                  );
                })}
              </div>
              {err('collectionPointId') && <p role="alert" className="mt-1 text-xs text-red-600">{err('collectionPointId')}</p>}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="space-y-3 border-moss/30 bg-sage/30 p-6" data-err={errs.safety ? '1' : undefined}>
            <div className="flex items-center gap-2"><Icon name="shield" className="text-forest" /><h2 className="text-sm font-semibold">{t('safety.title')}</h2></div>
            <p className="text-[13px] text-mute">{t('safety.intro')}</p>
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-ink/80">{[1, 2, 3, 4].map((n) => <li key={n}>{t('safety.rule' + n)}</li>)}</ul>
            <div className="space-y-2 pt-1">
              {safetyItems.map((it) => <Check key={it.k} checked={f.safety[it.k]} error={!!errs.safety && !f.safety[it.k]} onChange={(v) => update({ safety: { ...f.safety, [it.k]: v } })}>{it.label}</Check>)}
            </div>
            {err('safety') && <p role="alert" className="text-xs text-red-600">{err('safety')}</p>}
            <p className="flex gap-2 rounded-md bg-white/70 p-2.5 text-xs text-mute"><Icon name="info" size={15} className="mt-0.5" />{t('safety.disclaimer')}</p>
          </Card>
          <Button type="submit" size="lg" className="w-full" disabled={busy} data-testid="publish">{t('donor.publish')}</Button>
          <p className="text-center text-xs text-mute">{t('donor.publishHint')}</p>
        </div>
      </form>
    </div>
  );
}

function PointsPage() {
  const { t, lang } = useT();
  const { state, me } = useStore();
  const nav = useNavigate();
  const donor = state.donors.find((d) => d.userId === me?.id);
  const [sel, setSel] = useState<string | null>(null);
  const markers: Marker[] = [
    ...state.points.map((p) => ({ id: p.id, kind: 'point' as const, at: p.location, label: p.name.replace(/^Тестовая точка /, '') })),
    ...(donor ? [{ id: 'me', kind: 'me' as const, at: donor.location, label: t('map.myBusiness') }] : []),
  ];
  const rows = state.points.map((p) => ({ p, km: donor ? distanceKm(donor.location, p.location) : null })).sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
  return (
    <div>
      <PageHeader title={t('donor.nav.points')} subtitle={t('donor.points.sub')} />
      <MapView markers={markers} selectedId={sel} onSelect={(id) => id !== 'me' && setSel(id)} height={380} legend={['point', 'me']} />
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {rows.map(({ p, km }) => {
          const free = pointFreeKg(state, p);
          return (
            <Card key={p.id} className={`p-5 ${sel === p.id ? 'ring-2 ring-forest' : ''}`} data-testid="donor-point-card">
              <button type="button" className="w-full text-left" onClick={() => setSel(p.id)}>
                <div className="flex items-start justify-between gap-3">
                  <div><div className="font-semibold">{p.name}</div><div className="text-[13px] text-mute">{p.address}</div></div>
                  <Badge tone={p.open ? 'green' : 'red'} dot>{p.open ? t('points.open') : t('points.closed')}</Badge>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                  <div><div className="text-xs text-mute">{t('points.free')}</div><b>{fmtNum(lang, free)}</b> / {p.capacityKg} {t('common.kg')}</div>
                  {km !== null && <div><div className="text-xs text-mute">{t('donor.points.distance')}</div><b>{km}</b> {t('common.km')}</div>}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">{p.storageConditions.map((x) => <Badge key={x} tone="sage">{t('storage.' + x)}</Badge>)}</div>
              </button>
              <Button className="mt-4" size="sm" variant="secondary" icon="plus" disabled={!p.open} onClick={() => nav('/donor/create')}>{t('donor.points.use')}</Button>
            </Card>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-mute">{t('points.fictional')}</p>
    </div>
  );
}
