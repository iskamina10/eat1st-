import { useMemo, useState } from 'react';
import { DashboardLayout, type NavItem } from '../../components/DashboardLayout';
import { Icon } from '../../components/Icon';
import { NotificationsPage, useMyNotifications } from '../../components/Notifications';
import { TransferBadge, TRANSFER_STEPS, VerifBadge } from '../../components/status';
import { Badge, Button, Card, Chips, EmptyState, Field, Input, Modal, Notice, PageHeader, Select, Stat, Stepper, Tabs, useConfirm, useToast } from '../../components/ui';
import { useStore } from '../../domain/store';
import { useT } from '../../i18n';
import { Link, usePath } from '../../lib/router';
import { addNeed, confirmMatch, confirmReceipt, markCollected, removeNeed, updateReceiverStorage } from '../../domain/actions';
import { categories, matchDonationToNeed, needRemaining, suggestionsFor, transferKg } from '../../domain/logic';
import { fmtDate, fmtDateTime, fmtNum } from '../../lib/format';
import type { Category, Frequency, Priority, Storage, Transfer, Unit } from '../../domain/types';
import type { MatchResult } from '../../domain/logic';

function useReceiver() {
  const { state, me } = useStore();
  const r = state.receivers.find((x) => x.userId === me!.id)!;
  const transfers = state.transfers.filter((x) => x.receiverId === me!.id).sort((a, b) => b.matchedAt.localeCompare(a.matchedAt));
  const suggestions = suggestionsFor(state, r);
  return { state, me: me!, r, transfers, suggestions };
}

export function ReceiverApp() {
  const { t } = useT();
  const path = usePath();
  const { unread } = useMyNotifications();
  const { suggestions, transfers } = useReceiver();
  const nav: NavItem[] = [
    { to: '/receiver', label: t('nav.overview'), icon: 'home', exact: true },
    { to: '/receiver/needs', label: t('rec.nav.needs'), icon: 'list' },
    { to: '/receiver/matches', label: t('rec.nav.matches'), icon: 'route', badge: suggestions.length || undefined },
    { to: '/receiver/deliveries', label: t('rec.nav.deliveries'), icon: 'truck', badge: transfers.filter((x) => x.status !== 'confirmed').length || undefined },
    { to: '/receiver/profile', label: t('rec.nav.profile'), icon: 'building' },
    { to: '/receiver/notifications', label: t('notif.title'), icon: 'bell', badge: unread || undefined },
  ];
  return (
    <DashboardLayout nav={nav}>
      {path === '/receiver/needs' ? <Needs /> : path === '/receiver/matches' ? <Matches /> : path === '/receiver/deliveries' ? <Deliveries /> : path === '/receiver/profile' ? <Profile /> : path === '/receiver/notifications' ? <NotificationsPage /> : <Overview />}
    </DashboardLayout>
  );
}

function Overview() {
  const { t, lang } = useT();
  const { state, r, transfers, suggestions } = useReceiver();
  const incoming = transfers.filter((x) => x.status !== 'received' && x.status !== 'confirmed');
  const received = transfers.filter((x) => x.status === 'received' || x.status === 'confirmed');
  const totalKg = Math.round(received.reduce((a, x) => a + transferKg(state, x), 0) * 10) / 10;
  return (
    <div>
      <PageHeader title={t('rec.title')} subtitle={r.organizationName} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat icon="list" label={t('rec.stat.needs')} value={r.needs.length} />
        <Stat icon="route" label={t('rec.stat.matches')} value={suggestions.length} tone="blue" />
        <Stat icon="truck" label={t('rec.stat.incoming')} value={incoming.length} tone="amber" />
        <Stat icon="checkCircle" label={t('rec.stat.received')} value={received.length} />
        <Stat icon="scale" label={t('rec.stat.kg')} value={fmtNum(lang, totalKg)} hint={t('common.kg')} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">{t('rec.nav.matches')}</h2><Link to="/receiver/matches" className="text-xs font-medium text-moss hover:underline">{t('notif.viewAll')}</Link></div>
          {suggestions.length === 0 ? <EmptyState icon="route" title={t('rec.noMatches')} text={t('rec.noMatchesText')} /> :
            <div className="space-y-3">{suggestions.slice(0, 2).map((s) => <MatchCard key={s.donation.id} donationId={s.donation.id} match={s.match} compact />)}</div>}
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">{t('rec.stat.incoming')}</h2><Link to="/receiver/deliveries" className="text-xs font-medium text-moss hover:underline">{t('notif.viewAll')}</Link></div>
          {incoming.length === 0 ? <EmptyState icon="truck" title={t('rec.noIncoming')} text={t('rec.noIncomingText')} /> :
            <div className="space-y-3">{incoming.slice(0, 2).map((x) => <TransferCard key={x.id} tr={x} />)}</div>}
        </section>
      </div>
    </div>
  );
}

