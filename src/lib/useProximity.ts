// "You are near an organisation" alerts for volunteers.
// Uses the browser Geolocation API and the Notification API. It works while the site is open (a tab, or the
// installed app). Delivering a push while the site is CLOSED needs a server (Web Push) and is not part of this stage.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../domain/store';
import { useT } from '../i18n';
import { haversineKm, toLatLng } from '../domain/geo';
import { notify } from '../domain/logic';
import type { DirectoryOrg } from '../domain/types';

export type Radius = 0.5 | 1 | 2;
export interface NearbyOrg { org: DirectoryOrg; km: number }
type Perm = 'unsupported' | 'default' | 'granted' | 'denied';
type Geo = 'off' | 'watching' | 'denied' | 'unavailable';
const COOLDOWN_MS = 3 * 3600e3;
const BASE = import.meta.env.BASE_URL;

const readJson = <T,>(k: string, d: T): T => { try { const r = localStorage.getItem(k); return r ? (JSON.parse(r) as T) : d; } catch { return d; } };
const writeJson = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

async function showSystemNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.showNotification(title, { body, tag, icon: BASE + 'logo.png', data: { url: location.href } }); return true; }
  } catch { /* fall through */ }
  try { new Notification(title, { body, tag, icon: BASE + 'logo.png' }); return true; } catch { return false; }
}

export function useProximity() {
  const { state, me, act } = useStore();
  const { t, lang } = useT();
  const uid = me?.id ?? 'anon';
  const cfgKey = `eat1st.prox.${uid}`, seenKey = `eat1st.prox.seen.${uid}`;
  const [cfg, setCfg] = useState<{ enabled: boolean; radius: Radius }>(() => readJson(cfgKey, { enabled: false, radius: 1 as Radius }));
  const [perm, setPerm] = useState<Perm>(typeof Notification === 'undefined' ? 'unsupported' : (Notification.permission as Perm));
  const [geo, setGeo] = useState<Geo>('off');
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const orgs = state.orgDirectory;
  const latest = useRef({ orgs, radius: cfg.radius, lang, t });
  latest.current = { orgs, radius: cfg.radius, lang, t };

  const nearby: NearbyOrg[] = useMemo(() => {
    if (!pos) return [];
    return orgs.map((org) => ({ org, km: haversineKm(pos, toLatLng(org.location)) })).sort((a, b) => a.km - b.km);
  }, [pos, orgs]);

  const alert = useCallback(async (org: DirectoryOrg, km: number, tag: string) => {
    const L = latest.current;
    const km1 = (Math.round(km * 10) / 10).toString();
    act((s) => { notify(s, uid, 'near_org', 'n.nearOrg', { org: org.name, km: km1 }, '/volunteer/nearby'); return { ok: true, data: undefined }; });
    await showSystemNotification(L.t('prox.push.title'), L.t('prox.push.body', { org: org.name, km: km1 }), tag);
  }, [act, uid]);

  // watch position while enabled
  useEffect(() => {
    if (!cfg.enabled) { setGeo('off'); return; }
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setGeo('unavailable'); return; }
    setGeo('watching');
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        setPos(here);
        const seen = readJson<Record<string, number>>(seenKey, {});
        let changed = false;
        for (const org of latest.current.orgs) {
          const km = haversineKm(here, toLatLng(org.location));
          if (km <= latest.current.radius && Date.now() - (seen[org.id] ?? 0) > COOLDOWN_MS) {
            seen[org.id] = Date.now(); changed = true;
            void alert(org, km, 'near-' + org.id);
          }
        }
        if (changed) writeJson(seenKey, seen);
      },
      (err) => setGeo(err.code === 1 ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [cfg.enabled, seenKey, alert]);

  const save = (next: { enabled: boolean; radius: Radius }) => { setCfg(next); writeJson(cfgKey, next); };
  const enable = useCallback(async () => {
    try { navigator.serviceWorker?.register(BASE + 'sw.js').catch(() => {}); } catch { /* optional */ }
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') setPerm((await Notification.requestPermission()) as Perm);
    else if (typeof Notification !== 'undefined') setPerm(Notification.permission as Perm);
    save({ ...cfg, enabled: true });
  }, [cfg]); // eslint-disable-line react-hooks/exhaustive-deps
  const disable = useCallback(() => save({ ...cfg, enabled: false }), [cfg]); // eslint-disable-line react-hooks/exhaustive-deps
  const setRadius = useCallback((radius: Radius) => { try { localStorage.removeItem(seenKey); } catch { /* ignore */ } save({ ...cfg, radius }); }, [cfg, seenKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const sendTest = useCallback(async () => {
    const first = orgs[0];
    await alert(first ?? { id: 'test', name: t('prox.test.org'), type: 'other', address: '', location: { x: 50, y: 35 }, needCategories: [] }, 0.4, 'near-test');
  }, [alert, orgs, t]);

  return { cfg, perm, geo, pos, nearby, enable, disable, setRadius, sendTest, orgs };
}
