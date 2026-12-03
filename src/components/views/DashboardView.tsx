import {useEffect, useState} from 'react';
import {
  ArrowRight,
  Award,
  Church,
  Clock,
  PhoneCall,
  UserCheck,
} from 'lucide-react';
import type {AppRoute} from '@/src/components/layout/AppShell';
import {CHURCH_CONFIG} from '@/src/config/church.config';
import {useAuth} from '@/src/hooks/useAuth';
import {formatDateSpanish} from '@/src/lib/formatters';
import {supabase} from '@/src/lib/supabase';
import type {
  Graduate,
  Ministry,
  MinistryEnrollment,
  Program,
  Visitor,
} from '@/src/types/database';

interface DashboardViewProps {
  onNavigate: (route: AppRoute) => void;
}

interface DashboardStats {
  visitorsThisMonth: number;
  pendingContactCount: number;
  recentGraduatesCount: number;
  activeMinistryProcesses: number;
}

export function DashboardView({onNavigate}: DashboardViewProps) {
  const {profile, permissions} = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats>({
    visitorsThisMonth: 0,
    pendingContactCount: 0,
    recentGraduatesCount: 0,
    activeMinistryProcesses: 0,
  });

  const [pendingVisitors, setPendingVisitors] = useState<Visitor[]>([]);
  const [recentGraduates, setRecentGraduates] = useState<
    (Graduate & {programName?: string})[]
  >([]);
  const [activeEnrollments, setActiveEnrollments] = useState<
    (MinistryEnrollment & {ministryName?: string})[]
  >([]);

  useEffect(() => {
    let mounted = true;

    async function loadDashboard() {
      setLoading(true);
      const now = new Date();
      const monthStart = `${now.getFullYear()}-${String(
        now.getMonth() + 1
      ).padStart(2, '0')}-01`;

      let visitorsThisMonth = 0;
      let pendingContactCount = 0;
      let nextPendingVisitors: Visitor[] = [];

      if (permissions.canAccessVisitors) {
        const {data: visData} = await supabase
          .from('visitors')
          .select('*, followups:visitor_followups(id)')
          .order('visit_date', {ascending: false});

        const allVis = (visData ?? []) as Visitor[];
        visitorsThisMonth = allVis.filter(
          (v) => v.visit_date >= monthStart
        ).length;
        const pending = allVis.filter(
          (v) => v.wants_contact && (v.followups?.length ?? 0) === 0
        );
        pendingContactCount = pending.length;
        nextPendingVisitors = pending.slice(0, 5);
      }

      let recentGraduatesCount = 0;
      let nextRecentGraduates: (Graduate & {programName?: string})[] = [];

      if (permissions.canAccessGraduates) {
        const [progRes, gradRes] = await Promise.all([
          supabase.from('programs').select('id, name'),
          supabase
            .from('graduates')
            .select('*')
            .order('graduation_date', {ascending: false})
            .limit(12),
        ]);

        const progMap = new Map(
          ((progRes.data ?? []) as Pick<Program, 'id' | 'name'>[]).map((p) => [
            p.id,
            p.name,
          ])
        );
        const grads = ((gradRes.data ?? []) as Graduate[]).map((g) => ({
          ...g,
          programName: progMap.get(g.program_id) ?? 'Programa',
        }));

        const sixtyDaysAgo = new Date();
        sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);
        const cutoff = sixtyDaysAgo.toISOString().slice(0, 10);

        recentGraduatesCount = grads.filter(
          (g) => g.graduation_date >= cutoff
        ).length;
        nextRecentGraduates = grads.slice(0, 5);
      }

      let activeMinistryProcesses = 0;
      let nextActiveEnrollments: (MinistryEnrollment & {
        ministryName?: string;
      })[] = [];

      if (permissions.canAccessMinistries) {
        const [minRes, enrRes] = await Promise.all([
          supabase.from('ministries').select('id, name'),
          supabase
            .from('ministry_enrollments')
            .select('*')
            .eq('status', 'En proceso')
            .order('start_date', {ascending: false})
            .limit(20),
        ]);

        const minMap = new Map(
          ((minRes.data ?? []) as Pick<Ministry, 'id' | 'name'>[]).map((m) => [
            m.id,
            m.name,
          ])
        );
        const enrs = ((enrRes.data ?? []) as MinistryEnrollment[]).map((e) => ({
          ...e,
          ministryName: minMap.get(e.ministry_id) ?? 'Ministerio',
        }));

        activeMinistryProcesses = enrs.length;
        nextActiveEnrollments = enrs.slice(0, 5);
      }

      if (!mounted) return;
      setStats({
        visitorsThisMonth,
        pendingContactCount,
        recentGraduatesCount,
        activeMinistryProcesses,
      });
      setPendingVisitors(nextPendingVisitors);
      setRecentGraduates(nextRecentGraduates);
      setActiveEnrollments(nextActiveEnrollments);
      setLoading(false);
    }

    loadDashboard();
    return () => {
      mounted = false;
    };
  }, [permissions]);

  return (
    <div className="space-y-6">
      {/* Bienvenida */}
      <section className="bg-navy-900 text-white rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-gold-400">
            {CHURCH_CONFIG.name}
          </p>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
            Bienvenido, {profile?.full_name || 'Líder'}
          </h2>
          <p className="text-sm text-slate-300">
            Resumen operativo de integración, formación y servicio ministerial.
          </p>
        </div>

        {permissions.canAccessVisitors && (
          <button
            type="button"
            onClick={() => onNavigate('visitantes')}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-navy-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <UserCheck className="w-4 h-4" />
            <span>Ir a visitantes</span>
          </button>
        )}
      </section>

      {/* Tarjetas de resumen por rol */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {permissions.canAccessVisitors && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('visitantes')}
                className="text-left bg-white rounded-2xl border border-slate-200 p-5 hover:border-navy-700/40 transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold">
                    Visitantes del mes
                  </span>
                  <UserCheck className="w-4 h-4 text-navy-800" />
                </div>
                <p className="text-3xl font-bold text-navy-900 tabular-nums">
                  {stats.visitorsThisMonth}
                </p>
                <p className="text-xs text-slate-500">
                  Registrados en el mes actual
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('visitantes')}
                className="text-left bg-white rounded-2xl border border-slate-200 p-5 hover:border-amber-400 transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold">
                    Pendientes de contacto
                  </span>
                  <PhoneCall className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-3xl font-bold text-amber-700 tabular-nums">
                  {stats.pendingContactCount}
                </p>
                <p className="text-xs text-slate-500">
                  Solicitan contacto sin seguimiento aún
                </p>
              </button>
            </>
          )}

          {permissions.canAccessGraduates && (
            <button
              type="button"
              onClick={() => onNavigate('graduados')}
              className="text-left bg-white rounded-2xl border border-slate-200 p-5 hover:border-navy-700/40 transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">
                  Graduados recientes
                </span>
                <Award className="w-4 h-4 text-gold-600" />
              </div>
              <p className="text-3xl font-bold text-navy-900 tabular-nums">
                {stats.recentGraduatesCount}
              </p>
              <p className="text-xs text-slate-500">Últimos 60 días</p>
            </button>
          )}

          {permissions.canAccessMinistries && (
            <button
              type="button"
              onClick={() => onNavigate('ministerios')}
              className="text-left bg-white rounded-2xl border border-slate-200 p-5 hover:border-navy-700/40 transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold">
                  Procesos en ministerio
                </span>
                <Church className="w-4 h-4 text-navy-800" />
              </div>
              <p className="text-3xl font-bold text-navy-900 tabular-nums">
                {stats.activeMinistryProcesses}
              </p>
              <p className="text-xs text-slate-500">
                En proceso de incorporación
              </p>
            </button>
          )}
        </div>
      )}

      {/* Listas recientes por permiso */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {permissions.canAccessVisitors && (
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Visitantes pendientes de contacto
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('visitantes')}
                className="text-xs font-semibold text-navy-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Ver todos</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {pendingVisitors.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                No hay visitantes pendientes de seguimiento.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {pendingVisitors.map((v) => (
                  <li
                    key={v.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {v.full_name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        Visita: {formatDateSpanish(v.visit_date)} ·{' '}
                        {v.phone || 'Sin teléfono'}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-amber-700 shrink-0">
                      Pendiente
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {permissions.canAccessGraduates && (
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Graduados recientes
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('graduados')}
                className="text-xs font-semibold text-navy-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Ver programas</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {recentGraduates.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                Aún no hay graduados registrados.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentGraduates.map((g) => (
                  <li
                    key={g.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {g.full_name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {g.programName}
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums shrink-0">
                      {formatDateSpanish(g.graduation_date)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {permissions.canAccessMinistries && (
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Procesos de ministerio en curso
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('ministerios')}
                className="text-xs font-semibold text-navy-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Ir a ministerios</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {activeEnrollments.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                No hay procesos activos en este momento.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activeEnrollments.map((e) => (
                  <li
                    key={e.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {e.full_name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {e.ministryName} · Inicio {formatDateSpanish(e.start_date)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-navy-800 shrink-0">
                      <Clock className="w-3.5 h-3.5 text-gold-600" />
                      <span>En proceso</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
