import type { Coord } from './types';

// Schematic grid: 100 x 70 units. 1 unit ≈ 0.22 km. Purely illustrative — not real geography.
export const KM_PER_UNIT = 0.22;
export const MAP_W = 100;
export const MAP_H = 70;

export const distanceKm = (a: Coord, b: Coord) =>
  Math.round(Math.hypot(a.x - b.x, a.y - b.y) * KM_PER_UNIT * 10) / 10;

// Illustrative district anchors used by the schematic map & registration forms.
export const DISTRICTS: { id: string; name: { ru: string; kz: string }; at: Coord }[] = [
  { id: 'center', name: { ru: 'Центр', kz: 'Орталық' }, at: { x: 48, y: 35 } },
  { id: 'maikuduk', name: { ru: 'Майкудук', kz: 'Майқұдық' }, at: { x: 22, y: 24 } },
  { id: 'southeast', name: { ru: 'Юго-Восток', kz: 'Оңтүстік-Шығыс' }, at: { x: 68, y: 52 } },
  { id: 'prishakhtinsk', name: { ru: 'Пришахтинск', kz: 'Пришахтинск' }, at: { x: 80, y: 20 } },
  { id: 'sortirovka', name: { ru: 'Сортировка', kz: 'Сортировка' }, at: { x: 33, y: 57 } },
  { id: 'oktyabr', name: { ru: 'Октябрьский р-н', kz: 'Октябрь ауданы' }, at: { x: 62, y: 28 } },
];

// ---- Real-world position of the schematic grid --------------------------------------------------
// The app's logic works on the 100 x 70 grid above. These helpers anchor that grid on the centre of
// Karaganda so it can be drawn on a real map (OpenStreetMap). Grid (50, 35) = city centre.
export const CITY_CENTER = { lat: 49.8047, lng: 73.1094 };
const KM_PER_DEG_LAT = 111.0;
const KM_PER_DEG_LNG = 111.32 * Math.cos((CITY_CENTER.lat * Math.PI) / 180);
export const toLatLng = (c: Coord) => ({
  lat: CITY_CENTER.lat - ((c.y - MAP_H / 2) * KM_PER_UNIT) / KM_PER_DEG_LAT,
  lng: CITY_CENTER.lng + ((c.x - MAP_W / 2) * KM_PER_UNIT) / KM_PER_DEG_LNG,
});
export const fromLatLng = (p: { lat: number; lng: number }): Coord => ({
  x: MAP_W / 2 + ((p.lng - CITY_CENTER.lng) * KM_PER_DEG_LNG) / KM_PER_UNIT,
  y: MAP_H / 2 - ((p.lat - CITY_CENTER.lat) * KM_PER_DEG_LAT) / KM_PER_UNIT,
});
/** Great-circle distance in km between two real positions. */
export const haversineKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};
