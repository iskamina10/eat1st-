import { STRINGS } from './strings';
import type { Bilingual, Lang } from '../domain/types';

export type TKey = string;
export type TParams = Record<string, string | number | Bilingual>;

const fill = (tpl: string, params: TParams | undefined, lang: Lang) =>
  tpl.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = params?.[k];
    if (v === undefined) return `{${k}}`;
    return typeof v === 'object' ? v[lang] : String(v);
  });

/** Translate one key into one language. Falls back to Russian, then to the key itself. */
export function translate(lang: Lang, key: TKey, params?: TParams): string {
  const e = STRINGS[key];
  if (!e) return key;
  return fill(e[lang] || e.ru, params, lang);
}

/** Build a bilingual snapshot (used for stored notifications so they follow the language switcher). */
export function tl(key: TKey, params?: TParams): Bilingual {
  return { ru: translate('ru', key, params), kz: translate('kz', key, params) };
}
