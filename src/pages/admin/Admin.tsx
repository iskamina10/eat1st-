import { useMemo, useState } from 'react';
import { DashboardLayout, type NavItem } from '../../components/DashboardLayout';
import { Icon } from '../../components/Icon';
import { NotificationsPage, useMyNotifications } from '../../components/Notifications';
import { DonationBadge, DONATION_STEPS, VerifBadge } from '../../components/status';
import { AreaChart, Columns, HBars } from '../../components/charts';
import { MapView } from '../../components/MapView';
import { Badge, Button, Card, EmptyState, Modal, Notice, PageHeader, Stat, Stepper, Tabs, Td, Th, useConfirm, useToast } from '../../components/ui';
import { useStore } from '../../domain/store';
import { useT } from '../../i18n';
import { usePath } from '../../lib/router';
import { AdminUsersProvider, useAdminUsers } from '../../auth/useAdminUsers';
import { categories, donationKg, pointFreeKg, reservedKg, rescuedKg, userName } from '../../domain/logic';
import { fmtDate, fmtDateTime, fmtNum, fmtWindow } from '../../lib/format';
import type { Donation, Role, Verification } from '../../domain/types';

export function AdminApp() {
  return <AdminUsersProvider><AdminShell /></AdminUsersProvider>;
}

function AdminShell() {
  const { t } = useT();
  const path = usePath();
  const { users } = useAdminUsers();
  const { unread } = useMyNotifications();
  const pending = users.filter((u) => u.verified === 'pending' && u.role && u.role !== 'admin').length;
  const nav: NavItem[] = [
    { to: '/admin', label: t('nav.overview'), icon: 'home', exact: true },
    { to: '/admin/users', label: t('admin.nav.users'), icon: 'users', badge: pending || undefined },
    { to: '/admin/donations', label: t('admin.nav.donations'), icon: 'package' },
    { to: '/admin/points', label: t('admin.nav.points'), icon: 'warehouse' },
    { to: '/admin/analytics', label: t('admin.nav.analytics'), icon: 'chart' },
    { to: '/admin/notifications', label: t('notif.title'), icon: 'bell', badge: unread || undefined },
  ];
  return (
    <DashboardLayout nav={nav}>
      {path === '/admin/users' ? <Users /> : path === '/admin/donations' ? <Donations /> : path === '/admin/points' ? <Points /> : path === '/admin/analytics' ? <Analytics /> : path === '/admin/notifications' ? <NotificationsPage /> : <Overview />}
    </DashboardLayout>
  );
}

function Overview() {
  const { t, lang } = useT();
  const { state } = useStore();
  const { users, loading, error } = useAdminUsers();
  const count = (r: Role) => users.filter((u) => u.role === r).length;
  const pending = users.filter((u) => u.verified === 'pending' && u.role && u.role !== 'admin');
  return (
    <div>
      <PageHeader title={t('admin.title')} subtitle={t('admin.sub')} />
      {error && <div className="mb-4"><Notice tone="error">{t('admin.loadError')}</Notice></div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon="users" label={t('admin.stat.users')} value={users.filter((u) => u.role && u.role !== 'admin').length} />
        <Stat icon="building" label={t('admin.stat.donors')} value={count('donor')} />
        <Stat icon="heart" label={t('admin.stat.volunteers')} value={count('volunteer')} />
        <Stat icon="home" label={t('admin.stat.receivers')} value={count('receiver')} />
        <Stat icon="package" label={t('admin.stat.donations')} value={state.donations.length} tone="blue" />
        <Stat icon="leaf" label={t('admin.stat.kg')} value={fmtNum(lang, rescuedKg(state))} hint={t('common.kg')} />
        <Stat icon="shield" label={t('admin.stat.pending')} value={pending.length} tone="amber" />
        <Stat icon="checkCircle" label={t('admin.stat.transfers')} value={state.transfers.filter((x) => x.status === 'received' || x.status === 'confirmed').length} />
      </div>
      <div className="mt-6">
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-3 text-sm font-semibold">{t('admin.pendingTitle')}</div>
          {loading ? <div className="p-5 text-sm text-mute">…</div> : pending.length === 0 ? <div className="p-5"><EmptyState icon="shield" title={t('admin.noPending')} /></div> : <ul className="divide-y divide-line">{pending.map((u) => <PendingRow key={u.id} id={u.id} />)}</ul>}
        </Card>
      </div>
    </div>
  );
}

function PendingRow({ id }: { id: string }) {
  const { t } = useT();
  const { users } = useAdminUsers();
  const u = users.find((x) => x.id === id)!;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
      <div><div className="text-sm font-medium">{u.name}</div><div className="text-xs text-mute">{u.role ? t('role.' + u.role) : '—'} · {u.email}</div></div>
      <VerifyButtons id={id} />
    </li>
  );
}