function MatchLabel({ m }: { m: MatchResult }) {
  const { t } = useT();
  const unit = t('unit.' + m.unit);
  return m.coverage === 'full'
    ? <>{t('match.good', { qty: m.quantity, unit })}</>
    : <>{t('match.partial', { qty: m.quantity, need: m.need.quantity, unit })}</>;
}

function MatchCard({ donationId, match: m, compact }: { donationId: string; match: MatchResult; compact?: boolean }) {
  const { t, lang } = useT();
  const { state, me, act } = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const d = state.donations.find((x) => x.id === donationId)!;
  const donor = state.donors.find((x) => x.userId === d.donorId);
  const point = state.points.find((p) => p.id === d.collectionPointId)!;
  const good = m.coverage === 'full';
  const doConfirm = () => {
    const r = act((s) => confirmMatch(s, me!.id, donationId));
    setOpen(false);
    if (r.ok) toast(t('rec.matchConfirmed')); else toast(t(r.error), 'error');
  };
  void confirm;
  return (
    <Card className="p-5" data-testid="match-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="text-xs font-medium uppercase tracking-wide text-mute">{donor?.businessName}</div><div className="font-semibold leading-snug">{d.productName}</div></div>
        <Badge tone={good ? 'green' : 'amber'} dot>{m.score}%</Badge>
      </div>
      <p className={`mt-3 rounded-lg px-3 py-2 text-[13px] font-medium ${good ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`} data-testid="match-label"><Icon name={good ? 'checkCircle' : 'info'} size={15} className="mr-1.5 inline" /><MatchLabel m={m} /></p>
      {!compact && (
        <ul className="mt-3 flex flex-wrap gap-1.5">{m.reasons.map((r) => <Badge key={r} tone="sage">{t(r)}</Badge>)}</ul>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
        <div><span className="text-mute">{t('field.expiry')}: </span><b>{fmtDate(lang, d.expirationDate)}</b></div>
        <div><span className="text-mute">{t('field.storage')}: </span><b>{t('storage.' + d.storage)}</b></div>
        <div className="col-span-2"><span className="text-mute">{t('field.point')}: </span><b>{point.name}</b> · {m.distanceKm} {t('common.km')}</div>
      </div>
      <Button className="mt-4 w-full" onClick={() => setOpen(true)} data-testid="review-match">{t('rec.review')}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('rec.review')}
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button onClick={doConfirm} data-testid="confirm-match">{t('rec.confirmMatch')}</Button></>}>
        <div className="space-y-3">
          <div className="rounded-lg bg-sage/60 p-3 text-[13px]"><b><MatchLabel m={m} /></b></div>
          <dl className="grid grid-cols-2 gap-3 text-[13px]">
            <div><dt className="text-xs text-mute">{t('field.product')}</dt><dd className="font-medium">{d.productName}</dd></div>
            <div><dt className="text-xs text-mute">{t('rec.donor')}</dt><dd className="font-medium">{donor?.businessName}</dd></div>
            <div><dt className="text-xs text-mute">{t('rec.willReceive')}</dt><dd className="font-medium">{m.quantity} {t('unit.' + m.unit)} (≈{Math.round(m.quantity * d.unitWeightKg * 10) / 10} {t('common.kg')})</dd></div>
            <div><dt className="text-xs text-mute">{t('field.expiry')}</dt><dd className="font-medium">{fmtDate(lang, d.expirationDate)}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-mute">{t('field.point')}</dt><dd className="font-medium">{point.name}, {point.address}</dd></div>
          </dl>
          <p className="text-xs text-mute">{t('rec.confirmNote')}</p>
        </div>
      </Modal>
    </Card>
  );
}

