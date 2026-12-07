// Pure business logic: no React, no storage. Everything here operates on plain State objects.
import { distanceKm } from './geo';
import type {
  Bilingual, Category, CollectionPoint, Donation, DonationStatus, Need, Notification, NotificationType,
  ReceiverProfile, Slot, State, Storage, Task, Transfer, Unit, VolunteerProfile,
} from './types';
import { tl, type TKey, type TParams } from '../i18n/dict';

export const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
export const nowIso = () => new Date().toISOString();

export const DEFAULT_UNIT_WEIGHT: Record<Unit, number> = { packages: 0.5, pieces: 0.3, kg: 1 };
export const MAX_VOLUNTEER_RADIUS_KM = 9;
export const MAX_RECEIVER_RADIUS_KM = 12;
export const NOTIFY_COUNT = 3;
export const MIN_SHELF_HOURS_FOR_MATCH = 24;

export const donationKg = (d: Donation) => round1(d.quantity * d.unitWeightKg);
export const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------- Collection points ----------
/** Kg reserved at a point by donations that are assigned to it but have not physically arrived yet. */
export function reservedKg(s: State, pointId: string, excludeDonationId?: string) {
  let kg = 0;
  for (const d of s.donations) {
    if (d.collectionPointId !== pointId || d.id === excludeDonationId) continue;
    const t = s.tasks.find((x) => x.donationId === d.id);
    if (t && (t.status === 'available' || t.status === 'accepted' || t.status === 'picked_up')) kg += donationKg(d);
  }
  return round1(kg);
}
export const pointFreeKg = (s: State, p: CollectionPoint, excludeDonationId?: string) =>
  round1(p.capacityKg - p.currentInventoryKg - reservedKg(s, p.id, excludeDonationId));

export type PointCheck = { ok: true } | { ok: false; error: 'err.point.closed' | 'err.point.storage' | 'err.point.capacity' };
export function checkPointFor(s: State, p: CollectionPoint, storage: Storage, kg: number, excludeDonationId?: string): PointCheck {
  if (!p.open) return { ok: false, error: 'err.point.closed' };
  if (!p.storageConditions.includes(storage)) return { ok: false, error: 'err.point.storage' };
  if (pointFreeKg(s, p, excludeDonationId) < kg) return { ok: false, error: 'err.point.capacity' };
  return { ok: true };
}
export function nearestCompatiblePoint(s: State, from: { x: number; y: number }, storage: Storage, kg: number) {
  return [...s.points]
    .filter((p) => checkPointFor(s, p, storage, kg).ok)
    .sort((a, b) => distanceKm(from, a.location) - distanceKm(from, b.location))[0];
}

// ---------- Volunteers ----------
const SLOT_HOURS: Record<Slot, [number, number]> = { morning: [6, 12], afternoon: [12, 18], evening: [18, 24] };
export function availableForWindow(v: VolunteerProfile, fromIso: string, toIso: string) {
  const from = new Date(fromIso), to = new Date(toIso);
  if (!v.availability.days.includes(from.getDay())) return false;
  const a = from.getHours() + from.getMinutes() / 60;
  const b = Math.max(a + 0.01, to.getHours() + to.getMinutes() / 60);
  return v.availability.slots.some((sl) => {
    const [s0, s1] = SLOT_HOURS[sl];
    return a < s1 && b > s0;
  });
}
/** Eligible = verified, available in the pickup window, within radius. Sorted by simulated proximity. */
export function eligibleVolunteers(s: State, d: Donation) {
  return s.volunteers
    .filter((v) => s.users.find((u) => u.id === v.userId)?.verified === 'verified')
    .filter((v) => availableForWindow(v, d.pickupFrom, d.pickupTo))
    .map((v) => ({ v, km: distanceKm(v.location, d.location) }))
    .filter((x) => x.km <= MAX_VOLUNTEER_RADIUS_KM)
    .sort((a, b) => a.km - b.km);
}

