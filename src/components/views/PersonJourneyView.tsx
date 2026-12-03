import {useEffect, useState} from 'react';
import {
  Award,
  Church,
  Compass,
  Search,
  UserCheck,
} from 'lucide-react';
import {STORAGE_BUCKETS} from '@/src/config/supabase.config';
import {SignedImage} from '@/src/components/ui/SignedImage';
import {useAuth} from '@/src/hooks/useAuth';
import {formatDateSpanish, formatDateTimeSpanish} from '@/src/lib/formatters';
import {supabase} from '@/src/lib/supabase';
import type {
  Graduate,
  Ministry,
  MinistryEnrollment,
  Person,
  Program,
  Visitor,
} from '@/src/types/database';

interface JourneyDetail {
  person: Person;
  visits: Visitor[];
  graduates: (Graduate & {programName: string})[];
  enrollments: (MinistryEnrollment & {ministryName: string})[];
}

export function PersonJourneyView() {
  const {permissions} = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [peopleList, setPeopleList] = useState<Person[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [detail, setDetail] = useState<JourneyDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoadingList(true);
      let query = supabase
        .from('people')
        .select('*')
        .order('full_name', {ascending: true})
        .limit(40);

      if (searchTerm.trim()) {
        query = query.ilike('full_name', `%${searchTerm.trim()}%`);
      }

      const {data} = await query;
      if (!active) return;
      const list = (data ?? []) as Person[];
      setPeopleList(list);
      setLoadingList(false);
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  useEffect(() => {
    if (!selectedPersonId) {
      setDetail(null);
      return;
    }

    let active = true;
    async function loadPersonJourney() {
      setLoadingDetail(true);
      const person = peopleList.find((p) => p.id === selectedPersonId);
      if (!person) {
        setLoadingDetail(false);
        return;
      }

      let visits: Visitor[] = [];
      if (permissions.canAccessVisitors) {
        const {data} = await supabase
          .from('visitors')
          .select('*, followups:visitor_followups(*)')
          .eq('person_id', person.id)
          .order('visit_date', {ascending: true});
        visits = (data ?? []) as Visitor[];
      }

      let graduates: (Graduate & {programName: string})[] = [];
      if (permissions.canAccessGraduates) {
        const [progRes, gradRes] = await Promise.all([
          supabase.from('programs').select('id, name'),
          supabase
            .from('graduates')
            .select('*')
            .eq('person_id', person.id)
            .order('graduation_date', {ascending: true}),
        ]);
        const progMap = new Map(
          ((progRes.data ?? []) as Pick<Program, 'id' | 'name'>[]).map((p) => [
            p.id,
            p.name,
          ])
        );
        graduates = ((gradRes.data ?? []) as Graduate[]).map((g) => ({
          ...g,
          programName: progMap.get(g.program_id) ?? 'Programa',
        }));
      }

      let enrollments: (MinistryEnrollment & {ministryName: string})[] = [];
      if (permissions.canAccessMinistries) {
        const [minRes, enrRes] = await Promise.all([
          supabase.from('ministries').select('id, name'),
          supabase
            .from('ministry_enrollments')
            .select('*')
            .eq('person_id', person.id)
            .order('start_date', {ascending: true}),
        ]);
        const minMap = new Map(
          ((minRes.data ?? []) as Pick<Ministry, 'id' | 'name'>[]).map((m) => [
            m.id,
            m.name,
          ])
        );
        enrollments = ((enrRes.data ?? []) as MinistryEnrollment[]).map(
          (e) => ({
            ...e,
            ministryName: minMap.get(e.ministry_id) ?? 'Ministerio',
          })
        );
      }

      if (!active) return;
      setDetail({person, visits, graduates, enrollments});
      setLoadingDetail(false);
    }

    loadPersonJourney();
    return () => {
      active = false;
    };
  }, [selectedPersonId, peopleList, permissions]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-navy-900">
          Recorrido General de Personas
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Consulta el historial completo de primera visita, programas de formación y ministerio.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Buscador y lista */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar persona por nombre..."
              className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
            />
          </div>

          {loadingList ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-12 rounded-xl bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : peopleList.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">
              No se encontraron personas con ese nombre.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
              {peopleList.map((person) => {
                const isSelected = person.id === selectedPersonId;
                return (
                  <li key={person.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedPersonId(person.id)}
                      className={`w-full text-left px-3.5 py-3 rounded-xl flex items-center gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-navy-900 text-white'
                          : 'hover:bg-slate-50 text-slate-900'
                      }`}
                    >
                      <SignedImage
                        bucket={STORAGE_BUCKETS.peoplePhotos}
                        path={person.photo_path}
                        alt={person.full_name}
                        fallbackLabel={person.full_name}
                        className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200/60"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate">
                          {person.full_name}
                        </p>
                        <p
                          className={`text-xs truncate ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {person.residence || person.phone || 'Registro vinculado'}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Detalle del recorrido */}
        <div className="lg:col-span-7">
          {!selectedPersonId ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
              <Compass className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-base font-semibold text-slate-800">
                Selecciona una persona
              </p>
              <p className="text-sm text-slate-500">
                Aquí verás su paso por bienvenida, programas completados e incorporación ministerial.
              </p>
            </div>
          ) : loadingDetail || !detail ? (
            <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
              <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
                <SignedImage
                  bucket={STORAGE_BUCKETS.peoplePhotos}
                  path={detail.person.photo_path}
                  alt={detail.person.full_name}
                  fallbackLabel={detail.person.full_name}
                  className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-xl font-bold text-navy-900 truncate">
                    {detail.person.full_name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {detail.person.residence || 'Sin residencia'} ·{' '}
                    <span className="font-mono">
                      {detail.person.phone || 'Sin teléfono'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Paso 1: Primera visita */}
              {permissions.canAccessVisitors && (
                <section className="space-y-2.5">
                  <h4 className="text-sm font-bold text-navy-900 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-gold-600" />
                    <span>01. Primera visita y seguimiento</span>
                  </h4>
                  {detail.visits.length === 0 ? (
                    <p className="text-xs text-slate-500 pl-6">
                      Sin registro previo en visitantes.
                    </p>
                  ) : (
                    <div className="space-y-3 pl-6">
                      {detail.visits.map((v) => (
                        <div
                          key={v.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 tabular-nums">
                              Visita: {formatDateSpanish(v.visit_date)}
                            </span>
                            <span className="text-xs text-slate-500">
                              Invitado por: {v.invited_by || 'Por cuenta propia'}
                            </span>
                          </div>
                          {(v.followups?.length ?? 0) > 0 && (
                            <ul className="space-y-1.5 pt-2 border-t border-slate-200/70">
                              {v.followups?.map((f) => (
                                <li
                                  key={f.id}
                                  className="text-xs text-slate-700"
                                >
                                  <span className="font-medium text-navy-900">
                                    {f.author_name}
                                  </span>{' '}
                                  ({formatDateTimeSpanish(f.followup_date)}):{' '}
                                  {f.note}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Paso 2: Programas completados */}
              {permissions.canAccessGraduates && (
                <section className="space-y-2.5">
                  <h4 className="text-sm font-bold text-navy-900 flex items-center gap-2">
                    <Award className="w-4 h-4 text-gold-600" />
                    <span>02. Programas de formación completados</span>
                  </h4>
                  {detail.graduates.length === 0 ? (
                    <p className="text-xs text-slate-500 pl-6">
                      Aún no tiene graduaciones registradas.
                    </p>
                  ) : (
                    <ul className="space-y-2 pl-6">
                      {detail.graduates.map((g) => (
                        <li
                          key={g.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                        >
                          <span className="font-semibold text-slate-900">
                            {g.programName}
                          </span>
                          <span className="text-xs text-slate-600 tabular-nums">
                            Graduado el {formatDateSpanish(g.graduation_date)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {/* Paso 3: Ministerios */}
              {permissions.canAccessMinistries && (
                <section className="space-y-2.5">
                  <h4 className="text-sm font-bold text-navy-900 flex items-center gap-2">
                    <Church className="w-4 h-4 text-gold-600" />
                    <span>03. Servicio e incorporación a ministerios</span>
                  </h4>
                  {detail.enrollments.length === 0 ? (
                    <p className="text-xs text-slate-500 pl-6">
                      Aún no participa en procesos de ministerio.
                    </p>
                  ) : (
                    <ul className="space-y-2 pl-6">
                      {detail.enrollments.map((e) => (
                        <li
                          key={e.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-navy-900">
                              {e.ministryName}
                            </span>
                            <span className="text-xs font-semibold text-slate-700">
                              {e.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 tabular-nums">
                            Inicio: {formatDateSpanish(e.start_date)}
                            {e.official_incorporation_date
                              ? ` · Incorporación oficial: ${formatDateSpanish(
                                  e.official_incorporation_date
                                )}`
                              : ''}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