function Matches() {
  const { t } = useT();
  const { state, me, r, suggestions } = useReceiver();
  const matchedIds = new Set(suggestions.map((s) => s.donation.id));
  // transparency: why other donations are NOT offered
  const excluded = useMemo(() => state.donations
    .filter((d) => d.status !== 'received' && !matchedIds.has(d.id) && !state.transfers.some((x) => x.donationId === d.id && x.receiverId === me.id))
    .map((d) => {
      let best: MatchResult | null = null;
      for (const n of r.needs) {
        const m = matchDonationToNeed(state, d, r, { ...n, quantity: Math.max(1, needRemaining(state, r, n)) });
        if (!best || m.blockers.length < best.blockers.length) best = m;
      }
      return { d, blockers: best?.blockers ?? ['match.b.category'] };
    }), [state, r, me.id, matchedIds.size]); // eslint-disable-line
  return (
    <div>
      <PageHeader title={t('rec.nav.matches')} subtitle={t('rec.matches.sub')} />
      {me.verified !== 'verified' && <div className="mb-4"><Notice tone="warn" icon="lock">{t('rec.unverifiedMatches')}</Notice></div>}
      {r.needs.length === 0 && me.verified === 'verified' && <div className="mb-4"><Notice icon="info" action={<Link to="/receiver/needs" className="text-sm font-medium underline">{t('rec.nav.needs')}</Link>}>{t('rec.addNeedFirst')}</Notice></div>}
      {suggestions.length === 0 ? <EmptyState icon="route" title={t('rec.noMatches')} text={t('rec.noMatchesText')} /> :
        <div className="grid gap-4 lg:grid-cols-2">{suggestions.map((s) => <MatchCard key={s.donation.id} donationId={s.donation.id} match={s.match} />)}</div>}
      {me.verified === 'verified' && excluded.length > 0 && (
        <details className="mt-8 rounded-xl border border-line bg-white p-4 text-sm">
          <summary className="cursor-pointer font-medium">{t('rec.excluded')} ({excluded.length})</summary>
          <p className="mt-2 text-xs text-mute">{t('rec.excludedNote')}</p>
          <ul className="mt-3 divide-y divide-line">
            {excluded.map(({ d, blockers }) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{d.productName}</span><span className="flex flex-wrap gap-1">{blockers.slice(0, 3).map((b) => <Badge key={b} tone="neutral">{t(b)}</Badge>)}</span></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function TransferCard({ tr }: { tr: Transfer }) {
  const { t, lang } = useT();
  const { state, me, act } = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const d = state.donations.find((x) => x.id === tr.donationId)!;
  const donor = state.donors.find((x) => x.userId === d.donorId);
  const point = state.points.find((p) => p.id === d.collectionPointId)!;
  const idx = TRANSFER_STEPS.indexOf(tr.status);
  const kg = transferKg(state, tr);
  const run = (r: ReturnType<typeof markCollected>, ok: string) => (r.ok ? toast(t(ok)) : toast(t(r.error), 'error'));
  const collect = async () => {
    if (await confirm({ title: t('rec.collect.title'), message: t('rec.collect.msg', { qty: tr.quantity, unit: t('unit.' + tr.unit), point: point.name }), confirmLabel: t('rec.collect') })) run(act((s) => markCollected(s, me!.id, tr.id)), 'rec.collected');
  };
  const confirmRec = async () => {
    if (await confirm({ title: t('rec.confirmReceipt.title'), message: t('rec.confirmReceipt.msg', { qty: tr.quantity, unit: t('unit.' + tr.unit) }), confirmLabel: t('rec.confirmReceipt') })) run(act((s) => confirmReceipt(s, me!.id, tr.id)), 'rec.receiptConfirmed');
  };
  return (
    <Card className="p-5" data-testid="transfer-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="text-xs font-medium uppercase tracking-wide text-mute">{donor?.businessName}</div><div className="font-semibold leading-snug">{d.productName}</div>
          <div className="mt-0.5 text-[13px] text-mute">{tr.quantity} {t('unit.' + tr.unit)} · ≈{kg} {t('common.kg')} · {point.name}</div></div>
        <TransferBadge s={tr.status} />
      </div>
      <div className="mt-4 overflow-x-auto"><div className="min-w-[460px]"><Stepper steps={TRANSFER_STEPS.map((s) => t('status.transfer.' + s))} current={tr.status === 'confirmed' ? TRANSFER_STEPS.length : idx} /></div></div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-[13px]">
        {tr.status === 'matched' && <span className="text-mute"><Icon name="clock" size={15} className="mr-1 inline" />{t('rec.hint.matched')}</span>}
        {tr.status === 'awaiting_collection' && <span className="text-mute"><Icon name="truck" size={15} className="mr-1 inline" />{t('rec.hint.awaiting')}</span>}
        {tr.status === 'ready_for_pickup' && <Button icon="package" onClick={collect} data-testid="collect">{t('rec.collect')}</Button>}
        {tr.status === 'received' && <Button icon="checkCircle" onClick={confirmRec} data-testid="confirm-receipt">{t('rec.confirmReceipt')}</Button>}
        {tr.status === 'confirmed' && <span className="text-mute"><Icon name="checkCircle" size={15} className="mr-1 inline text-forest" />{t('rec.hint.confirmed', { when: fmtDateTime(lang, tr.confirmedAt ?? tr.receivedAt ?? tr.matchedAt) })}</span>}
        {(tr.status === 'ready_for_pickup' || tr.status === 'received') && <span className="text-xs text-mute">{t('rec.sepNote')}</span>}
      </div>
    </Card>
  );
}

function Deliveries() {
  const { t } = useT();
  const { transfers } = useReceiver();
  const [tab, setTab] = useState<'incoming' | 'history'>('incoming');
  const incoming = transfers.filter((x) => x.status !== 'confirmed');
  const history = transfers.filter((x) => x.status === 'confirmed');
  const list = tab === 'incoming' ? incoming : history;
  return (
    <div>
      <PageHeader title={t('rec.nav.deliveries')} subtitle={t('rec.deliveries.sub')} />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'incoming', label: t('rec.tab.incoming'), count: incoming.length }, { id: 'history', label: t('rec.tab.history'), count: history.length }]} />
      {list.length === 0 ? <EmptyState icon="truck" title={tab === 'incoming' ? t('rec.noIncoming') : t('rec.noHistory')} text={tab === 'incoming' ? t('rec.noIncomingText') : undefined} /> :
        <div className="grid gap-4 lg:grid-cols-2">{list.map((x) => <TransferCard key={x.id} tr={x} />)}</div>}
    </div>
  );
}

function Needs() {
  const { t } = useT();
  const { state, me, r } = useReceiver();
  const { act } = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const blank = { category: '' as Category | '', keyword: '', quantity: 0, unit: 'packages' as Unit, priority: 'medium' as Priority, frequency: 'weekly' as Frequency, storageNote: '' };
  const [f, setF] = useState(blank);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [storage, setStorage] = useState<Storage[]>(r.storage);
  const [cap, setCap] = useState(r.storageCapacityKg);

  const save = () => {
    const e: Record<string, string> = {};
    if (!f.category) e.category = 'val.required';
    if (!(f.quantity > 0)) e.quantity = 'val.quantity';
    setErrs(e);
    if (Object.keys(e).length) return;
    const res = act((s) => addNeed(s, me.id, { ...f, category: f.category as Category }));
    if (res.ok) { toast(t('rec.needAdded')); setOpen(false); setF(blank); } else toast(t(res.error), 'error');
  };
  const del = async (id: string) => { if (await confirm({ title: t('rec.needDelete'), message: t('rec.needDeleteMsg'), confirmLabel: t('common.delete'), tone: 'danger' })) act((s) => removeNeed(s, me.id, id)); };
  const saveStorage = () => { const res = act((s) => updateReceiverStorage(s, me.id, storage, cap)); if (res.ok) toast(t('common.saved')); else toast(t(res.error), 'error'); };

  return (
    <div>
      <PageHeader title={t('rec.nav.needs')} subtitle={t('rec.needs.sub')} actions={<Button icon="plus" onClick={() => setOpen(true)} data-testid="add-need">{t('rec.addNeed')}</Button>} />
      {r.needs.length === 0 ? <EmptyState icon="list" title={t('rec.needs.empty')} text={t('rec.needs.emptyText')} action={<Button icon="plus" onClick={() => setOpen(true)}>{t('rec.addNeed')}</Button>} /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {r.needs.map((n) => {
            const left = needRemaining(state, r, n);
            return (
              <Card key={n.id} className="p-5" data-testid="need-card">
                <div className="flex items-start justify-between gap-3">
                  <div><div className="font-semibold">{t('cat.' + n.category)}{n.keyword ? ` · ${n.keyword}` : ''}</div><div className="mt-0.5 text-sm text-mute">{n.quantity} {t('unit.' + n.unit)} · {t('freq.' + n.frequency)}</div></div>
                  <Badge tone={n.priority === 'high' ? 'red' : n.priority === 'medium' ? 'amber' : 'neutral'} dot>{t('prio.' + n.priority)}</Badge>
                </div>
                <div className="mt-3 h-2 rounded-full bg-sage"><div className="h-2 rounded-full bg-forest" style={{ width: `${Math.round(((n.quantity - left) / n.quantity) * 100)}%` }} /></div>
                <div className="mt-1.5 flex justify-between text-xs text-mute"><span>{t('rec.covered', { n: Math.round((n.quantity - left) * 10) / 10, total: n.quantity })}</span>{n.storageNote && <span>{n.storageNote}</span>}</div>
                <Button variant="ghost" size="sm" className="mt-2 -ml-2" icon="trash" onClick={() => del(n.id)}>{t('common.delete')}</Button>
              </Card>
            );
          })}
        </div>
      )}
      <Card className="mt-6 p-5">
        <h2 className="text-sm font-semibold">{t('rec.storageTitle')}</h2>
        <p className="mt-1 text-[13px] text-mute">{t('rec.storageSub')}</p>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <Chips multi value={storage} onChange={setStorage} options={(['ambient', 'cold', 'frozen'] as Storage[]).map((s) => ({ value: s, label: t('storage.' + s) }))} label={t('field.storage')} />
          <Field label={t('rec.capacity')} className="w-40">{(id) => <Input id={id} type="number" min={1} value={cap} onChange={(e) => setCap(Number(e.target.value))} />}</Field>
          <Button variant="secondary" onClick={saveStorage}>{t('common.save')}</Button>
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={t('rec.addNeed')} wide
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button onClick={save} data-testid="save-need">{t('common.save')}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('field.category')} required error={errs.category && t(errs.category)}>{(id) => (
            <Select id={id} value={f.category} error={!!errs.category} onChange={(e) => setF({ ...f, category: e.target.value as Category })} data-testid="need-category"><option value="">{t('common.choose')}</option>{categories.map((c) => <option key={c} value={c}>{t('cat.' + c)}</option>)}</Select>)}</Field>
          <Field label={t('rec.keyword')} hint={t('rec.keywordHint')}>{(id) => <Input id={id} value={f.keyword} onChange={(e) => setF({ ...f, keyword: e.target.value })} data-testid="need-keyword" />}</Field>
          <Field label={t('field.quantity')} required error={errs.quantity && t(errs.quantity)}>{(id) => <Input id={id} type="number" min={0} value={f.quantity || ''} error={!!errs.quantity} onChange={(e) => setF({ ...f, quantity: Number(e.target.value) })} data-testid="need-qty" />}</Field>
          <Field label={t('field.unit')}>{(id) => <Select id={id} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value as Unit })}>{(['packages', 'kg', 'pieces'] as Unit[]).map((u) => <option key={u} value={u}>{t('unit.' + u)}</option>)}</Select>}</Field>
          <Field label={t('rec.priority')}>{(id) => <Select id={id} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Priority })}>{(['high', 'medium', 'low'] as Priority[]).map((u) => <option key={u} value={u}>{t('prio.' + u)}</option>)}</Select>}</Field>
          <Field label={t('rec.frequency')}>{(id) => <Select id={id} value={f.frequency} onChange={(e) => setF({ ...f, frequency: e.target.value as Frequency })}>{(['daily', 'weekly', 'biweekly', 'monthly', 'oneoff'] as Frequency[]).map((u) => <option key={u} value={u}>{t('freq.' + u)}</option>)}</Select>}</Field>
          <Field label={t('field.storageNote')} className="sm:col-span-2">{(id) => <Input id={id} value={f.storageNote} onChange={(e) => setF({ ...f, storageNote: e.target.value })} />}</Field>
        </div>
      </Modal>
    </div>
  );
}

function Profile() {
  const { t } = useT();
  const { me, r } = useReceiver();
  const rows: [string, string][] = [[t('field.orgName'), r.organizationName], [t('field.orgType'), t('org.' + r.organizationType)], [t('field.address'), r.address], [t('field.contact'), r.contact], [t('field.email'), me.email], [t('field.storage'), r.storage.map((s) => t('storage.' + s)).join(', ')], [t('rec.capacity'), `${r.storageCapacityKg} ${t('common.kg')}`]];
  return (
    <div>
      <PageHeader title={t('rec.nav.profile')} />
      <Card className="max-w-2xl divide-y divide-line">
        <div className="flex items-center justify-between p-5"><div className="font-semibold">{r.organizationName}</div><VerifBadge s={me.verified} /></div>
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-5 py-3 text-sm"><span className="text-mute">{k}</span><span className="text-right font-medium">{v}</span></div>)}
      </Card>
      <p className="mt-3 max-w-2xl text-xs text-mute">{t('rec.profileNote')}</p>
    </div>
  );
}
