// State-mutating domain actions. Each takes a mutable draft State and returns a Result.
import { distanceKm, DISTRICTS } from './geo';
import {
  availableForWindow, bi, checkPointFor, donationKg, eligibleVolunteers, matchDonationToNeed, needRemaining,
  NOTIFY_COUNT, notify, nowIso, recompute, remainingQty, round1, suggestionsFor, uid, userName, DEFAULT_UNIT_WEIGHT,
} from './logic';
import type { FieldErrors } from './registration';
import type {
  Category, Donation, Frequency, Need, Priority, Result, Role, Slot, State, Storage, Unit, Verification,
} from './types';

const ok = <T,>(data?: T): Result<T> => ({ ok: true, data: data as T });
const fail = (error: string, params?: Record<string, string | number>): Result<any> => ({ ok: false, error, params });

// ---------- Donation publishing ----------
export interface DonationInput {
  productName: string; category: Category | ''; description: string; quantity: number; unit: Unit; unitWeightKg: number;
  image?: string; expirationDate: string; windowDate: string; fromTime: string; toTime: string; pickupAddress: string;
  storage: Storage | ''; storageNote: string; collectionPointId: string;
  safety: { sealed: boolean; dates: boolean; notExpired: boolean; storage: boolean; responsibility: boolean };
}
const todayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (str: string, n: number) => { const d = new Date(str + 'T12:00:00'); d.setDate(d.getDate() + n); return todayStr(d); };
export { todayStr, addDays };

export function validateDonation(s: State, donorId: string, i: DonationInput, now = new Date()): FieldErrors {
  const e: FieldErrors = {};
  const donor = s.users.find((u) => u.id === donorId);
  if (donor?.verified !== 'verified') e._form = 'err.notVerified';
  if (i.productName.trim().length < 2) e.productName = 'val.required';
  if (!i.category) e.category = 'val.required';
  if (!(i.quantity > 0) || i.quantity > 5000) e.quantity = 'val.quantity';
  if (!(i.unitWeightKg > 0) || i.unitWeightKg > 50) e.unitWeightKg = 'val.weight';
  const today = todayStr(now);
  if (!i.expirationDate) e.expirationDate = 'val.expRequired';
  else if (i.expirationDate < today) e.expirationDate = 'val.expired';
  else if (i.windowDate && i.expirationDate < addDays(i.windowDate, 1)) e.expirationDate = 'val.expiresTooSoon';
  if (!i.windowDate) e.windowDate = 'val.required';
  else if (i.windowDate < today) e.windowDate = 'val.pastDate';
  if (!i.fromTime || !i.toTime) e.toTime = 'val.required';
  else if (i.fromTime >= i.toTime) e.toTime = 'val.timeOrder';
  else if (i.windowDate && new Date(`${i.windowDate}T${i.toTime}:00`).getTime() <= now.getTime()) e.toTime = 'val.windowPast';
  if (!i.pickupAddress.trim()) e.pickupAddress = 'val.required';
  if (!i.storage) e.storage = 'val.required';
  if (!i.collectionPointId) e.collectionPointId = 'val.required';
  else if (i.storage && i.quantity > 0 && i.unitWeightKg > 0) {
    const p = s.points.find((x) => x.id === i.collectionPointId);
    const chk = p ? checkPointFor(s, p, i.storage, round1(i.quantity * i.unitWeightKg)) : ({ ok: false, error: 'err.point.closed' } as const);
    if (!chk.ok) e.collectionPointId = chk.error;
  }
  const sf = i.safety;
  if (!(sf.sealed && sf.dates && sf.notExpired && sf.storage && sf.responsibility)) e.safety = 'val.safety';
  return e;
}

