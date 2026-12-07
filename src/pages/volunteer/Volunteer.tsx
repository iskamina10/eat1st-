import { useMemo, useState } from 'react';
import { DashboardLayout, type NavItem } from '../../components/DashboardLayout';
import { Icon } from '../../components/Icon';
import { MapView, type Marker } from '../../components/MapView';
import { NotificationsPage, useMyNotifications } from '../../components/Notifications';
import { TaskBadge, TASK_STEPS } from '../../components/status';
import { Columns } from '../../components/charts';
import { Badge, Button, Card, EmptyState, Notice, PageHeader, Stat, Stepper, Tabs, useConfirm, useToast } from '../../components/ui';
import { useStore } from '../../domain/store';
import { useT } from '../../i18n';
import { useNavigate, usePath } from '../../lib/router';
import { acceptTask, confirmDelivery, confirmPickup, declineTask } from '../../domain/actions';
import { donationKg } from '../../domain/logic';
import { distanceKm } from '../../domain/geo';
import { useProximity, type Radius } from '../../lib/useProximity';
import { fmtDate, fmtNum, fmtWindow, fmtDateTime } from '../../lib/format';
import type { Donation, Task } from '../../domain/types';

export function VolunteerApp() {
  const { t } = useT();
  const path = usePath();
  const { unread } = useMyNotifications();
  const { available } = useTasks();
  const prox = useProximity(); // keeps watching the position on every volunteer page while enabled
  const nav: NavItem[] = [
    { to: '/volunteer', label: t('nav.overview'), icon: 'home', exact: true },
    { to: '/volunteer/tasks', label: t('vol.nav.tasks'), icon: 'list', badge: available.length || undefined },
    { to: '/volunteer/map', label: t('vol.nav.map'), icon: 'pin' },
    { to: '/volunteer/nearby', label: t('vol.nav.nearby'), icon: 'route' },
    { to: '/volunteer/notifications', label: t('notif.title'), icon: 'bell', badge: unread || undefined },
  ];
  return (
    <DashboardLayout nav={nav}>
      {path === '/volunteer/tasks' ? <Tasks /> : path === '/volunteer/map' ? <MapPage /> : path === '/volunteer/nearby' ? <Nearby prox={prox} /> : path === '/volunteer/notifications' ? <NotificationsPage /> : <Overview />}
    </DashboardLayout>
  );
}

function useTasks() {
  const { state, me } = useStore();
  const id = me!.id;
  const withDon = state.tasks.map((t) => ({ task: t, donation: state.donations.find((d) => d.id === t.donationId)! })).filter((x) => x.donation);
  const notified = withDon.filter((x) => x.task.notifiedVolunteerIds.includes(id) && !x.task.declinedBy.includes(id));
  return {
    available: notified.filter((x) => x.task.status === 'available' && !x.task.volunteerId),
    taken: notified.filter((x) => x.task.volunteerId && x.task.volunteerId !== id),
    active: withDon.filter((x) => x.task.volunteerId === id && (x.task.status === 'accepted' || x.task.status === 'picked_up')),
    done: withDon.filter((x) => x.task.volunteerId === id && (x.task.status === 'delivered' || x.task.status === 'completed')).sort((a, b) => (b.task.deliveredAt ?? '').localeCompare(a.task.deliveredAt ?? '')),
  };
}

