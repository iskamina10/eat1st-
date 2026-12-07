import { useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Logo, LogoMark } from '../components/Logo';
import { LangSwitch } from '../components/LangSwitch';
import { ButtonLink } from '../components/ui';
import { useT } from '../i18n';
import { Link } from '../lib/router';
import { useStore } from '../domain/store';

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

function HeroVisual() {
  const { t } = useT();
  const [photo, setPhoto] = useState(true);
  return (
    <div className="relative">
      <div className="relative aspect-[4/3.3] overflow-hidden rounded-3xl bg-forest">
        {photo && <img src={import.meta.env.BASE_URL + 'hero.jpg'} alt={t('landing.hero.alt')} onError={() => setPhoto(false)} className="absolute inset-0 h-full w-full object-cover" />}
        {!photo && (
          <svg viewBox="0 0 400 330" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <rect width="400" height="330" fill="#244B35" />
            <circle cx="330" cy="60" r="130" fill="#2E5A41" /><circle cx="40" cy="300" r="120" fill="#1F4230" />
            {[[70, 190], [165, 190], [260, 190], [118, 118], [213, 118], [165, 46]].map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                <rect width="86" height="68" rx="8" fill={i % 2 ? '#E8EFE7' : '#D6E2D4'} />
                <rect x="10" y="12" width="66" height="8" rx="4" fill="#416B4D" opacity=".55" />
                <circle cx="66" cy="50" r="7" fill="#244B35" /><path d="M62 50l3 3 5-6" stroke="#E8EFE7" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}

export function Landing() {
  const { t } = useT();
  const { me } = useStore();
  const steps: { icon: IconName; k: string }[] = [{ icon: 'package', k: '1' }, { icon: 'truck', k: '2' }, { icon: 'home', k: '3' }];
  const links: [string, string][] = [['about', t('nav.about')], ['how', t('nav.how')], ['mission', t('nav.impact')]];

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link to="/"><Logo /></Link>
          <nav className="ml-6 hidden items-center gap-6 md:flex" aria-label="Primary">
            {links.map(([id, label]) => <button key={id} onClick={() => scrollTo(id)} className="text-sm font-medium text-ink/75 hover:text-forest">{label}</button>)}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LangSwitch />
            {me ? <ButtonLink href={'#/' + me.role} size="sm">{t('nav.dashboard')}</ButtonLink> : <>
              <ButtonLink href="#/login" variant="ghost" size="sm" className="hidden sm:inline-flex">{t('nav.signin')}</ButtonLink>
              <ButtonLink href="#/register" size="sm">{t('nav.start')}</ButtonLink></>}
          </div>
        </div>
      </header>

      <section id="about" className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl scroll-mt-16 items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-forest sm:text-5xl">{t('landing.quote')}</h1>
          <p className="mt-5 max-w-lg text-lg text-mute">{t('landing.hero.text')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="#/register" size="lg" icon="arrowR">{t('landing.hero.cta1')}</ButtonLink>
            <ButtonLink href="#/" size="lg" variant="secondary" onClick={() => scrollTo('how')}>{t('landing.hero.cta2')}</ButtonLink>
          </div>
        </div>
        <HeroVisual />
      </section>

      <section id="how" className="scroll-mt-16 bg-white py-20">
        <div className="mx-auto grid max-w-4xl gap-10 px-4 sm:px-6 md:grid-cols-3">
          {steps.map((s) => (
            <div key={s.k} className="text-center">
              <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sage text-forest"><Icon name={s.icon} size={26} /><span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-forest text-xs font-semibold text-white">{s.k}</span></div>
              <h3 className="mt-4 text-lg font-semibold">{t(`landing.how.s${s.k}.t`)}</h3>
              <p className="mx-auto mt-1.5 max-w-[16rem] text-sm text-mute">{t(`landing.how.s${s.k}.d`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="mission" className="scroll-mt-16 bg-forest py-20 text-white">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <p className="text-xl font-medium leading-snug sm:text-2xl">{t('footer.mission')}</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3 border-t border-white/10 pt-8">
            {[2, 11, 12].map((n) => (
              <span key={n} className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1.5 pl-1.5 pr-4 text-sm"><b className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs text-forest">{n}</b>{t(`sdg.${n}.t`)}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto max-w-2xl px-4 text-center sm:px-6">
          <div className="flex justify-center"><LogoMark size={44} /></div>
          <h2 className="mt-5 text-3xl font-semibold tracking-tight">{t('landing.cta.title2')}</h2>
          <p className="mx-auto mt-3 max-w-md text-mute">{t('landing.cta.text')}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink href="#/register/volunteer" size="lg" icon="heart">{t('landing.cta.volunteer')}</ButtonLink>
            <ButtonLink href="#/register/donor" size="lg" variant="secondary" icon="package">{t('landing.cta.donor')}</ButtonLink>
            <ButtonLink href="#/register/receiver" size="lg" variant="secondary" icon="building">{t('landing.cta.receiver')}</ButtonLink>
          </div>
        </div>
      </section>

      <footer className="bg-forest-700 text-white/75">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm sm:px-6">
          <Logo light />
          <span>{t('footer.city')}</span>
          <span className="text-xs text-white/50">© Eat1st · {t('footer.pilot')}</span>
        </div>
      </footer>
    </div>
  );
}