export function publishDonation(s: State, donorId: string, i: DonationInput, now = new Date()): Result<{ donationId: string; notified: number }> {
  const errs = validateDonation(s, donorId, i, now);
  if (Object.keys(errs).length) return fail(errs._form ?? 'val.fixErrors');
  const donor = s.donors.find((d) => d.userId === donorId)!;
  const d: Donation = {
    id: uid('d'), donorId, productName: i.productName.trim(), category: i.category as Category, description: i.description.trim(),
    quantity: i.quantity, unit: i.unit, unitWeightKg: i.unitWeightKg, image: i.image, expirationDate: i.expirationDate,
    pickupFrom: new Date(`${i.windowDate}T${i.fromTime}:00`).toISOString(), pickupTo: new Date(`${i.windowDate}T${i.toTime}:00`).toISOString(),
    pickupAddress: i.pickupAddress.trim(), location: donor.location, storage: i.storage as Storage, storageNote: i.storageNote.trim(),
    safetyConfirmed: true, status: 'published', collectionPointId: i.collectionPointId, createdAt: nowIso(),
  };
  s.donations.unshift(d);
  const elig = eligibleVolunteers(s, d).slice(0, NOTIFY_COUNT);
  const task = {
    id: uid('t'), donationId: d.id, volunteerId: null, collectionPointId: d.collectionPointId, status: 'available' as const,
    notifiedVolunteerIds: elig.map((x) => x.v.userId), declinedBy: [] as string[], createdAt: nowIso(),
  };
  s.tasks.unshift(task);
  notify(s, donorId, 'new_donation', 'n.published', { product: d.productName }, '/donor/donations');
  const point = s.points.find((p) => p.id === d.collectionPointId)!;
  for (const x of elig) notifyVolunteerOfTask(s, x.v.userId, d, task.id, x.km, donor.businessName, point.name);
  for (const r of s.receivers) {
    const sug = suggestionsFor(s, r).find((x) => x.donation.id === d.id);
    if (sug) notify(s, r.userId, 'donation_matched', 'n.suggest', { product: d.productName, qty: sug.match.quantity, unit: unitBi(sug.match.unit) }, '/receiver/matches');
  }
  recompute(s);
  return ok({ donationId: d.id, notified: elig.length });
}

export const unitBi = (u: Unit) => bi(
  u === 'packages' ? 'упак.' : u === 'kg' ? 'кг' : 'шт.',
  u === 'packages' ? 'қаптама' : u === 'kg' ? 'кг' : 'дана',
);

function notifyVolunteerOfTask(s: State, volunteerId: string, d: Donation, taskId: string, km: number, business: string, point: string) {
  notify(s, volunteerId, 'new_task', 'n.newTask', { business, qty: d.quantity, unit: unitBi(d.unit), product: d.productName, km, point }, '/volunteer/tasks', taskId);
}

// ---------- Volunteer task workflow ----------
export function acceptTask(s: State, taskId: string, volunteerId: string): Result {
  const t = s.tasks.find((x) => x.id === taskId);
  const v = s.volunteers.find((x) => x.userId === volunteerId);
  const u = s.users.find((x) => x.id === volunteerId);
  if (!t || !v || !u) return fail('err.notFound');
  if (u.verified !== 'verified') return fail('err.notVerified');
  if (t.volunteerId || t.status !== 'available') return fail('err.task.taken'); // atomic: first accept wins
  if (!t.notifiedVolunteerIds.includes(volunteerId)) return fail('err.task.notNotified');
  if (t.declinedBy.includes(volunteerId)) return fail('err.task.declined');
  const d = s.donations.find((x) => x.id === t.donationId)!;
  t.volunteerId = volunteerId; t.status = 'accepted'; t.acceptedAt = nowIso();
  const donorName = s.donors.find((x) => x.userId === d.donorId)?.businessName ?? '';
  notify(s, d.donorId, 'task_accepted', 'n.accepted', { volunteer: u.name, product: d.productName }, '/donor/donations');
  for (const other of t.notifiedVolunteerIds.filter((x) => x !== volunteerId))
    notify(s, other, 'task_taken', 'n.taken', { business: donorName, product: d.productName }, '/volunteer/tasks');
  // mark this volunteer's "new task" notification as handled
  s.notifications.filter((n) => n.taskId === taskId && n.userId === volunteerId).forEach((n) => (n.read = true));
  recompute(s);
  return ok();
}