// ---------- Notifications ----------
export function notify(
  s: State, userId: string, type: NotificationType, key: string, params: TParams, link?: string, taskId?: string,
) {
  const n: Notification = {
    id: uid('n'), userId, type, createdAt: nowIso(), read: false, link, taskId,
    title: tl(`${key}.title` as TKey, params), message: tl(`${key}.msg` as TKey, params),
  };
  s.notifications.unshift(n);
  return n;
}
export const bi = (ru: string, kz: string): Bilingual => ({ ru, kz });

// ---------- Matching ----------
export interface MatchResult {
  eligible: boolean; score: number; quantity: number; unit: Unit; need: Need;
  coverage: 'full' | 'partial'; reasons: string[]; blockers: string[]; distanceKm: number;
}
export const remainingQty = (s: State, d: Donation) =>
  Math.max(0, d.quantity - s.transfers.filter((t) => t.donationId === d.id).reduce((a, t) => a + t.quantity, 0));

const toUnit = (qty: number, from: Unit, to: Unit, d: Donation) => {
  if (from === to) return qty;
  const kg = from === d.unit ? qty * d.unitWeightKg : qty * DEFAULT_UNIT_WEIGHT[from];
  return to === d.unit ? kg / d.unitWeightKg : kg / DEFAULT_UNIT_WEIGHT[to];
};

export function isExpired(d: Donation, at = new Date()) {
  const end = new Date(d.expirationDate + 'T23:59:59');
  return end.getTime() < at.getTime();
}

export function matchDonationToNeed(s: State, d: Donation, r: ReceiverProfile, need: Need, at = new Date()): MatchResult {
  const blockers: string[] = [], reasons: string[] = [];
  const point = s.points.find((p) => p.id === d.collectionPointId);
  const km = point ? distanceKm(r.location, point.location) : 99;
  const rem = remainingQty(s, d);
  const needInDonUnit = toUnit(need.quantity, need.unit, d.unit, d);
  const qty = Math.floor(Math.min(rem, needInDonUnit) * 10) / 10;

  if (!d.safetyConfirmed) blockers.push('match.b.unsafe');
  if (isExpired(d, at)) blockers.push('match.b.expired');
  else if (new Date(d.expirationDate + 'T23:59:59').getTime() - at.getTime() < MIN_SHELF_HOURS_FOR_MATCH * 3600e3) blockers.push('match.b.shelf');
  if (d.category !== need.category) blockers.push('match.b.category');
  if (need.keyword && !d.productName.toLowerCase().includes(need.keyword.toLowerCase())) blockers.push('match.b.keyword');
  if (rem <= 0 || qty <= 0) blockers.push('match.b.qty');
  if (!r.storage.includes(d.storage)) blockers.push('match.b.storage');
  if (!point || !point.open) blockers.push('match.b.point');
  else if (km > MAX_RECEIVER_RADIUS_KM) blockers.push('match.b.distance');
  if (qty * d.unitWeightKg > r.storageCapacityKg) blockers.push('match.b.capacity');

  const eligible = blockers.length === 0;
  const coverage = qty + 1e-9 >= needInDonUnit ? 'full' : 'partial';
  let score = 0;
  if (eligible) {
    score += 40; reasons.push('match.r.category');
    const ratio = Math.min(1, qty / Math.max(1, needInDonUnit));
    score += Math.round(ratio * 25); reasons.push(coverage === 'full' ? 'match.r.qtyFull' : 'match.r.qtyPartial');
    const hoursLeft = (new Date(d.expirationDate + 'T23:59:59').getTime() - at.getTime()) / 3600e3;
    score += hoursLeft > 96 ? 15 : hoursLeft > 48 ? 10 : 6; reasons.push('match.r.expiry');
    score += km <= 4 ? 12 : km <= 8 ? 8 : 4; reasons.push('match.r.distance');
    if (need.keyword) { score += 8; reasons.push('match.r.keyword'); }
    reasons.push('match.r.storage');
    if (need.priority === 'high') score = Math.min(100, score + 3);
  }
  return { eligible, score: Math.min(100, score), quantity: qty, unit: d.unit, need, coverage, reasons, blockers, distanceKm: km };
}

