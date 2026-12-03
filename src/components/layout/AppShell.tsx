import {useMemo, type ReactNode} from 'react';
import {
  Award,
  Church,
  Compass,
  Home,
  LogOut,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';
import {CHURCH_CONFIG} from '@/src/config/church.config';
import {useAuth} from '@/src/hooks/useAuth';
import {ROLE_LABELS} from '@/src/types/database';

export type AppRoute =
  | 'inicio'
  | 'visitantes'
  | 'graduados'
  | 'ministerios'
  | 'recorrido'
  | 'admin';

interface NavItem {
  id: AppRoute;
  label: string;
  mobileLabel: string;
  icon: typeof Home;
  visible: boolean;
}

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: ReactNode;
}

export function AppShell({activeRoute, onNavigate, children}: AppShellProps) {
  const {profile, permissions, signOut} = useAuth();

  const navItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [
      {
        id: 'inicio',
        label: 'Inicio',
        mobileLabel: 'Inicio',
        icon: Home,
        visible: true,
      },
      {
        id: 'visitantes',
        label: 'Nuevos Visitantes',
        mobileLabel: 'Visitantes',
        icon: UserCheck,
        visible: permissions.canAccessVisitors,
      },
      {
        id: 'graduados',
        label: 'Graduados',
        mobileLabel: 'Graduados',
        icon: Award,
        visible: permissions.canAccessGraduates,
      },
      {
        id: 'ministerios',
        label: 'Ministerios',
        mobileLabel: 'Ministerios',
        icon: Church,
        visible: permissions.canAccessMinistries,
      },
      {
        id: 'recorrido',
        label: 'Recorrido',
        mobileLabel: 'Recorrido',
        icon: Compass,
        visible: permissions.canAccessJourney,
      },
      {
        id: 'admin',
        label: 'Usuarios y Roles',
        mobileLabel: 'Equipo',
        icon: Shield,
        visible: permissions.canManageUsers,
      },
    ];
    return items.filter((item) => item.visible);
  }, [permissions]);

  const currentTitle =
    navItems.find((i) => i.id === activeRoute)?.label ?? CHURCH_CONFIG.platformTitle;

  const roleLabel = profile ? ROLE_LABELS[profile.role] : '';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Barra lateral en escritorio */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-navy-900 text-white border-r border-navy-800 z-30">
        <div className="px-5 py-5 border-b border-navy-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white p-1 shrink-0 overflow-hidden">
            <img
              src={CHURCH_CONFIG.logoUrl}
              alt={CHURCH_CONFIG.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">
              {CHURCH_CONFIG.platformTitle}
            </p>
            <p className="text-xs text-slate-300 truncate">{CHURCH_CONFIG.name}</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Menú principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-gold-500 text-navy-950 font-semibold'
                    : 'text-slate-200 hover:bg-navy-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-navy-800 space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-9 h-9 rounded-full bg-navy-800 text-gold-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">
                {profile?.full_name || profile?.email}
              </p>
              <p className="text-xs text-slate-300 truncate">{roleLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={signOut}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-navy-700 text-slate-200 hover:bg-navy-800 hover:text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Cabecera compacta en móvil (< md) */}
      <header className="md:hidden sticky top-0 z-30 h-14 bg-navy-900 text-white px-4 flex items-center justify-between gap-3 border-b border-navy-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white p-0.5 shrink-0 overflow-hidden">
            <img
              src={CHURCH_CONFIG.logoUrl}
              alt={CHURCH_CONFIG.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-md"
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white truncate">{currentTitle}</h1>
          </div>
        </div>

        <button
          type="button"
          onClick={signOut}
          aria-label="Cerrar sesión"
          className="min-h-[40px] px-3 rounded-lg bg-navy-800 text-slate-100 text-xs font-medium flex items-center gap-1.5 shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Salir</span>
        </button>
      </header>

      {/* Contenido principal */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-w-0">
        {/* Cabecera en escritorio */}
        <header className="hidden md:flex items-center justify-between gap-6 h-16 px-8 bg-white border-b border-slate-200 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-lg font-bold text-navy-900 truncate">
              {currentTitle}
            </h1>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="text-sm text-slate-500 truncate">
              {CHURCH_CONFIG.name}
            </span>
          </div>
          <div className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            {profile?.full_name || profile?.email} · {roleLabel}
          </div>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-6 md:px-8 md:py-7 pb-24 md:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Barra de navegación inferior fija en móvil */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div
          className="grid items-center h-16"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, navItems.length)}, minmax(0, 1fr))`,
          }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  isActive
                    ? 'text-navy-900 font-semibold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    isActive ? 'text-gold-600' : 'text-slate-500'
                  }`}
                />
                <span className="text-[11px] leading-none truncate max-w-full">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