function VerifyButtons({ id }: { id: string }) {
  const { t } = useT();
  const { setVerification } = useAdminUsers();
  const confirm = useConfirm();
  const toast = useToast();
  const set = async (status: Verification) => {
    if (!(await confirm({ title: t(status === 'verified' ? 'admin.approve' : 'admin.reject'), message: t(status === 'verified' ? 'admin.approveMsg' : 'admin.rejectMsg'), confirmLabel: t(status === 'verified' ? 'admin.approve' : 'admin.reject'), tone: status === 'verified' ? 'primary' : 'danger' }))) return;
    const ok = await setVerification(id, status);
    if (ok) toast(t('admin.verifUpdated')); else toast(t('auth.error'), 'error');
  };
  return <div className="flex gap-2"><Button size="sm" icon="check" onClick={() => set('verified')} data-testid={`approve-${id}`}>{t('admin.approve')}</Button><Button size="sm" variant="danger" onClick={() => set('rejected')} data-testid={`reject-${id}`}>{t('admin.reject')}</Button></div>;
}

function Users() {
  const { t, lang } = useT();
  const { users: all, loading, error } = useAdminUsers();
  const [tab, setTab] = useState<'all' | Verification>('all');
  const people = all.filter((u) => u.role && u.role !== 'admin');
  const users = people.filter((u) => tab === 'all' || u.verified === tab);
  return (
    <div>
      <PageHeader title={t('admin.nav.users')} subtitle={t('admin.users.sub')} />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'all', label: t('common.all'), count: people.length },
        { id: 'pending', label: t('status.verif.pending'), count: people.filter((u) => u.verified === 'pending').length },
        { id: 'verified', label: t('status.verif.verified'), count: people.filter((u) => u.verified === 'verified').length },
        { id: 'rejected', label: t('status.verif.rejected'), count: people.filter((u) => u.verified === 'rejected').length },
      ]} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line bg-canvas/70"><tr><Th>{t('admin.col.name')}</Th><Th>{t('admin.col.role')}</Th><Th>{t('field.email')}</Th><Th>{t('admin.col.created')}</Th><Th>{t('admin.col.status')}</Th><Th className="text-right">{t('admin.col.actions')}</Th></tr></thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id} data-testid="user-row">
                <Td className="font-medium">{u.name}</Td><Td>{u.role ? t('role.' + u.role) : '—'}</Td><Td className="text-mute">{u.email}</Td><Td className="text-mute">{fmtDate(lang, u.createdAt)}</Td><Td><VerifBadge s={u.verified} /></Td>
                <Td className="text-right">{u.verified !== 'verified' ? <div className="flex justify-end"><VerifyButtons id={u.id} /></div> : <span className="text-xs text-mute">—</span>}</Td>
              </tr>
            ))}
          </tbody>
        </table>
        {error && <div className="p-6"><Notice tone="error">{t('admin.loadError')}</Notice></div>}
        {!error && !loading && users.length === 0 && <div className="p-6"><EmptyState icon="users" title={t('admin.noUsers')} /></div>}
      </Card>
    </div>
  );
}

