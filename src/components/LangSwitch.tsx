import { useT } from '../i18n';
import { cn } from './ui';

export function LangSwitch({ light }: { light?: boolean }) {
  const { lang, setLang } = useT();
  return (
    <div className={cn('flex h-8 items-center rounded-lg border p-0.5 text-xs font-semibold', light ? 'border-white/30' : 'border-line bg-white')} role="group" aria-label="Language">
      {(['kz', 'ru'] as const).map((l) => (
        <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} data-testid={`lang-${l}`}
          className={cn('h-7 rounded-md px-2.5 transition-colors', lang === l ? 'bg-forest text-white' : light ? 'text-white/80 hover:bg-white/10' : 'text-mute hover:text-ink')}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}
