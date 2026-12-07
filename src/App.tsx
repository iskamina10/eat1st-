import { Component, type ReactNode } from 'react';
import { Navigate, Router, useNavigate, usePath } from './lib/router';
import { LangProvider, useT } from './i18n';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { StoreProvider, useStore } from './domain/store';
import { ConfirmProvider, ToastProvider, Button, Notice } from './components/ui';
import { Landing } from './pages/Landing';
import { ForgotPassword, Login, Onboarding, RegisterForm, ResetPassword, RoleSelect } from './pages/Auth';
import { DonorApp } from './pages/donor/Donor';
import { VolunteerApp } from './pages/volunteer/Volunteer';
import { ReceiverApp } from './pages/receiver/Receiver';
import { AdminApp } from './pages/admin/Admin';
import type { Role } from './domain/types';

function Guard({ role, children }: { role: Role; children: ReactNode }) {
  const { me } = useStore();
  if (!me) return <Navigate to="/login" />;
  if (me.role !== role) return <Navigate to={'/' + me.role} />;
  return <>{children}</>;
}

function Splash() {
  return <div className="flex min-h-screen items-center justify-center bg-canvas" role="status" aria-label="Loading"><div className="h-8 w-8 animate-spin rounded-full border-2 border-forest border-t-transparent" /></div>;
}

function ProfileMissing() {
  const { t } = useT();
  const { signOut, refreshProfile } = useAuth();
  return (
    <div className="mx-auto max-w-md px-4 py-24">
      <Notice tone="error" title={t('auth.profileMissing.title')}>{t('auth.profileMissing')}</Notice>
      <div className="mt-4 flex gap-3"><Button onClick={() => void refreshProfile()}>{t('auth.retry')}</Button><Button variant="secondary" onClick={() => void signOut()}>{t('nav.logout')}</Button></div>
    </div>
  );
}

function Routes() {
  const path = usePath();
  const { me } = useStore();
  const auth = useAuth();
  const seg = path.split('/').filter(Boolean);
  if (auth.status === 'loading') return <Splash />;
  if (auth.recovery) return <ResetPassword />;
  if (auth.status === 'in' && !auth.profile) return <ProfileMissing />;
  const needsRole = auth.status === 'in' && !!auth.profile && !auth.profile.role;
  if (seg.length === 0) return <Landing />;
  if (needsRole && ['login', 'register', 'onboarding', 'forgot', 'donor', 'volunteer', 'receiver', 'admin'].includes(seg[0])) return <Onboarding />;
  switch (seg[0]) {
    case 'login': return me ? <Navigate to={'/' + me.role} /> : <Login />;
    case 'forgot': return me ? <Navigate to={'/' + me.role} /> : <ForgotPassword />;
    case 'onboarding': return me ? <Navigate to={'/' + me.role} /> : <Navigate to="/login" />;
    case 'register':
      if (me) return <Navigate to={'/' + me.role} />;
      if (seg[1] === 'donor' || seg[1] === 'volunteer' || seg[1] === 'receiver') return <RegisterForm key={seg[1]} role={seg[1]} />;
      return <RoleSelect />;
    case 'donor': return <Guard role="donor"><DonorApp /></Guard>;
    case 'volunteer': return <Guard role="volunteer"><VolunteerApp /></Guard>;
    case 'receiver': return <Guard role="receiver"><ReceiverApp /></Guard>;
    case 'admin': return <Guard role="admin"><AdminApp /></Guard>;
    default: return <NotFound />;
  }
}

function NotFound() {
  const { t } = useT();
  const go = useNavigate();
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <div className="text-5xl font-semibold text-forest">404</div>
      <p className="mt-3 text-mute">{t('common.notFound')}</p>
      <Button className="mt-6" onClick={() => go('/')}>{t('common.home')}</Button>
    </div>
  );
}

class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="mx-auto max-w-lg px-4 py-20">
        <Notice tone="error" title="Something went wrong / Қате орын алды">{this.state.err.message}</Notice>
        <Button className="mt-4" onClick={() => { window.location.hash = '/'; window.location.reload(); }}>Reload</Button>
      </div>
    );
  }
}

export default function App() {
  return (
    <Boundary>
      <LangProvider>
        <AuthProvider>
          <StoreProvider>
            <Router>
              <ToastProvider>
                <ConfirmProvider>
                  <Routes />
                </ConfirmProvider>
              </ToastProvider>
            </Router>
          </StoreProvider>
        </AuthProvider>
      </LangProvider>
    </Boundary>
  );
}
