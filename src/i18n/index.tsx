import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Lang } from '../domain/types';
import { translate, type TKey, type TParams } from './dict';

interface LangValue { lang: Lang; setLang: (l: Lang) => void; t: (key: TKey, params?: TParams) => string }
const Ctx = createContext<LangValue>({ lang: 'ru', setLang: () => {}, t: (k) => k });
const KEY = 'eat1st.lang';

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try { return localStorage.getItem(KEY) === 'kz' ? 'kz' : 'ru'; } catch { return 'ru'; }
  });
  const setLang = useCallback((l: Lang) => { setLangState(l); try { localStorage.setItem(KEY, l); } catch { /* ignore */ } }, []);
  useEffect(() => { document.documentElement.lang = lang === 'kz' ? 'kk' : 'ru'; }, [lang]);
  const value = useMemo<LangValue>(() => ({ lang, setLang, t: (k, p) => translate(lang, k, p) }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useT = () => useContext(Ctx);
