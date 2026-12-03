import {useCallback, useEffect, useState} from 'react';
import {AlertTriangle, LogOut} from 'lucide-react';
import {LoginView} from '@/src/components/auth/LoginView';
import {AppShell, type AppRoute} from '@/src/components/layout/AppShell';
import {AdminUsersView} from '@/src/components/views/AdminUsersView';
import {DashboardView} from '@/src/components/views/DashboardView';
import {GraduatesView} from '@/src/components/views/GraduatesView';
import {MinistriesView} from '@/src/components/views/MinistriesView';
import {PersonJourneyView} from '@/src/components/views/PersonJourneyView';
import {VisitorsView} from '@/src/components/views/VisitorsView';
import {CHURCH_CONFIG} from '@/src/config/church.config';
import {AuthProvider, useAuth} from '@/src/hooks/useAuth';

const VALID_ROUTES: AppRoute[] = [
  'inicio',
  'visitantes',
  'graduados',
  'ministerios',
  'recorrido',
  'admin',
];

function parseHashRoute(): AppRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as AppRoute;
  return VALID_ROUTES.includes(raw) ? raw : 'inicio';
}

function AuthenticatedApp() {
  const {loading, session, profile, permissions, authError, signOut} = useAuth();
  const [route, setRoute] = useState<AppRoute>(parseHashRoute);

  const navigate = useCallback((nextRoute: AppRoute) => {
    window.location.hash = `#/${nextRoute}`;
    setRoute(nextRoute);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Redirigir automáticamente si la ruta actual no está permitida para el rol
  useEffect(() => {
    if (!profile || !profile.is_active) return;
    if (route === 'visitantes' && !permissions.canAccessVisitors) {
      navigate('inicio');
    } else if (route === 'graduados' && !permissions.canAccessGraduates) {
      navigate('inicio');
    } else if (route === 'ministerios' && !permissions.canAccessMinistries) {
      navigate('inicio');
    } else if (route === 'recorrido' && !permissions.canAccessJourney) {
      navigate('inicio');
    } else if (route === 'admin' && !permissions.canManageUsers) {
      navigate('inicio');
    }
  }, [route, profile, permissions, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 p-6">
        <div className="w-12 h-12 rounded-2xl border-2 border-navy-900 border-t-gold-500 animate-spin" />
        <p className="text-sm font-medium text-slate-600">
          Verificando sesión en {CHURCH_CONFIG.platformTitle}...
        </p>
      </div>
    );
  }

  if (!session) {
    return <LoginView />;
  }

  // Usuario autenticado pero sin perfil activo o rol pendiente
  if (!profile || !profile.is_active || profile.role === 'pendiente') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-navy-900">
              Cuenta pendiente de activación
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {authError ||
                'Tu cuenta ha iniciado sesión correctamente, pero aún no tiene un rol activo asignado. Solicita al administrador que active tu perfil.'}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full min-h-[46px] rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppShell activeRoute={route} onNavigate={navigate}>
      {route === 'inicio' && <DashboardView onNavigate={navigate} />}
      {route === 'visitantes' && permissions.canAccessVisitors && (
        <VisitorsView />
      )}
      {route === 'graduados' && permissions.canAccessGraduates && (
        <GraduatesView />
      )}
      {route === 'ministerios' && permissions.canAccessMinistries && (
        <MinistriesView />
      )}
      {route === 'recorrido' && permissions.canAccessJourney && (
        <PersonJourneyView />
      )}
      {route === 'admin' && permissions.canManageUsers && <AdminUsersView />}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}
