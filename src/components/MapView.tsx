// Real map of Karaganda (OpenStreetMap tiles) with the app's markers.
// Markers carry either a real position (`ll`) or a point on the app grid (`at`, converted via geo.ts).
import { toLatLng } from '../domain/geo';
import type { Coord } from '../domain/types';
import { useT } from '../i18n';
import { TileMap, type MarkerKind } from './TileMap';

export interface Marker { id: string; kind: MarkerKind; at?: Coord; ll?: { lat: number; lng: number }; label?: string; active?: boolean; dim?: boolean }

export function MapView({ markers, route, onSelect, selectedId, height = 360, legend = ['donation', 'point', 'me', 'receiver'] }: {
  markers: Marker[]; route?: Coord[]; onSelect?: (id: string) => void; selectedId?: string | null; height?: number; legend?: MarkerKind[];
}) {
  const { t } = useT();
  const tm = markers.flatMap((m) => { const ll = m.ll ?? (m.at ? toLatLng(m.at) : null); return ll ? [{ id: m.id, kind: m.kind, label: m.label, dim: m.dim, ...ll }] : []; });
  const L: Record<MarkerKind, [string, string]> = {
    donation: ['bg-[#C98A2B] rounded-full', t('map.donation')], donor: ['bg-[#C98A2B] rounded-full', t('map.donation')],
    point: ['bg-forest rounded-[3px]', t('map.point')], me: ['bg-[#2F6FA8] rounded-full', t('map.me')], receiver: ['bg-moss rotate-45', t('map.receiver')],
  };
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white">
      <TileMap markers={tm} route={route?.map(toLatLng)} selectedId={selectedId} onSelect={onSelect} height={height} ariaLabel={t('map.aria')} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-white px-3 py-2 text-[11.5px] text-mute">
        {legend.map((k) => <span key={k} className="flex items-center gap-1.5"><i className={`inline-block h-2.5 w-2.5 ${L[k][0]}`} />{L[k][1]}</span>)}
        <span className="ml-auto">{t('map.disclaimer')}</span>
      </div>
    </div>
  );
}