function Overview() {
  const { t, lang } = useT();
  const go = useNavigate();
  const { state, me } = useStore();
  const prof = state.volunteers.find((v) => v.userId === me!.id)!;
  const { available, active, done } = useTasks();
  const weeks = useMemo(() => {
    const out = Array.from({ length: 6 }, (_, i) => ({ label: fmtDate(lang, new Date(Date.now() - (5 - i) * 7 * 864e5).toISOString()), value: 0 }));
    for (const x of done) {
      const w = Math.floor((Date.now() - new Date(x.task.deliveredAt ?? x.task.createdAt).getTime()) / (7 * 864e5));
      if (w >= 0 && w < 6) out[5 - w].value += donationKg(x.donation);
    }
    return out.map((o) => ({ ...o, value: Math.round(o.value) }));
  }, [done, lang]);
  return (
    <div>
      <PageHeader title={t('vol.title')} subtitle={t('vol.sub')} actions={<Button variant="secondary" icon="pin" onClick={() => go('/volunteer/map')}>{t('vol.nav.map')}</Button>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon="sparkle" label={t('vol.stat.available')} value={available.length} tone="blue" />
        <Stat icon="truck" label={t('vol.stat.active')} value={active.length} tone="amber" />
        <Stat icon="checkCircle" label={t('vol.stat.completed')} value={prof.completedTasks} />
        <Stat icon="scale" label={t('vol.stat.kg')} value={fmtNum(lang, prof.kgDelivered)} hint={t('common.kg')} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-3 text-sm font-semibold">{t('vol.activeDelivery')}</h2>
          {active.length ? <div className="space-y-4">{active.map((x) => <TaskCard key={x.task.id} task={x.task} donation={x.donation} />)}</div>
            : <EmptyState icon="truck" title={t('vol.noActive')} text={t('vol.noActiveText')} action={<Button onClick={() => go('/volunteer/tasks')}>{t('vol.findTasks')}</Button>} />}
        </div>
        <div className="space-y-6">
          <Card className="p-5"><h2 className="mb-3 text-sm font-semibold">{t('vol.activity')}</h2><Columns data={weeks} unit={t('common.kg')} /></Card>
          <Card className="p-5 text-[13px]">
            <h2 className="mb-2 text-sm font-semibold">{t('vol.availability')}</h2>
            <div className="flex flex-wrap gap-1.5">{prof.availability.days.map((d) => <Badge key={d} tone="sage">{t('day.' + d)}</Badge>)}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">{prof.availability.slots.map((s) => <Badge key={s} tone="neutral">{t('slot.' + s)}</Badge>)}</div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Tasks() {
  const { t } = useT();
  const { state, me } = useStore();
  const { available, taken, active, done } = useTasks();
  const [tab, setTab] = useState<'available' | 'active' | 'done'>(active.length && !available.length ? 'active' : 'available');
  const unverified = me!.verified !== 'verified';
  return (
    <div>
      <PageHeader title={t('vol.nav.tasks')} subtitle={t('vol.tasks.sub')} />
      {unverified && <div className="mb-4"><Notice tone="warn" icon="lock">{t('vol.unverifiedTasks')}</Notice></div>}
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'available', label: t('vol.tab.available'), count: available.length + taken.length },
        { id: 'active', label: t('vol.tab.active'), count: active.length },
        { id: 'done', label: t('vol.tab.done'), count: done.length },
      ]} />
      {tab === 'available' && (available.length + taken.length === 0
        ? <EmptyState icon="sparkle" title={t('vol.empty.available')} text={t('vol.empty.availableText')} />
        : <div className="grid gap-4 lg:grid-cols-2">{[...available, ...taken].map((x) => <TaskCard key={x.task.id} task={x.task} donation={x.donation} />)}</div>)}
      {tab === 'active' && (active.length === 0 ? <EmptyState icon="truck" title={t('vol.noActive')} text={t('vol.noActiveText')} /> : <div className="grid gap-4 lg:grid-cols-2">{active.map((x) => <TaskCard key={x.task.id} task={x.task} donation={x.donation} />)}</div>)}
      {tab === 'done' && (done.length === 0 ? <EmptyState icon="checkCircle" title={t('vol.empty.done')} /> : <div className="grid gap-4 lg:grid-cols-2">{done.map((x) => <TaskCard key={x.task.id} task={x.task} donation={x.donation} />)}</div>)}
    </div>
  );
}

