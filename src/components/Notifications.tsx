import { Icon, type IconName } from './Icon';
import { Button, EmptyState, cn, useConfirm } from './ui';
import { useStore } from '../domain/store';
import { clearNotifications, markAllRead, markRead } from '../domain/actions';
import { useT } from '../i18n';
import { useNavigate } from '../lib/router';
import { timeAgo } from '../lib/format';
import type { NotificationType } from '../domain/types';

const ICON: Record<NotificationType, IconName> = {
  new_donation: 'package', new_task: 'sparkle', task_accepted: 'handshake', food_picked_up: 'truck', food_delivered: 'warehouse',
  donation_matched: 'route', incoming_food: 'truck', food_received: 'checkCircle', verification: 'shield', donation_completed: 'checkCircle', task_taken: 'clock', near_org: 'pin',
};

export function useMyNotifications() {
  const { state, me } = useStore();
  const list = state.notifications.filter((n) => n.userId === me?.id);
  return { list, unread: list.filter((n) => !n.read).length };
}

export function NotificationList({ limit, onNavigate }: { limit?: number; onNavigate?: () => void }) {
  const { me, act } = useStore();
  const { t, lang } = useT();
  const nav = useNavigate();
  const { list } = useMyNotifications();
  const shown = limit ? list.slice(0, limit) : list;
  if (!shown.length) return <EmptyState icon="bell" title={t('notif.empty')} text={t('notif.emptyText')} />;
  return (
    <ul className="divide-y divide-line">
      {shown.map((n) => (
        <li key={n.id}>
          <button type="button" data-testid="notification-item"
            onClick={() => { act((s) => { markRead(s, me!.id, n.id); return { ok: true, data: undefined }; }); if (n.link) { nav(n.link); } onNavigate?.(); }}
            className={cn('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-sage/50', !n.read && 'bg-sage/40')}>
            <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', n.read ? 'bg-gray-100 text-mute' : 'bg-forest text-white')}><Icon name={ICON[n.type]} size={16} /></span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className={cn('truncate text-sm', n.read ? 'text-ink' : 'font-semibold text-ink')}>{n.title[lang]}</span>
                <span className="shrink-0 text-[11px] text-mute">{timeAgo(lang, n.createdAt, t)}</span>
              </span>
              <span className="mt-0.5 block text-[13px] leading-snug text-mute">{n.message[lang]}</span>
            </span>
            {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-forest" aria-label={t('notif.unread')} />}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function NotificationsPage() {
  const { me, act } = useStore();
  const { t } = useT();
  const confirm = useConfirm();
  const { list, unread } = useMyNotifications();
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('notif.title')}</h1>
          <p className="mt-1 text-sm text-mute">{t('notif.simulated')}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" icon="check" disabled={!unread} onClick={() => act((s) => { markAllRead(s, me!.id); return { ok: true, data: undefined }; })}>{t('notif.markAll')}</Button>
          <Button variant="danger" size="sm" icon="trash" disabled={!list.length}
            onClick={async () => { if (await confirm({ title: t('notif.clear'), message: t('notif.clearConfirm'), confirmLabel: t('notif.clear'), tone: 'danger' })) act((s) => { clearNotifications(s, me!.id); return { ok: true, data: undefined }; }); }}>{t('notif.clear')}</Button>
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-white"><NotificationList /></div>
    </div>
  );
}
