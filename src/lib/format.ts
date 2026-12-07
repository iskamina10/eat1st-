import type { Lang } from '../domain/types';
const LOC: Record<Lang, string> = { ru: 'ru-RU', kz: 'kk-KZ' };
export const fmtDate = (lang: Lang, iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString(LOC[lang], { day: 'numeric', month: 'short' });
export const fmtTime = (lang: Lang, iso: string) => new Date(iso).toLocaleTimeString(LOC[lang], { hour: '2-digit', minute: '2-digit' });
export const fmtDateTime = (lang: Lang, iso: string) => `${fmtDate(lang, iso)}, ${fmtTime(lang, iso)}`;
export const fmtNum = (lang: Lang, n: number) => n.toLocaleString(LOC[lang], { maximumFractionDigits: 1 });
export function fmtWindow(lang: Lang, from: string, to: string) {
  return `${fmtDate(lang, from)}, ${fmtTime(lang, from)}–${fmtTime(lang, to)}`;
}
export function timeAgo(lang: Lang, iso: string, t: (k: string, p?: Record<string, string | number>) => string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return t('time.now');
  if (m < 60) return t('time.min', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return t('time.hour', { n: h });
  const d = Math.round(h / 24);
  if (d < 7) return t('time.day', { n: d });
  return fmtDate(lang, iso);
}
export function fileToDataUrl(file: File, max = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('read'));
    r.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('img'));
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.72)); // compressed to keep localStorage small
      };
      img.src = String(r.result);
    };
    r.readAsDataURL(file);
  });
}