export function TaskCard({ task, donation: d }: { task: Task; donation: Donation }) {
  const { t, lang } = useT();
  const { state, me, act } = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const vol = state.volunteers.find((v) => v.userId === me!.id)!;
  const donor = state.donors.find((x) => x.userId === d.donorId);
  const point = state.points.find((p) => p.id === task.collectionPointId)!;
  const mine = task.volunteerId === me!.id;
  const takenByOther = !!task.volunteerId && !mine;
  const toPickup = distanceKm(vol.location, d.location);
  const toPoint = distanceKm(d.location, point.location);
  const stepIdx = TASK_STEPS.indexOf(task.status);
  const run = (fn: () => ReturnType<typeof acceptTask>, okKey: string) => { const r = fn(); if (r.ok) toast(t(okKey)); else toast(t(r.error), 'error'); };

  const onAccept = async () => {
    if (!(await confirm({ title: t('vol.accept.title'), message: t('vol.accept.msg', { product: d.productName, business: donor?.businessName ?? '', km: toPickup }), confirmLabel: t('vol.accept') }))) return;
    run(() => act((s) => acceptTask(s, task.id, me!.id)), 'vol.accepted');
  };
  const onDecline = async () => {
    if (!(await confirm({ title: t('vol.decline.title'), message: t('vol.decline.msg'), confirmLabel: t('vol.decline'), tone: 'danger' }))) return;
    run(() => act((s) => declineTask(s, task.id, me!.id)), 'vol.declined');
  };
  const onPickup = async () => {
    if (!(await confirm({ title: t('vol.pickup.title'), message: t('vol.pickup.msg', { product: d.productName, qty: d.quantity, unit: t('unit.' + d.unit) }), confirmLabel: t('vol.confirmPickup') }))) return;
    run(() => act((s) => confirmPickup(s, task.id, me!.id)), 'vol.pickedUp');
  };
  const onDeliver = async () => {
    if (!(await confirm({ title: t('vol.deliver.title'), message: t('vol.deliver.msg', { point: point.name }), confirmLabel: t('vol.confirmDelivery') }))) return;
    run(() => act((s) => confirmDelivery(s, task.id, me!.id)), 'vol.delivered');
  };

  return (
    <Card className={`p-5 ${takenByOther ? 'opacity-75' : ''}`} data-testid="task-card" data-task-id={task.id}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-medium uppercase tracking-wide text-mute">{donor?.businessName}</div>
          <div className="mt-0.5 font-semibold leading-snug">{d.productName}</div>
        </div>
        {takenByOther ? <Badge tone="neutral" dot>{t('vol.taken')}</Badge> : <TaskBadge s={task.status} />}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
        <Row k={t('field.category')} v={t('cat.' + d.category)} />
        <Row k={t('field.quantity')} v={`${d.quantity} ${t('unit.' + d.unit)} (≈${donationKg(d)} ${t('common.kg')})`} />
        <Row k={t('vol.pickupLocation')} v={d.pickupAddress} wide />
        <Row k={t('field.point')} v={`${point.name} · ${point.district}`} wide />
        <Row k={t('vol.distance')} v={`${toPickup} ${t('common.km')} ${t('vol.toPickup')} · ${toPoint} ${t('common.km')} ${t('vol.toPoint')}`} wide />
        <Row k={t('vol.deadline')} v={fmtWindow(lang, d.pickupFrom, d.pickupTo)} wide />
        <div className="col-span-2 rounded-lg bg-sage/60 p-2.5">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-forest"><Icon name="shield" size={14} />{t('vol.safety')}</div>
          <div className="text-xs leading-relaxed text-forest/90">
            {t('safety.short')} · {t('field.expiry')}: {fmtDate(lang, d.expirationDate)} · {t('storage.' + d.storage)}{d.storageNote ? ` (${d.storageNote})` : ''}
          </div>
        </div>
      </dl>
      {(mine || task.status !== 'available') && !takenByOther && (
        <div className="mt-4 overflow-x-auto"><div className="min-w-[440px]"><Stepper steps={TASK_STEPS.map((s) => t('status.task.' + s))} current={task.status === 'completed' ? TASK_STEPS.length : stepIdx} /></div></div>
      )}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        {task.status === 'available' && !task.volunteerId && <>
          <Button onClick={onAccept} icon="check" data-testid="accept" disabled={me!.verified !== 'verified'}>{t('vol.accept')}</Button>
          <Button variant="secondary" onClick={onDecline} data-testid="decline">{t('vol.decline')}</Button>
        </>}
        {takenByOther && <Button disabled data-testid="accept-disabled" icon="lock">{t('vol.alreadyAssigned')}</Button>}
        {mine && task.status === 'accepted' && <Button onClick={onPickup} icon="package" data-testid="confirm-pickup">{t('vol.confirmPickup')}</Button>}
        {mine && task.status === 'picked_up' && <Button onClick={onDeliver} icon="warehouse" data-testid="confirm-delivery">{t('vol.confirmDelivery')}</Button>}
        {mine && (task.status === 'delivered' || task.status === 'completed') && <span className="flex items-center gap-1.5 text-[13px] text-mute"><Icon name="checkCircle" className="text-forest" size={16} />{t('vol.deliveredAt', { when: fmtDateTime(lang, task.deliveredAt!) })}</span>}
      </div>
    </Card>
  );
}
const Row = ({ k, v, wide }: { k: string; v: string; wide?: boolean }) => <div className={wide ? 'col-span-2' : ''}><dt className="text-xs text-mute">{k}</dt><dd className="font-medium">{v}</dd></div>;