/** Quantity of a need not yet covered by confirmed matches (in the need's own unit). */
export function needRemaining(s: State, r: ReceiverProfile, need: Need) {
  const covered = s.transfers
    .filter((t) => t.receiverId === r.userId && t.needId === need.id)
    .reduce((a, t) => {
      const d = s.donations.find((x) => x.id === t.donationId);
      return a + (d ? toUnit(t.quantity, t.unit, need.unit, d) : 0);
    }, 0);
  return Math.max(0, Math.round((need.quantity - covered) * 10) / 10);
}

/** Best match per donation for a receiver (donations that a verified receiver may still claim). */
export function suggestionsFor(s: State, r: ReceiverProfile, at = new Date()) {
  const user = s.users.find((u) => u.id === r.userId);
  if (user?.verified !== 'verified') return [];
  const out: { donation: Donation; match: MatchResult }[] = [];
  for (const d of s.donations) {
    if (d.status === 'received') continue;
    if (s.transfers.some((t) => t.donationId === d.id && t.receiverId === r.userId)) continue;
    let best: MatchResult | null = null;
    for (const n of r.needs) {
      const left = needRemaining(s, r, n);
      if (left <= 0) continue;
      const m = matchDonationToNeed(s, d, r, { ...n, quantity: left }, at);
      if (m.eligible && (!best || m.score > best.score)) best = m;
    }
    if (best) out.push({ donation: d, match: best });
  }
  return out.sort((a, b) => b.match.score - a.match.score);
}

// ---------- Consistency: derive statuses from physical facts ----------
export function recompute(s: State) {
  for (const d of s.donations) {
    const t = s.tasks.find((x) => x.donationId === d.id);
    const trs = s.transfers.filter((x) => x.donationId === d.id);
    let st: DonationStatus = 'published';
    if (t) {
      if (t.status === 'available') st = t.notifiedVolunteerIds.length ? 'volunteer_notified' : 'published';
      else if (t.status === 'accepted') st = 'volunteer_assigned';
      else if (t.status === 'picked_up') st = 'picked_up';
      else st = trs.length ? 'matched' : 'delivered_to_point';
    }
    if (trs.some((x) => x.status === 'received' || x.status === 'confirmed')) st = 'received';
    d.status = st;
    if (t && st === 'received' && t.status === 'delivered') { t.status = 'completed'; t.completedAt = t.completedAt ?? nowIso(); }
  }
  for (const tr of s.transfers) {
    if (tr.status === 'received' || tr.status === 'confirmed') continue;
    const t = s.tasks.find((x) => x.donationId === tr.donationId);
    if (!t || t.status === 'available') tr.status = 'matched';
    else if (t.status === 'accepted' || t.status === 'picked_up') tr.status = 'awaiting_collection';
    else tr.status = 'ready_for_pickup';
  }
}

// ---------- Aggregates ----------
export const rescuedKg = (s: State, donorId?: string) =>
  round1(
    s.transfers
      .filter((t) => t.status === 'received' || t.status === 'confirmed')
      .filter((t) => !donorId || s.donations.find((d) => d.id === t.donationId)?.donorId === donorId)
      .reduce((a, t) => {
        const d = s.donations.find((x) => x.id === t.donationId);
        return a + (d ? t.quantity * d.unitWeightKg : 0);
      }, 0),
  );
export const transferKg = (s: State, t: Transfer) => {
  const d = s.donations.find((x) => x.id === t.donationId);
  return d ? round1(t.quantity * d.unitWeightKg) : 0;
};
export const userName = (s: State, id: string | null) => s.users.find((u) => u.id === id)?.name ?? '—';
export const categories: Category[] = ['bakery', 'dairy', 'meals', 'groceries', 'produce', 'other'];
export const taskOf = (s: State, donationId: string): Task | undefined => s.tasks.find((t) => t.donationId === donationId);
