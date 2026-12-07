import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import { Notice, Skeleton, cn, useConfirm } from './ui';
import { LangSwitch } from './LangSwitch';
import { NotificationList, useMyNotifications } from './Notifications';
import { VerifBadge } from './status';
import { Link, useNavigate, usePath } from '../lib/router';
import { useStore } from '../domain/store';
import { useT } from '../i18n';

export interface NavItem { to: string; label: string; icon: IconName; badge?: number; exact?: boolean }

export function DashboardLayout({ nav, children }: { nav: NavItem[]; children: ReactNode }) {
  const { me, logout } = useStore();
  const { t } = useT();
  const path = usePath();
  const go = useNavigate();
  const confirm = useConfirm();
  const [drawer, setDrawer] = useState(false);
  const [bell, setBell] = useState(false);
  const [loading, setLoading] = useState(true);
  const bellRef = useRef<HTMLDivElement>(null);
  const { unread } = useMyNotifications();

  useEffect(() => { setDrawer(false); setBell(false); setLoading(true); const id = setTimeout(() => setLoading(false), 160); return () => clearTimeout(id); }, [path]);
  useEffect(() => {
    const on = (e: MouseEvent) => { if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBell(false); };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, []);

  if (!me) return null;
  const notifTo = `/${me.role}/notifications`;
  const isActive = (n: NavItem) => (n.exact ? path === n.to : path === n.to || path.startsWith(n.to + '/'));

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 p-4" aria-label="Main">
      <Link to="/" className="mb-6 px-1"><Logo /></Link>
      <div className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-mute">{t('role.' + me.role)}</div>
      {nav.map((n) => (
        <Link key={n.to} to={n.to} aria-current={isActive(n) ? 'page' : undefined}
          className={cn('flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors', isActive(n) ? 'bg-forest text-white' : 'text-ink/80 hover:bg-sage')}>
          <Icon name={n.icon} size={18} /><span className="flex-1">{n.label}</span>
          {!!n.badge && <span className={cn('rounded-full px-1.5 text-[11px]', isActive(n) ? 'bg-white/20' : 'bg-forest text-white')}>{n.badge}</span>}
        </Link>
      ))}
      <div className="mt-auto rounded-lg bg-sage/70 p-3 text-[11.5px] leading-snug text-forest">
        <div className="mb-1 flex items-center gap-1.5 font-semibold"><Icon name="info" size={14} />{t('pilot.badge')}</div>{t('pilot.note')}
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-white lg:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setDrawer(false)} />
          <aside className="fl-fade-up absolute inset-y-0 left-0 w-72 bg-white shadow-xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="rounded-md p-1.5 hover:bg-sage lg:hidden" onClick={() => setDrawer(true)} aria-label="Menu"><Icon name="menu" /></button>
          <div className="lg:hidden"><Logo /></div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <LangSwitch />
            <div className="relative" ref={bellRef}>
              <button onClick={() => setBell((v) => !v)} aria-label={t('notif.title')} data-testid="bell"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg text-ink hover:bg-sage">
                <Icon name="bell" />
                {unread > 0 && <span data-testid="unread-count" className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-forest px-1 text-[10px] font-semibold text-white">{unread}</span>}
              </button>
              {bell && (
                <div className="fl-pop absolute right-0 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-xl border border-line bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-line px-4 py-2.5"><span className="text-sm font-semibold">{t('notif.title')}</span><Link to={notifTo} className="text-xs font-medium text-moss hover:underline" onClick={() => setBell(false)}>{t('notif.viewAll')}</Link></div>
                  <div className="max-h-[60vh] overflow-y-auto"><NotificationList limit={6} onNavigate={() => setBell(false)} /></div>
                </div>
              )}
            </div>
            <div className="hidden items-center gap-2 border-l border-line pl-3 sm:flex">
              <div className="text-right leading-tight"><div className="max-w-[170px] truncate text-[13px] font-medium">{me.name}</div><div className="text-[11px] text-mute">{me.email}</div></div>
            </div>
            <button aria-label={t('nav.logout')} title={t('nav.logout')} data-testid="logout"
              onClick={async () => { if (await confirm({ title: t('nav.logout'), message: t('auth.logoutConfirm'), confirmLabel: t('nav.logout') })) { logout(); go('/'); } }}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink hover:bg-sage"><Icon name="logout" /></button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          {me.role !== 'admin' && me.verified !== 'verified' && (
            <div className="mb-5">
              <Notice tone={me.verified === 'rejected' ? 'error' : 'warn'} icon="shield" title={t('verif.banner.' + me.verified)} action={<VerifBadge s={me.verified} />}>{t('verif.bannerText.' + me.verified)}</Notice>
            </div>
          )}
          {loading ? (
            <div className="space-y-4" aria-busy="true" aria-label={t('common.loading')}>
              <Skeleton className="h-8 w-64" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
              <Skeleton className="h-64" />
            </div>
          ) : <div className="fl-fade-up">{children}</div>}
        </main>
      </div>
    </div>
  );
}