function MapPage() {
  const { t } = useT();
  const { state, me } = useStore();
  const vol = state.volunteers.find((v) => v.userId === me!.id)!;
  const { available, active } = useTasks();
  const shown = [...active, ...available];
  const [sel, setSel] = useState<string | null>(shown[0]?.task.id ?? null);
  const selected = shown.find((x) => x.task.id === sel);
  const markers: Marker[] = [
    { id: 'me', kind: 'me', at: vol.location, label: t('map.me') },
    ...state.points.map((p) => ({ id: 'cp-' + p.id, kind: 'point' as const, at: p.location, label: p.name.replace(/^Пункт /, ''), dim: !!selected && selected.task.collectionPointId !== p.id })),
    ...shown.map((x) => ({ id: x.task.id, kind: 'donation' as const, at: x.donation.location, label: state.donors.find((d) => d.userId === x.donation.donorId)?.businessName.slice(0, 16), active: x.task.id === sel })),
  ];
  const pt = selected && state.points.find((p) => p.id === selected.task.collectionPointId);
  return (
    <div>
      <PageHeader title={t('vol.nav.map')} subtitle={t('vol.map.sub')} />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <MapView markers={markers} selectedId={sel} onSelect={(id) => { if (!id.startsWith('cp-') && id !== 'me') setSel(id); }} route={selected && pt ? [vol.location, selected.donation.location, pt.location] : undefined} />
        <div className="space-y-3">
          <h2 className="text-sm font-semibold">{t('vol.map.tasks')}</h2>
          {shown.length === 0 && <EmptyState icon="pin" title={t('vol.empty.available')} />}
          {shown.map((x) => {
            const p = state.points.find((q) => q.id === x.task.collectionPointId)!;
            return (
              <button key={x.task.id} onClick={() => setSel(x.task.id)} className={`w-full rounded-xl border p-3 text-left transition-colors ${sel === x.task.id ? 'border-forest bg-sage/60' : 'border-line bg-white hover:bg-sage/30'}`}>
                <div className="flex justify-between gap-2 text-sm font-medium"><span className="truncate">{x.donation.productName}</span><TaskBadge s={x.task.status} /></div>
                <div className="mt-1 text-xs text-mute">{distanceKm(vol.location, x.donation.location)} {t('common.km')} {t('vol.toPickup')} → {p.name} ({distanceKm(x.donation.location, p.location)} {t('common.km')})</div>
              </button>
            );
          })}
          <h2 className="pt-2 text-sm font-semibold">{t('admin.nav.points')}</h2>
          {state.points.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2 text-[13px]">
              <span>{p.name}</span><span className="text-mute">{distanceKm(vol.location, p.location)} {t('common.km')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Nearby({ prox }: { prox: ReturnType<typeof useProximity> }) {
  const { t, lang } = useT();
  const { state, me } = useStore();
  const toast = useToast();
  const on = prox.cfg.enabled;
  const radii: Radius[] = [0.5, 1, 2];
  const markers: Marker[] = [
    ...state.points.map((p) => ({ id: 'cp-' + p.id, kind: 'point' as const, at: p.location, label: p.name.replace(/^Тестовая точка /, '') })),
    ...prox.orgs.map((o) => ({ id: o.id, kind: 'receiver' as const, at: o.location, label: o.name.slice(0, 18) })),
    ...(prox.pos ? [{ id: 'me', kind: 'me' as const, ll: prox.pos, label: t('map.me') }] : []),
  ];
  const status = !on ? t('prox.status.off') : prox.geo === 'denied' ? t('prox.status.geoDenied') : prox.geo === 'unavailable' ? t('prox.status.geoUnavailable') : prox.pos ? t('prox.status.watching') : t('prox.status.waiting');
  return (
    <div>
      <PageHeader title={t('vol.nav.nearby')} subtitle={t('prox.sub')} />
      <Card className="mb-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><div className="text-sm font-semibold">{t('prox.title')}</div><div className="text-[13px] text-mute" data-testid="prox-status">{status}</div></div>
          {on ? <Button variant="secondary" onClick={prox.disable} data-testid="prox-off">{t('prox.disable')}</Button> : <Button icon="bell" onClick={() => void prox.enable()} data-testid="prox-on">{t('prox.enable')}</Button>}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-mute">{t('prox.radius')}:</span>
          {radii.map((r) => (
            <button key={r} type="button" aria-pressed={prox.cfg.radius === r} onClick={() => prox.setRadius(r)}
              className={`h-8 rounded-full border px-3 text-[13px] ${prox.cfg.radius === r ? 'border-forest bg-forest text-white' : 'border-line bg-white hover:bg-sage'}`}>{r < 1 ? '500 ' + t('common.m') : r + ' ' + t('common.km')}</button>
          ))}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={async () => { await prox.sendTest(); toast(t('prox.testSent')); }} data-testid="prox-test">{t('prox.test')}</Button>
        </div>
        {on && prox.perm === 'denied' && <div className="mt-4"><Notice tone="warn">{t('prox.permDenied')}</Notice></div>}
        {prox.perm === 'unsupported' && <div className="mt-4"><Notice tone="warn">{t('prox.unsupported')}</Notice></div>}
        <div className="mt-4"><Notice icon="info">{t('prox.limits')}</Notice></div>
      </Card>
      <MapView markers={markers} height={360} legend={['me', 'receiver', 'point']} />
      <h2 className="mb-2 mt-6 text-sm font-semibold">{t('prox.orgs')}</h2>
      {me?.verified !== 'verified' ? <Notice tone="warn" icon="shield">{t('prox.needVerified')}</Notice>
        : prox.orgs.length === 0 ? <EmptyState icon="home" title={t('prox.noOrgs')} />
        : (
          <Card className="divide-y divide-line">
            {(prox.pos ? prox.nearby : prox.orgs.map((org) => ({ org, km: null as number | null }))).map(({ org, km }) => (
              <div key={org.id} className="flex items-center justify-between gap-3 px-4 py-3" data-testid="prox-org">
                <div className="min-w-0"><div className="truncate text-sm font-medium">{org.name}</div><div className="truncate text-xs text-mute">{org.address}</div></div>
                {km !== null && <Badge tone={km <= prox.cfg.radius ? 'green' : 'neutral'} dot>{km < 1 ? Math.round(km * 1000) + ' ' + t('common.m') : (Math.round(km * 10) / 10) + ' ' + t('common.km')}</Badge>}
              </div>
            ))}
          </Card>
        )}
      <span hidden>{lang}</span>
    </div>
  );
}
