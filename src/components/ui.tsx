import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { Icon, type IconName } from './Icon';
import { useT } from '../i18n';

export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

// ---------- Button ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-forest text-white hover:bg-forest-700 disabled:bg-forest/40 shadow-sm',
  secondary: 'bg-white text-ink border border-line hover:bg-sage/60 disabled:text-mute/60',
  ghost: 'text-forest hover:bg-sage disabled:text-mute/60',
  danger: 'bg-white text-red-700 border border-red-200 hover:bg-red-50 disabled:text-red-300',
  soft: 'bg-sage text-forest hover:bg-sage-200 disabled:text-mute/60',
};
export function Button({ variant = 'primary', size = 'md', icon, className, children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; icon?: IconName }) {
  const sz = size === 'sm' ? 'h-8 px-3 text-[13px]' : size === 'lg' ? 'h-12 px-6 text-[15px]' : 'h-10 px-4 text-sm';
  return (
    <button type="button" {...rest}
      className={cn('inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 disabled:cursor-not-allowed select-none whitespace-nowrap', sz, VARIANTS[variant], className)}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}
      {children}
    </button>
  );
}
export function ButtonLink({ href, variant = 'primary', size = 'md', icon, className, children, onClick }:
  { href: string; variant?: Variant; size?: 'sm' | 'md' | 'lg'; icon?: IconName; className?: string; children: ReactNode; onClick?: () => void }) {
  const sz = size === 'sm' ? 'h-8 px-3 text-[13px]' : size === 'lg' ? 'h-12 px-6 text-[15px]' : 'h-10 px-4 text-sm';
  return (
    <a href={href} onClick={onClick} className={cn('inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 whitespace-nowrap', sz, VARIANTS[variant], className)}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}{children}
    </a>
  );
}

// ---------- Surfaces ----------
export const Card = ({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) =>
  <div {...rest} className={cn('rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(37,43,39,0.04)]', className)}>{children}</div>;

type Tone = 'neutral' | 'green' | 'amber' | 'blue' | 'red' | 'sage';
const TONES: Record<Tone, string> = {
  neutral: 'bg-gray-100 text-gray-700', green: 'bg-emerald-50 text-emerald-800', amber: 'bg-amber-50 text-amber-800',
  blue: 'bg-sky-50 text-sky-800', red: 'bg-red-50 text-red-700', sage: 'bg-sage text-forest',
};
export const Badge = ({ tone = 'neutral', children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) =>
  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', TONES[tone])}>
    {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}{children}
  </span>;

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-mute max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ icon, label, value, hint, tone = 'sage' }: { icon: IconName; label: string; value: ReactNode; hint?: string; tone?: 'sage' | 'amber' | 'blue' }) {
  const bg = tone === 'amber' ? 'bg-amber-50 text-amber-700' : tone === 'blue' ? 'bg-sky-50 text-sky-700' : 'bg-sage text-forest';
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', bg)}><Icon name={icon} size={19} /></div>
        <div className="min-w-0">
          <div className="text-[13px] text-mute truncate">{label}</div>
          <div className="text-2xl font-semibold leading-tight tracking-tight tabular-nums">{value}</div>
        </div>
      </div>
      {hint && <div className="mt-2 text-xs text-mute">{hint}</div>}
    </Card>
  );
}