function Donations() {
  const { t, lang } = useT();
  const { state } = useStore();
  const [sel, setSel] = useState<Donation | null>(null);
  const rows = state.donations;
  const detail = sel && state.donations.find((d) => d.id === sel.id);
  const task = detail && state.tasks.find((x) => x.donationId === detail.id);
  const transfers = detail ? state.transfers.filter((x) => x.donationId === detail.id) : [];
  return (
    <div>
      <PageHeader title={t('admin.nav.donations')} subtitle={t('admin.donations.sub')} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-line bg-canvas/70"><tr><Th>{t('field.product')}</Th><Th>{t('rec.donor')}</Th><Th>{t('field.quantity')}</Th><Th>{t('admin.col.volunteer')}</Th><Th>{t('field.point')}</Th><Th>{t('admin.col.status')}</Th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((d) => {
              const tk = state.tasks.find((x) => x.donationId === d.id);
              return (
                <tr key={d.id} className="cursor-pointer hover:bg-sage/40" onClick={() => setSel(d)} data-testid="admin-donation-row">
                  <Td className="font-medium">{d.productName}</Td><Td className="text-mute">{state.donors.find((x) => x.userId === d.donorId)?.businessName}</Td>
                  <Td>{d.quantity} {t('unit.' + d.unit)}</Td><Td>{tk?.volunteerId ? userName(state, tk.volunteerId) : '—'}</Td><Td className="text-mute">{state.points.find((p) => p.id === d.collectionPointId)?.name}</Td><Td><DonationBadge s={d.status} /></Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <Modal open={!!detail} onClose={() => setSel(null)} title={detail?.productName ?? ''} wide>
        {detail && (
          <div className="space-y-4">
            <div className="overflow-x-auto"><div className="min-w-[500px]"><Stepper steps={DONATION_STEPS.map((s) => t('status.donation.' + s))} current={detail.status === 'received' ? DONATION_STEPS.length : DONATION_STEPS.indexOf(detail.status)} /></div></div>
            <dl className="grid grid-cols-2 gap-3 text-[13px]">
              <div><dt className="text-xs text-mute">{t('rec.donor')}</dt><dd className="font-medium">{state.donors.find((x) => x.userId === detail.donorId)?.businessName}</dd></div>
              <div><dt className="text-xs text-mute">{t('admin.col.volunteer')}</dt><dd className="font-medium">{task?.volunteerId ? userName(state, task.volunteerId) : t('donor.noVolunteer')}</dd></div>
              <div><dt className="text-xs text-mute">{t('field.expiry')}</dt><dd className="font-medium">{fmtDate(lang, detail.expirationDate)}</dd></div>
              <div><dt className="text-xs text-mute">{t('donor.pickup')}</dt><dd className="font-medium">{fmtWindow(lang, detail.pickupFrom, detail.pickupTo)}</dd></div>
              <div><dt className="text-xs text-mute">{t('field.storage')}</dt><dd className="font-medium">{t('storage.' + detail.storage)}</dd></div>
              <div><dt className="text-xs text-mute">{t('safety.title')}</dt><dd className="font-medium">{detail.safetyConfirmed ? t('common.yes') : t('common.no')}</dd></div>
              {task && task.status === 'available' && <div className="col-span-2"><dt className="text-xs text-mute">{t('admin.notified')}</dt><dd className="font-medium">{task.notifiedVolunteerIds.map((id) => userName(state, id)).join(', ') || '—'}</dd></div>}
            </dl>
            {transfers.length > 0 && <div><div className="mb-1 text-xs text-mute">{t('admin.transfers')}</div>{transfers.map((x) => <div key={x.id} className="flex justify-between rounded-lg bg-sage/50 px-3 py-2 text-[13px]"><span>{state.receivers.find((r) => r.userId === x.receiverId)?.organizationName}</span><span>{x.quantity} {t('unit.' + x.unit)} · {t('status.transfer.' + x.status)}</span></div>)}</div>}
            <div className="text-xs text-mute">{t('admin.created')}: {fmtDateTime(lang, detail.createdAt)}</div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Points() {
  const { t, lang } = useT();
  const { state } = useStore();
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title={t('admin.nav.points')} subtitle={t('points.sub')} />
      <div className="mb-5"><Notice icon="info">{t('points.fictional')}</Notice></div>
      <div className="mb-6"><MapView selectedId={sel} onSelect={setSel} markers={state.points.map((p) => ({ id: p.id, kind: 'point' as const, at: p.location, label: p.name.replace(/^Тестовая точка /, '') }))} height={300} /></div>
      <div className="grid gap-4 md:grid-cols-2">
        {state.points.map((p) => {
          const res = reservedKg(state, p.id), free = pointFreeKg(state, p);
          const pct = (v: number) => `${Math.min(100, (v / p.capacityKg) * 100)}%`;
          const full = free < p.capacityKg * 0.1;
          return (
            <Card key={p.id} className={`p-5 ${sel === p.id ? 'ring-2 ring-forest' : ''}`} data-testid="point-card">
              <div className="flex items-start justify-between"><div><div className="font-semibold">{p.name}</div><div className="text-[13px] text-mute">{p.address}</div></div>
                <Badge tone={!p.open ? 'red' : full ? 'amber' : 'green'} dot>{!p.open ? t('points.closed') : full ? t('points.nearlyFull') : t('points.open')}</Badge></div>
              <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-sage" title={`${p.currentInventoryKg} / ${p.capacityKg}`}>
                <div className="bg-forest" style={{ width: pct(p.currentInventoryKg) }} /><div className="bg-sage-200" style={{ width: pct(res) }} />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-[13px]">
                <div><div className="text-xs text-mute">{t('points.inventory')}</div><b>{fmtNum(lang, p.currentInventoryKg)}</b> {t('common.kg')}</div>
                <div><div className="text-xs text-mute">{t('points.reserved')}</div><b>{fmtNum(lang, res)}</b> {t('common.kg')}</div>
                <div><div className="text-xs text-mute">{t('points.free')}</div><b>{fmtNum(lang, free)}</b> / {p.capacityKg}</div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">{p.storageConditions.map((s) => <Badge key={s} tone="sage">{t('storage.' + s)}</Badge>)}</div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function Analytics() {
  const { t, lang } = useT();
  const { state } = useStore();
  const weeks = 8;
  const series = useMemo(() => {
    const out = Array.from({ length: weeks }, (_, i) => ({ label: fmtDate(lang, new Date(Date.now() - (weeks - 1 - i) * 7 * 864e5).toISOString()), value: 0, n: 0 }));
    for (const tr of state.transfers) {
      if (tr.status !== 'received' && tr.status !== 'confirmed') continue;
      const d = state.donations.find((x) => x.id === tr.donationId);
      if (!d) continue;
      const w = Math.floor((Date.now() - new Date(tr.receivedAt ?? tr.matchedAt).getTime()) / (7 * 864e5));
      if (w >= 0 && w < weeks) { out[weeks - 1 - w].value += tr.quantity * d.unitWeightKg; out[weeks - 1 - w].n += 1; }
    }
    return out.map((o) => ({ ...o, value: Math.round(o.value * 10) / 10 }));
  }, [state, lang]);
  const byCat = categories.map((c) => ({ label: t('cat.' + c), value: state.donations.filter((d) => d.category === c).length }));
  const activeVols = state.volunteers.filter((v) => state.tasks.some((tk) => tk.volunteerId === v.userId)).length;
  const successful = state.transfers.filter((x) => x.status === 'received' || x.status === 'confirmed').length;
  void donationKg;
  return (
    <div>
      <PageHeader title={t('admin.nav.analytics')} subtitle={t('admin.analytics.sub')} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat icon="leaf" label={t('admin.stat.kg')} value={fmtNum(lang, rescuedKg(state))} hint={t('common.kg')} />
        <Stat icon="heart" label={t('admin.stat.activeVol')} value={activeVols} />
        <Stat icon="checkCircle" label={t('admin.stat.transfers')} value={successful} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5 lg:col-span-2"><h2 className="mb-3 text-sm font-semibold">{t('admin.chart.kg')}</h2><AreaChart data={series} unit={t('common.kg')} ariaLabel={t('admin.chart.kg')} /></Card>
        <Card className="p-5"><h2 className="mb-4 text-sm font-semibold">{t('admin.chart.cat')}</h2><HBars data={byCat} unit={t('admin.donationsUnit')} /></Card>
        <Card className="p-5"><h2 className="mb-4 text-sm font-semibold">{t('admin.chart.transfers')}</h2><Columns data={series.map((s) => ({ label: s.label, value: s.n }))} unit={t('admin.transfersUnit')} /></Card>
      </div>
    </div>
  );
}
