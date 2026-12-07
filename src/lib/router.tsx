// Minimal hash router exposing a React-Router-like API (Link, useNavigate, Navigate, usePath).
// Hash routing keeps the app deployable on any static host with zero server config.
import { createContext, useCallback, useContext, useEffect, useState, type AnchorHTMLAttributes, type ReactNode } from 'react';

interface RouterValue { path: string; navigate: (to: string, opts?: { replace?: boolean }) => void }
const Ctx = createContext<RouterValue>({ path: '/', navigate: () => {} });

function readPath(): string {
  const h = window.location.hash.replace(/^#/, '');
  const p = h.split('?')[0];
  return p.startsWith('/') ? p : '/';
}

export function Router({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(readPath);
  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    setPath(to.split('?')[0]); // in-memory state is the source of truth
    window.scrollTo({ top: 0 });
    try {
      if (opts?.replace) window.history.replaceState(null, '', '#' + to);
      else window.history.pushState(null, '', '#' + to);
    } catch { /* sandboxed frame: ignore */ }
  }, []);
  useEffect(() => {
    const on = () => { setPath(readPath()); window.scrollTo({ top: 0 }); };
    // Intercept in-app links so routing works even where the host frame does not propagate #/paths.
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href^="#/"]') as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      navigate(a.getAttribute('href')!.slice(1));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    document.addEventListener('click', click);
    return () => { window.removeEventListener('hashchange', on); document.removeEventListener('click', click); };
  }, [navigate]);
  return <Ctx.Provider value={{ path, navigate }}>{children}</Ctx.Provider>;
}

export const usePath = () => useContext(Ctx).path;
export const useNavigate = () => useContext(Ctx).navigate;

export function Link({ to, children, ...rest }: { to: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={'#' + to} {...rest}>{children}</a>;
}

export function Navigate({ to }: { to: string }) {
  const nav = useNavigate();
  useEffect(() => { nav(to, { replace: true }); }, [to, nav]);
  return null;
}