export function EmptyState({ icon = 'inbox', title, text, action }: { icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-white/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-sage text-forest"><Icon name={icon} size={22} /></div>
      <div className="font-medium text-ink">{title}</div>
      {text && <p className="mt-1 max-w-sm text-sm text-mute">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-lg bg-sage-200/70', className)} />;

export function Notice({ tone = 'info', icon, title, children, action }: { tone?: 'info' | 'warn' | 'error' | 'ok'; icon?: IconName; title?: string; children?: ReactNode; action?: ReactNode }) {
  const c = tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-900' : tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : tone === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-sage-200 bg-sage/70 text-forest';
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-lg border px-4 py-3 text-sm', c)}>
      <Icon name={icon ?? (tone === 'warn' || tone === 'error' ? 'alert' : tone === 'ok' ? 'checkCircle' : 'info')} className="mt-0.5" />
      <div className="min-w-0 flex-1">{title && <div className="font-medium">{title}</div>}{children && <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>}</div>
      {action}
    </div>
  );
}

// ---------- Form fields ----------
const inputCls = (err?: boolean) => cn('w-full rounded-lg border bg-white px-3 text-sm text-ink placeholder:text-mute/70 transition-colors focus:border-moss focus:outline-none focus:ring-2 focus:ring-moss/20 disabled:bg-gray-50', err ? 'border-red-400' : 'border-line');

export function Field({ label, error, hint, required, children, className }: { label: string; error?: string; hint?: string; required?: boolean; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">{label}{required && <span className="text-red-600"> *</span>}</label>
      {children(id)}
      {error ? <p role="alert" className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-mute">{hint}</p> : null}
    </div>
  );
}
export const Input = ({ error, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { error?: boolean }) => <input {...p} aria-invalid={error || undefined} className={cn(inputCls(error), 'h-10', className)} />;
export const Select = ({ error, className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { error?: boolean }) => <select {...p} aria-invalid={error || undefined} className={cn(inputCls(error), 'h-10 pr-8', className)}>{children}</select>;
export const Textarea = ({ error, className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { error?: boolean }) => <textarea {...p} aria-invalid={error || undefined} className={cn(inputCls(error), 'py-2', className)} />;

export function Check({ checked, onChange, children, error }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; error?: boolean }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors hover:bg-sage/50', checked ? 'border-moss/50 bg-sage/60' : error ? 'border-red-300' : 'border-line bg-white')}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-forest" />
      <span>{children}</span>
    </label>
  );
}

export function Chips<T extends string | number>({ options, value, onChange, multi, label }: { options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; multi?: boolean; label?: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={String(o.value)} type="button" aria-pressed={on}
            onClick={() => onChange(multi ? (on ? value.filter((x) => x !== o.value) : [...value, o.value]) : [o.value])}
            className={cn('h-9 rounded-full border px-3.5 text-sm transition-colors', on ? 'border-forest bg-forest text-white' : 'border-line bg-white text-ink hover:bg-sage/60')}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Modal & confirm ----------
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={cn('fl-pop max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl outline-none sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-mute hover:bg-sage"><Icon name="x" /></button>
        </div>
        <div className="px-5 py-4 text-sm">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

interface ConfirmOpts { title: string; message: ReactNode; confirmLabel?: string; tone?: 'primary' | 'danger' }
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { t } = useT();
  const [opts, setOpts] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setOpts({ ...o, resolve })), []);
  const close = (v: boolean) => { opts?.resolve(v); setOpts(null); };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal open={!!opts} onClose={() => close(false)} title={opts?.title ?? ''}
        footer={<><Button variant="secondary" onClick={() => close(false)}>{t('common.cancel')}</Button>
          <Button variant={opts?.tone === 'danger' ? 'danger' : 'primary'} onClick={() => close(true)} data-testid="confirm-yes">{opts?.confirmLabel ?? t('common.confirm')}</Button></>}>
        <div className="text-ink/90">{opts?.message}</div>
      </Modal>
    </ConfirmCtx.Provider>
  );
}

// ---------- Toasts ----------
interface ToastItem { id: number; msg: string; kind: 'ok' | 'error' | 'info' }
const ToastCtx = createContext<(msg: string, kind?: ToastItem['kind']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((msg: string, kind: ToastItem['kind'] = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { id, msg, kind }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((i) => (
          <div key={i.id} className={cn('fl-fade-up pointer-events-auto flex max-w-md items-center gap-2 rounded-lg px-4 py-2.5 text-sm text-white shadow-lg', i.kind === 'error' ? 'bg-red-700' : 'bg-forest')}>
            <Icon name={i.kind === 'error' ? 'alert' : 'checkCircle'} />{i.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Stepper ----------
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex w-full items-center">
      {steps.map((s, i) => {
        const done = i < current, now = i === current;
        return (
          <li key={s} className={cn('flex items-center', i < steps.length - 1 && 'flex-1')}>
            <div className="flex flex-col items-center gap-1" title={s}>
              <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold', done ? 'bg-forest text-white' : now ? 'border-2 border-forest bg-white text-forest' : 'border border-line bg-white text-mute')}>
                {done ? <Icon name="check" size={13} strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn('hidden max-w-[84px] text-center text-[10.5px] leading-tight sm:block', now ? 'font-medium text-ink' : 'text-mute')}>{s}</span>
            </div>
            {i < steps.length - 1 && <span className={cn('mx-1 mb-4 h-0.5 flex-1 sm:mb-5', done ? 'bg-forest' : 'bg-line')} />}
          </li>
        );
      })}
    </ol>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-sage/60 p-1" role="tablist">
      {tabs.map((tb) => (
        <button key={tb.id} role="tab" aria-selected={value === tb.id} onClick={() => onChange(tb.id)}
          className={cn('flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-colors', value === tb.id ? 'bg-white text-forest shadow-sm' : 'text-mute hover:text-ink')}>
          {tb.label}{tb.count !== undefined && <span className="rounded-full bg-sage px-1.5 text-[11px] text-forest">{tb.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const Th = ({ children, className }: { children?: ReactNode; className?: string }) => <th className={cn('px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-mute', className)}>{children}</th>;
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cn('px-4 py-3 align-middle', className)}>{children}</td>;
