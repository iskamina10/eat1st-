import { cn } from './ui';
import logoUrl from '../assets/logo.png';

export function LogoMark({ size = 32 }: { size?: number; light?: boolean }) {
  return <img src={logoUrl} width={size} height={size} alt="" aria-hidden="true" className="shrink-0 rounded-[28%] object-cover" style={{ width: size, height: size }} />;
}
export function Logo({ light, className }: { light?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark light={light} />
      <span className={cn('text-[19px] font-semibold tracking-tight', light ? 'text-white' : 'text-forest')}>Eat<span className="font-normal opacity-80">1st</span></span>
    </span>
  );
}
