// Interactive slippy map on OpenStreetMap raster tiles — no map library needed.
// Drag to pan, +/- or wheel to zoom. Markers are positioned from real latitude/longitude.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { CITY_CENTER } from '../domain/geo';

export type MarkerKind = 'donation' | 'point' | 'me' | 'receiver' | 'donor';
export interface TileMarker { id: string; lat: number; lng: number; kind: MarkerKind; label?: string; dim?: boolean }
interface View { lat: number; lng: number; z: number }

const TILE = 256, MIN_Z = 9, MAX_Z = 18;
const TILE_URL = (import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png') as string;
const worldX = (lng: number, z: number) => ((lng + 180) / 360) * TILE * 2 ** z;
const worldY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z;
};
const lngOf = (x: number, z: number) => (x / (TILE * 2 ** z)) * 360 - 180;
const latOf = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / (TILE * 2 ** z)))) * 180) / Math.PI;

function fit(markers: TileMarker[], w: number, h: number): View {
  if (!markers.length) return { ...CITY_CENTER, z: 12 };
  const lats = markers.map((m) => m.lat), lngs = markers.map((m) => m.lng);
  const c = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
  for (let z = 15; z >= MIN_Z; z--) {
    const sx = Math.abs(worldX(Math.max(...lngs), z) - worldX(Math.min(...lngs), z));
    const sy = Math.abs(worldY(Math.min(...lats), z) - worldY(Math.max(...lats), z));
    if (sx < w - 120 && sy < h - 100) return { ...c, z };
  }
  return { ...c, z: MIN_Z };
}

const Dot = ({ kind, sel }: { kind: MarkerKind; sel: boolean }) => {
  const ring = sel ? 'ring-2 ring-forest ring-offset-1' : '';
  if (kind === 'point') return <span className={`block h-5 w-5 rounded-md border-2 border-white bg-forest shadow ${ring}`} />;
  if (kind === 'receiver') return <span className={`block h-4 w-4 rotate-45 rounded-[3px] border-2 border-white bg-moss shadow ${ring}`} />;
  if (kind === 'me') return <span className="relative block h-4 w-4"><i className="absolute -inset-2 rounded-full bg-[#2F6FA8]/20" /><i className="absolute inset-0 rounded-full border-2 border-white bg-[#2F6FA8] shadow" /></span>;
  return <span className={`block h-4 w-4 rounded-full border-2 border-white bg-[#C98A2B] shadow ${ring}`} />;
};

export function TileMap({ markers, route, selectedId, onSelect, height = 380, ariaLabel }: {
  markers: TileMarker[]; route?: { lat: number; lng: number }[]; selectedId?: string | null; onSelect?: (id: string) => void; height?: number; ariaLabel?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: height });
  const [view, setView] = useState<View | null>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    const el = box.current; if (!el) return;
    const measure = () => setSize({ w: el.clientWidth || 640, h: el.clientHeight || height });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, [height]);

  // first fit once there is something to show; after that the user is in control
  useEffect(() => {
    if (fitted.current && view) return;
    setView(fit(markers, size.w, size.h));
    if (markers.length) fitted.current = true;
  }, [markers, size.w, size.h, view]);

  const v = view ?? { ...CITY_CENTER, z: 12 };
  const cx = worldX(v.lng, v.z), cy = worldY(v.lat, v.z);
  const left = cx - size.w / 2, top = cy - size.h / 2;

  const tiles = useMemo(() => {
    const out: { key: string; src: string; x: number; y: number }[] = [];
    const n = 2 ** v.z;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + size.w) / TILE); tx++) {
      for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + size.h) / TILE); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        out.push({ key: `${v.z}/${tx}/${ty}`, src: TILE_URL.replace('{z}', String(v.z)).replace('{x}', String(wx)).replace('{y}', String(ty)), x: tx * TILE - left, y: ty * TILE - top });
      }
    }
    return out;
  }, [left, top, size.w, size.h, v.z]);

  const zoom = useCallback((d: number) => setView((p) => { const c = p ?? v; return { ...c, z: Math.max(MIN_Z, Math.min(MAX_Z, c.z + d)) }; }), [v]);
  const down = (e: RPointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, cx, cy }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const move = (e: RPointerEvent) => {
    const d = drag.current; if (!d) return;
    const nx = d.cx - (e.clientX - d.x), ny = d.cy - (e.clientY - d.y);
    setView({ z: v.z, lng: lngOf(nx, v.z), lat: Math.max(-80, Math.min(80, latOf(ny, v.z))) });
  };
  const up = () => { drag.current = null; };
  const wheelAt = useRef(0);
  const wheel = (e: React.WheelEvent) => { const now = Date.now(); if (now - wheelAt.current < 250) return; wheelAt.current = now; zoom(e.deltaY < 0 ? 1 : -1); };

  const pos = (lat: number, lng: number) => ({ x: worldX(lng, v.z) - left, y: worldY(lat, v.z) - top });
  const pts = route?.map((p) => pos(p.lat, p.lng));

  return (
    <div ref={box} role="application" aria-label={ariaLabel} data-testid="tilemap"
      className="relative select-none overflow-hidden bg-[#E8EEE6] [touch-action:none]" style={{ height }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
      {tiles.map((t) => (
        <img key={t.key} src={t.src} alt="" draggable={false} width={TILE} height={TILE} referrerPolicy="strict-origin-when-cross-origin"
          className="pointer-events-none absolute max-w-none" style={{ left: t.x, top: t.y, width: TILE, height: TILE }} onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
      ))}
      {pts && pts.length > 1 && (
        <svg className="pointer-events-none absolute inset-0" width={size.w} height={size.h}>
          <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#244B35" strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round" />
        </svg>
      )}
      {markers.map((m) => {
        const p = pos(m.lat, m.lng);
        if (p.x < -40 || p.y < -40 || p.x > size.w + 40 || p.y > size.h + 40) return null;
        const sel = selectedId === m.id;
        return (
          <button key={m.id} type="button" data-testid={`marker-${m.kind}`} aria-label={m.label ?? m.kind}
            onPointerDown={(e) => e.stopPropagation()} onClick={() => onSelect?.(m.id)}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center ${onSelect ? 'cursor-pointer' : 'cursor-default'}`}
            style={{ left: p.x, top: p.y, opacity: m.dim ? 0.45 : 1, zIndex: sel ? 20 : m.kind === 'me' ? 15 : 10 }}>
            {m.label && <span className="mb-1 max-w-[9rem] truncate rounded bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-ink shadow-sm">{m.label}</span>}
            <Dot kind={m.kind} sel={sel} />
          </button>
        );
      })}
      <div className="absolute right-2 top-2 z-30 flex flex-col overflow-hidden rounded-lg border border-line bg-white shadow" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Zoom in" onClick={() => zoom(1)} className="h-9 w-9 text-lg leading-none hover:bg-sage">+</button>
        <button type="button" aria-label="Zoom out" onClick={() => zoom(-1)} className="h-9 w-9 border-t border-line text-lg leading-none hover:bg-sage">−</button>
      </div>
      <div className="absolute bottom-0 right-0 z-30 bg-white/80 px-1.5 py-0.5 text-[10px] text-ink/70">
        © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline" onPointerDown={(e) => e.stopPropagation()}>OpenStreetMap</a> contributors
      </div>
    </div>
  );
}