export function declineTask(s: State, taskId: string, volunteerId: string): Result {
  const t = s.tasks.find((x) => x.id === taskId);
  if (!t) return fail('err.notFound');
  if (t.volunteerId) return fail('err.task.taken');
  if (!t.declinedBy.includes(volunteerId)) t.declinedBy.push(volunteerId);
  s.notifications.filter((n) => n.taskId === taskId && n.userId === volunteerId).forEach((n) => (n.read = true));
  // If everyone notified declined, widen the circle to the next closest eligible volunteers.
  if (t.notifiedVolunteerIds.every((id) => t.declinedBy.includes(id))) {
    const d = s.donations.find((x) => x.id === t.donationId)!;
    const donor = s.donors.find((x) => x.userId === d.donorId)!;
    const point = s.points.find((p) => p.id === d.collectionPointId)!;
    const next = eligibleVolunteers(s, d).filter((x) => !t.notifiedVolunteerIds.includes(x.v.userId)).slice(0, NOTIFY_COUNT);
    for (const x of next) { t.notifiedVolunteerIds.push(x.v.userId); notifyVolunteerOfTask(s, x.v.userId, d, t.id, x.km, donor.businessName, point.name); }
  }
  recompute(s);
  return ok();
}

export function confirmPickup(s: State, taskId: string, volunteerId: string): Result {
  const t = s.tasks.find((x) => x.id === taskId);
  if (!t || t.volunteerId !== volunteerId) return fail('err.notFound');
  if (t.status !== 'accepted') return fail('err.status');
  t.status = 'picked_up'; t.pickedUpAt = nowIso();
  const d = s.donations.find((x) => x.id === t.donationId)!;
  notify(s, d.donorId, 'food_picked_up', 'n.pickedUp', { volunteer: userName(s, volunteerId), product: d.productName }, '/donor/donations');
  recompute(s);
  return ok();
}

export function confirmDelivery(s: State, taskId: string, volunteerId: string): Result {
  const t = s.tasks.find((x) => x.id === taskId);
  if (!t || t.volunteerId !== volunteerId) return fail('err.notFound');
  if (t.status !== 'picked_up') return fail('err.status');
  const d = s.donations.find((x) => x.id === t.donationId)!;
  const p = s.points.find((x) => x.id === t.collectionPointId)!;
  const kg = donationKg(d);
  // capacity is re-checked at the moment food physically arrives (own reservation excluded)
  const chk = checkPointFor(s, p, d.storage, kg, d.id);
  if (!chk.ok) return fail(chk.error);
  p.currentInventoryKg = round1(p.currentInventoryKg + kg);
  t.status = 'delivered'; t.deliveredAt = nowIso();
  const v = s.volunteers.find((x) => x.userId === volunteerId)!;
  v.completedTasks += 1; v.kgDelivered = round1(v.kgDelivered + kg);
  notify(s, d.donorId, 'food_delivered', 'n.delivered', { product: d.productName, point: p.name }, '/donor/donations');
  for (const tr of s.transfers.filter((x) => x.donationId === d.id))
    notify(s, tr.receiverId, 'incoming_food', 'n.incoming', { product: d.productName, point: p.name, qty: tr.quantity, unit: unitBi(tr.unit) }, '/receiver/deliveries');
  recompute(s);
  // donor sees "receiver assigned" notification when matched food is now at the point
  for (const tr of s.transfers.filter((x) => x.donationId === d.id))
    notify(s, d.donorId, 'donation_matched', 'n.matched', { product: d.productName, org: s.receivers.find((r) => r.userId === tr.receiverId)?.organizationName ?? '' }, '/donor/donations');
  return ok();
}

// ---------- Receiver workflow ----------
export function confirmMatch(s: State, receiverId: string, donationId: string): Result<{ transferId: string }> {
  const r = s.receivers.find((x) => x.userId === receiverId);
  const d = s.donations.find((x) => x.id === donationId);
  const u = s.users.find((x) => x.id === receiverId);
  if (!r || !d || !u) return fail('err.notFound');
  if (u.verified !== 'verified') return fail('err.notVerified');
  if (s.transfers.some((t) => t.donationId === donationId && t.receiverId === receiverId)) return fail('err.alreadyMatched');
  // re-run the algorithm at confirmation time: state may have changed since the suggestion was shown
  let best: ReturnType<typeof matchDonationToNeed> | null = null;
  for (const n of r.needs) {
    const left = needRemaining(s, r, n);
    if (left <= 0) continue;
    const m = matchDonationToNeed(s, d, r, { ...n, quantity: left });
    if (m.eligible && (!best || m.score > best.score)) best = m;
  }
  if (!best) return fail('err.match.gone');
  if (remainingQty(s, d) < best.quantity) return fail('err.match.gone');
  const tr = { id: uid('tr'), donationId, receiverId, needId: best.need.id, quantity: best.quantity, unit: d.unit, status: 'matched' as const, matchedAt: nowIso() };
  s.transfers.unshift(tr);
  recompute(s);
  notify(s, d.donorId, 'donation_matched', 'n.matched', { product: d.productName, org: r.organizationName }, '/donor/donations');
  const t = s.tasks.find((x) => x.donationId === donationId);
  if (t?.volunteerId) notify(s, t.volunteerId, 'donation_matched', 'n.matchedVol', { product: d.productName, org: r.organizationName }, '/volunteer/tasks');
  return ok({ transferId: tr.id });
}

