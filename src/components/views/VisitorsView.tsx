import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  Edit3,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {useAuth} from '@/src/hooks/useAuth';
import {
  buildTelUrl,
  buildWhatsAppUrl,
  formatDateSpanish,
  formatDateTimeSpanish,
  getTodayIsoDate,
} from '@/src/lib/formatters';
import {supabase} from '@/src/lib/supabase';
import type {Visitor, VisitorFollowup} from '@/src/types/database';

interface VisitorFormState {
  id?: string;
  person_id?: string;
  full_name: string;
  residence: string;
  phone: string;
  visit_date: string;
  invited_by: string;
  wants_contact: boolean;
  data_authorized: boolean;
  authorization_date: string;
  initial_note: string;
}

const EMPTY_FORM = (): VisitorFormState => ({
  full_name: '',
  residence: '',
  phone: '',
  visit_date: getTodayIsoDate(),
  invited_by: '',
  wants_contact: true,
  data_authorized: false,
  authorization_date: getTodayIsoDate(),
  initial_note: '',
});

export function VisitorsView() {
  const {user, profile, permissions} = useAuth();
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [contactFilter, setContactFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [onlyPendingFollowup, setOnlyPendingFollowup] = useState(false);

  // Modal de formulario
  const [formOpen, setFormOpen] = useState(false);
  const [formState, setFormState] = useState<VisitorFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Panel de seguimientos
  const [followupVisitor, setFollowupVisitor] = useState<Visitor | null>(null);
  const [newNote, setNewNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const loadVisitors = useCallback(async () => {
    setLoading(true);
    setError(null);

    const {data, error: fetchError} = await supabase
      .from('visitors')
      .select(
        `
        *,
        followups:visitor_followups(*)
      `
      )
      .order('visit_date', {ascending: false})
      .order('created_at', {ascending: false});

    if (fetchError) {
      setError('No se pudo cargar la lista de visitantes. Verifica tu conexión.');
      setLoading(false);
      return;
    }

    const normalized = ((data ?? []) as Visitor[]).map((v) => ({
      ...v,
      followups: [...(v.followups ?? [])].sort(
        (a, b) =>
          new Date(b.followup_date).getTime() -
          new Date(a.followup_date).getTime()
      ),
    }));

    setVisitors(normalized);
    setFollowupVisitor((current) =>
      current ? normalized.find((v) => v.id === current.id) ?? null : null
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    loadVisitors();
  }, [loadVisitors]);

  const filteredVisitors = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return visitors.filter((visitor) => {
      if (query && !visitor.full_name.toLowerCase().includes(query)) {
        return false;
      }
      if (dateFilter && visitor.visit_date !== dateFilter) {
        return false;
      }
      if (contactFilter === 'yes' && !visitor.wants_contact) {
        return false;
      }
      if (contactFilter === 'no' && visitor.wants_contact) {
        return false;
      }
      if (onlyPendingFollowup) {
        const hasFollowups = (visitor.followups?.length ?? 0) > 0;
        if (!visitor.wants_contact || hasFollowups) {
          return false;
        }
      }
      return true;
    });
  }, [visitors, searchTerm, dateFilter, contactFilter, onlyPendingFollowup]);

  const pendingCount = useMemo(
    () =>
      visitors.filter(
        (v) => v.wants_contact && (v.followups?.length ?? 0) === 0
      ).length,
    [visitors]
  );

  const openCreateModal = () => {
    setFormState(EMPTY_FORM());
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (visitor: Visitor) => {
    setFormState({
      id: visitor.id,
      person_id: visitor.person_id,
      full_name: visitor.full_name,
      residence: visitor.residence,
      phone: visitor.phone,
      visit_date: visitor.visit_date,
      invited_by: visitor.invited_by,
      wants_contact: visitor.wants_contact,
      data_authorized: visitor.data_authorized,
      authorization_date: visitor.authorization_date,
      initial_note: '',
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveVisitor = async (e: FormEvent) => {
    e.preventDefault();
    if (!formState.full_name.trim()) {
      setFormError('El nombre completo es obligatorio.');
      return;
    }
    if (!formState.data_authorized) {
      setFormError(
        'Debes confirmar que la persona autorizó el registro de sus datos.'
      );
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const authDate = formState.authorization_date || getTodayIsoDate();

      if (formState.id && formState.person_id) {
        await supabase
          .from('people')
          .update({
            full_name: formState.full_name.trim(),
            phone: formState.phone.trim() || null,
            residence: formState.residence.trim() || null,
            data_authorized: true,
            authorization_date: authDate,
          })
          .eq('id', formState.person_id);

        const {error: updateErr} = await supabase
          .from('visitors')
          .update({
            full_name: formState.full_name.trim(),
            residence: formState.residence.trim(),
            phone: formState.phone.trim(),
            visit_date: formState.visit_date,
            invited_by: formState.invited_by.trim(),
            wants_contact: formState.wants_contact,
            data_authorized: true,
            authorization_date: authDate,
          })
          .eq('id', formState.id);

        if (updateErr) throw updateErr;
      } else {
        const {data: personData, error: personErr} = await supabase
          .from('people')
          .insert({
            full_name: formState.full_name.trim(),
            phone: formState.phone.trim() || null,
            residence: formState.residence.trim() || null,
            data_authorized: true,
            authorization_date: authDate,
          })
          .select('id')
          .single();

        if (personErr || !personData) throw personErr;

        const {data: visitorData, error: insertErr} = await supabase
          .from('visitors')
          .insert({
            person_id: personData.id,
            full_name: formState.full_name.trim(),
            residence: formState.residence.trim(),
            phone: formState.phone.trim(),
            visit_date: formState.visit_date,
            invited_by: formState.invited_by.trim(),
            wants_contact: formState.wants_contact,
            data_authorized: true,
            authorization_date: authDate,
          })
          .select('id')
          .single();

        if (insertErr || !visitorData) throw insertErr;

        if (formState.initial_note.trim()) {
          await supabase.from('visitor_followups').insert({
            visitor_id: visitorData.id,
            note: formState.initial_note.trim(),
            author_name: profile?.full_name || profile?.email || 'Líder',
          });
        }
      }

      setFormOpen(false);
      await loadVisitors();
    } catch {
      setFormError(
        'Ocurrió un error al guardar el visitante. Revisa los datos e intenta nuevamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVisitor = async (visitor: Visitor) => {
    if (
      !window.confirm(
        `¿Eliminar el registro de visita de "${visitor.full_name}"? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }

    const {error: delError} = await supabase
      .from('visitors')
      .delete()
      .eq('id', visitor.id);

    if (delError) {
      setError('No se pudo eliminar el registro.');
      return;
    }
    await loadVisitors();
  };

  const handleAddFollowup = async (e: FormEvent) => {
    e.preventDefault();
    if (!followupVisitor || !newNote.trim()) return;
    setSavingNote(true);

    const {error: noteErr} = await supabase.from('visitor_followups').insert({
      visitor_id: followupVisitor.id,
      note: newNote.trim(),
      author_name: profile?.full_name || profile?.email || 'Líder',
    });

    if (!noteErr) {
      setNewNote('');
      await loadVisitors();
    }
    setSavingNote(false);
  };

  const handleDeleteFollowup = async (followup: VisitorFollowup) => {
    const {error: delErr} = await supabase
      .from('visitor_followups')
      .delete()
      .eq('id', followup.id);
    if (!delErr) {
      await loadVisitors();
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y botón principal */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-900">
            Registro de Nuevos Visitantes
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {visitors.length} visitantes registrados ·{' '}
            <span className="font-medium text-amber-700 tabular-nums">
              {pendingCount} pendientes de seguimiento
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[48px] px-5 py-3 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
        >
          <UserPlus className="w-5 h-5 text-gold-400" />
          <span>Registrar visitante</span>
        </button>
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nombre..."
              className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
            />
          </div>

          <div className="relative">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filtrar por fecha de visita"
              className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
            />
          </div>

          <select
            value={contactFilter}
            onChange={(e) =>
              setContactFilter(e.target.value as 'all' | 'yes' | 'no')
            }
            aria-label="Filtrar por deseo de contacto"
            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
          >
            <option value="all">Contacto: Todos</option>
            <option value="yes">Desea ser contactado: Sí</option>
            <option value="no">Desea ser contactado: No</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyPendingFollowup((prev) => !prev)}
            className={`h-11 px-4 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              onlyPendingFollowup
                ? 'bg-gold-500 border-gold-600 text-navy-950 font-semibold'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ClipboardList className="w-4 h-4 shrink-0" />
            <span className="truncate">Pendientes de seguimiento</span>
          </button>
        </div>

        {(searchTerm || dateFilter || contactFilter !== 'all' || onlyPendingFollowup) && (
          <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
            <span className="tabular-nums">
              Mostrando {filteredVisitors.length} de {visitors.length} registros
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setDateFilter('');
                setContactFilter('all');
                setOnlyPendingFollowup(false);
              }}
              className="text-navy-800 font-medium hover:underline cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Estado de carga o vacío */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : filteredVisitors.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <UserPlus className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-semibold text-slate-800">
              No hay visitantes con los filtros actuales
            </p>
            <p className="text-sm text-slate-500">
              Registra una nueva visita o ajusta los criterios de búsqueda.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 transition-colors cursor-pointer"
          >
            Registrar primer visitante
          </button>
        </div>
      ) : (
        <>
          {/* Vista de tabla en escritorio */}
          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-4">Visitante</th>
                  <th className="py-3.5 px-4">Teléfono y contacto</th>
                  <th className="py-3.5 px-4">Visita e invitación</th>
                  <th className="py-3.5 px-4">Seguimiento</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredVisitors.map((visitor) => {
                  const waUrl = buildWhatsAppUrl(visitor.phone);
                  const telUrl = buildTelUrl(visitor.phone);
                  const followupCount = visitor.followups?.length ?? 0;
                  const isPending = visitor.wants_contact && followupCount === 0;
                  const canDelete =
                    permissions.isAdmin || visitor.created_by === user?.id;

                  return (
                    <tr
                      key={visitor.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-semibold text-slate-900">
                          {visitor.full_name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {visitor.residence || 'Residencia sin especificar'}
                        </p>
                        <p className="text-xs text-emerald-700 mt-1 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Autorizado ({formatDateSpanish(visitor.authorization_date)})
                          </span>
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs text-slate-800 tabular-nums">
                            {visitor.phone || 'Sin teléfono'}
                          </span>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Abrir WhatsApp"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                          {telUrl && (
                            <a
                              href={telUrl}
                              title="Llamar por teléfono"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 text-xs font-medium transition-colors"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>Llamar</span>
                            </a>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1.5">
                          ¿Desea contacto?:{' '}
                          <strong
                            className={
                              visitor.wants_contact
                                ? 'text-navy-900'
                                : 'text-slate-600'
                            }
                          >
                            {visitor.wants_contact ? 'Sí' : 'No'}
                          </strong>
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="text-slate-800 tabular-nums font-medium">
                          {formatDateSpanish(visitor.visit_date)}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Invitado por: {visitor.invited_by || 'Llegó por cuenta propia'}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => setFollowupVisitor(visitor)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            isPending
                              ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <ClipboardList className="w-3.5 h-3.5" />
                          <span>
                            {isPending
                              ? 'Pendiente (agregar nota)'
                              : `${followupCount} ${
                                  followupCount === 1 ? 'nota' : 'notas'
                                }`}
                          </span>
                        </button>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(visitor)}
                            aria-label={`Editar a ${visitor.full_name}`}
                            className="p-2 rounded-lg text-slate-600 hover:text-navy-900 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteVisitor(visitor)}
                              aria-label={`Eliminar a ${visitor.full_name}`}
                              className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Vista en tarjetas para celular y tablet */}
          <div className="lg:hidden space-y-3">
            {filteredVisitors.map((visitor) => {
              const waUrl = buildWhatsAppUrl(visitor.phone);
              const telUrl = buildTelUrl(visitor.phone);
              const followupCount = visitor.followups?.length ?? 0;
              const isPending = visitor.wants_contact && followupCount === 0;
              const canDelete =
                permissions.isAdmin || visitor.created_by === user?.id;

              return (
                <article
                  key={visitor.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {visitor.full_name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Visita: {formatDateSpanish(visitor.visit_date)} ·{' '}
                        {visitor.residence || 'Sin residencia'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(visitor)}
                        aria-label={`Editar a ${visitor.full_name}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteVisitor(visitor)}
                          aria-label={`Eliminar a ${visitor.full_name}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <p>
                      Invitado por:{' '}
                      <span className="text-slate-900 font-medium">
                        {visitor.invited_by || 'Llegó por cuenta propia'}
                      </span>
                    </p>
                    <p>
                      ¿Desea contacto?:{' '}
                      <span className="font-semibold text-slate-900">
                        {visitor.wants_contact ? 'Sí' : 'No'}
                      </span>
                      {' · '}
                      <span className="text-emerald-700">
                        Datos autorizados ({formatDateSpanish(visitor.authorization_date)})
                      </span>
                    </p>
                  </div>

                  {/* Botones grandes para usar con el pulgar */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>WhatsApp</span>
                      </a>
                    ) : (
                      <div className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-slate-400 text-xs flex items-center justify-center">
                        Sin teléfono
                      </div>
                    )}

                    {telUrl ? (
                      <a
                        href={telUrl}
                        className="min-h-[44px] px-3 rounded-xl bg-navy-50 hover:bg-navy-100 text-navy-900 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <Phone className="w-4 h-4 shrink-0" />
                        <span className="font-mono tabular-nums truncate">
                          {visitor.phone}
                        </span>
                      </a>
                    ) : (
                      <div className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-slate-400 text-xs flex items-center justify-center">
                        Sin llamada
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFollowupVisitor(visitor)}
                    className={`w-full min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors ${
                      isPending
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <ClipboardList className="w-4 h-4" />
                      {isPending
                        ? 'Pendiente de seguimiento'
                        : `Historial de seguimiento (${followupCount})`}
                    </span>
                    <span className="underline">Abrir</span>
                  </button>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Modal de Registro / Edición de Visitante */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="visitor-modal-title"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3
                id="visitor-modal-title"
                className="text-lg font-bold text-navy-900"
              >
                {formState.id ? 'Editar visitante' : 'Registrar nuevo visitante'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Cerrar"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveVisitor}
              className="p-5 overflow-y-auto space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={formState.full_name}
                  onChange={(e) =>
                    setFormState((s) => ({...s, full_name: e.target.value}))
                  }
                  placeholder="Ej. María Fernanda López"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Número de teléfono
                  </label>
                  <input
                    type="tel"
                    value={formState.phone}
                    onChange={(e) =>
                      setFormState((s) => ({...s, phone: e.target.value}))
                    }
                    placeholder="+52 55 1234 5678"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Fecha de visita *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.visit_date}
                    onChange={(e) =>
                      setFormState((s) => ({...s, visit_date: e.target.value}))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Lugar de residencia
                </label>
                <input
                  type="text"
                  value={formState.residence}
                  onChange={(e) =>
                    setFormState((s) => ({...s, residence: e.target.value}))
                  }
                  placeholder="Colonia, sector o ciudad"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  ¿Quién le invitó a la iglesia?
                </label>
                <input
                  type="text"
                  value={formState.invited_by}
                  onChange={(e) =>
                    setFormState((s) => ({...s, invited_by: e.target.value}))
                  }
                  placeholder="Nombre del miembro, evento o redes sociales"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-700 mb-1.5">
                  ¿Desea ser contactado?
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((s) => ({...s, wants_contact: true}))
                    }
                    className={`h-11 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                      formState.wants_contact
                        ? 'bg-navy-900 border-navy-900 text-white'
                        : 'bg-white border-slate-300 text-slate-700'
                    }`}
                  >
                    Sí, desea contacto
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((s) => ({...s, wants_contact: false}))
                    }
                    className={`h-11 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                      !formState.wants_contact
                        ? 'bg-navy-900 border-navy-900 text-white'
                        : 'bg-white border-slate-300 text-slate-700'
                    }`}
                  >
                    No por ahora
                  </button>
                </div>
              </div>

              {!formState.id && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Nota inicial de bienvenida (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={formState.initial_note}
                    onChange={(e) =>
                      setFormState((s) => ({...s, initial_note: e.target.value}))
                    }
                    placeholder="Ej. Petición de oración o interés en grupo de crecimiento..."
                    className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                  />
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.data_authorized}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        data_authorized: e.target.checked,
                        authorization_date:
                          s.authorization_date || getTodayIsoDate(),
                      }))
                    }
                    className="mt-0.5 w-5 h-5 rounded border-slate-300 text-navy-900 focus:ring-navy-800"
                  />
                  <span className="text-sm font-medium text-slate-800 leading-snug">
                    La persona autorizó el registro de sus datos *
                  </span>
                </label>

                {formState.data_authorized && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Fecha de autorización
                    </label>
                    <input
                      type="date"
                      value={formState.authorization_date}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          authorization_date: e.target.value,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                )}
              </div>

              {formError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-6 rounded-xl bg-navy-900 hover:bg-navy-800 disabled:bg-slate-300 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar visitante'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Historial de Seguimiento */}
      {followupVisitor && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="followup-modal-title"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="min-w-0">
                <h3
                  id="followup-modal-title"
                  className="text-lg font-bold text-navy-900 truncate"
                >
                  Seguimiento: {followupVisitor.full_name}
                </h3>
                <p className="text-xs text-slate-500">
                  Visita del {formatDateSpanish(followupVisitor.visit_date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFollowupVisitor(null)}
                aria-label="Cerrar"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              <form onSubmit={handleAddFollowup} className="space-y-2.5">
                <label className="block text-sm font-semibold text-slate-800">
                  Agregar nueva nota de seguimiento
                </label>
                <textarea
                  rows={3}
                  required
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Ej. Se le escribió por WhatsApp, confirmó asistencia al próximo domingo..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                />
                <button
                  type="submit"
                  disabled={savingNote || !newNote.trim()}
                  className="w-full min-h-[44px] rounded-xl bg-navy-900 hover:bg-navy-800 disabled:bg-slate-300 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingNote ? 'Guardando nota...' : 'Registrar seguimiento'}</span>
                </button>
              </form>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Historial cronológico
                </h4>
                {(followupVisitor.followups?.length ?? 0) === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center bg-slate-50 rounded-xl border border-slate-200">
                    Aún no hay notas de seguimiento registradas.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {followupVisitor.followups?.map((item) => {
                      const canDel =
                        permissions.isAdmin || item.author_id === user?.id;
                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-navy-900">
                              {item.author_name}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums">
                                {formatDateTimeSpanish(item.followup_date)}
                              </span>
                              {canDel && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteFollowup(item)}
                                  aria-label="Eliminar nota"
                                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                            {item.note}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