/** Receiver physically collects the food from the collection point. */
export function markCollected(s: State, receiverId: string, transferId: string): Result {
  const tr = s.transfers.find((x) => x.id === transferId && x.receiverId === receiverId);
  if (!tr) return fail('err.notFound');
  if (tr.status !== 'ready_for_pickup') return fail('err.status');
  const d = s.donations.find((x) => x.id === tr.donationId)!;
  const p = s.points.find((x) => x.id === d.collectionPointId)!;
  const kg = round1(tr.quantity * d.unitWeightKg);
  p.currentInventoryKg = Math.max(0, round1(p.currentInventoryKg - kg));
  tr.status = 'received'; tr.receivedAt = nowIso();
  recompute(s);
  const org = s.receivers.find((r) => r.userId === receiverId)?.organizationName ?? '';
  notify(s, d.donorId, 'food_received', 'n.received', { product: d.productName, org }, '/donor/donations');
  const t = s.tasks.find((x) => x.donationId === d.id);
  if (t?.volunteerId) notify(s, t.volunteerId, 'food_received', 'n.receivedVol', { product: d.productName, org }, '/volunteer/tasks');
  return ok();
}

/** Receiver confirms quantity and condition → transfer closed and counted in analytics. */
export function confirmReceipt(s: State, receiverId: string, transferId: string): Result {
  const tr = s.transfers.find((x) => x.id === transferId && x.receiverId === receiverId);
  if (!tr) return fail('err.notFound');
  if (tr.status !== 'received') return fail('err.status');
  tr.status = 'confirmed'; tr.confirmedAt = nowIso();
  const d = s.donations.find((x) => x.id === tr.donationId)!;
  notify(s, d.donorId, 'food_received', 'n.completed', { product: d.productName, kg: round1(tr.quantity * d.unitWeightKg) }, '/donor/donations');
  recompute(s);
  return ok();
}

export interface NeedInput { category: Category; keyword: string; quantity: number; unit: Unit; priority: Priority; frequency: Frequency; storageNote: string }
export function addNeed(s: State, receiverId: string, i: NeedInput): Result {
  const r = s.receivers.find((x) => x.userId === receiverId);
  if (!r) return fail('err.notFound');
  if (!(i.quantity > 0) || i.quantity > 10000) return fail('val.quantity');
  r.needs.push({ id: uid('n'), category: i.category, keyword: i.keyword.trim() || undefined, quantity: i.quantity, unit: i.unit, priority: i.priority, frequency: i.frequency, storageNote: i.storageNote.trim() });
  return ok();
}
export function removeNeed(s: State, receiverId: string, needId: string): Result {
  const r = s.receivers.find((x) => x.userId === receiverId);
  if (!r) return fail('err.notFound');
  r.needs = r.needs.filter((n) => n.id !== needId);
  return ok();
}
export function updateReceiverStorage(s: State, receiverId: string, storage: Storage[], capacityKg: number): Result {
  const r = s.receivers.find((x) => x.userId === receiverId);
  if (!r) return fail('err.notFound');
  if (!storage.length) return fail('val.pickStorage');
  if (!(capacityKg > 0)) return fail('val.quantity');
  r.storage = storage; r.storageCapacityKg = capacityKg;
  return ok();
}

// ---------- Notifications ----------
export function markRead(s: State, userId: string, id: string) { const n = s.notifications.find((x) => x.id === id && x.userId === userId); if (n) n.read = true; }
export function markAllRead(s: State, userId: string) { s.notifications.forEach((n) => { if (n.userId === userId) n.read = true; }); }
export function clearNotifications(s: State, userId: string) { s.notifications = s.notifications.filter((n) => n.userId !== userId); }

export { availableForWindow, distanceKm, DEFAULT_UNIT_WEIGHT };
export type { FieldErrors };
