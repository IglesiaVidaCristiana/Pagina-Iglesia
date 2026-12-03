import {useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent} from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {STORAGE_BUCKETS} from '@/src/config/supabase.config';
import {PersonSelector} from '@/src/components/ui/PersonSelector';
import {SignedImage} from '@/src/components/ui/SignedImage';
import {formatDateSpanish, getTodayIsoDate} from '@/src/lib/formatters';
import {compressImageFile, formatFileSize} from '@/src/lib/imageUtils';
import {invalidateSignedUrlCache, supabase} from '@/src/lib/supabase';
import type {Graduate, PersonLinkCandidate, Program} from '@/src/types/database';

interface GraduateFormState {
  id?: string;
  person_id: string | null;
  program_id: string;
  full_name: string;
  graduation_date: string;
  photo_path: string | null;
  photo_data_authorized: boolean;
  authorization_date: string;
}

export function GraduatesView() {
  const [programs, setPrograms] = useState<Program[]>([]);
  const [graduates, setGraduates] = useState<Graduate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [activeProgramId, setActiveProgramId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');

  // Modal de creación / edición
  const [formOpen, setFormOpen] = useState(false);
  const [formState, setFormState] = useState<GraduateFormState>({
    person_id: null,
    program_id: '',
    full_name: '',
    graduation_date: getTodayIsoDate(),
    photo_path: null,
    photo_data_authorized: false,
    authorization_date: getTodayIsoDate(),
  });
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [photoInfoText, setPhotoInfoText] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [programsRes, graduatesRes] = await Promise.all([
      supabase
        .from('programs')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', {ascending: true}),
      supabase
        .from('graduates')
        .select('*')
        .order('graduation_date', {ascending: false})
        .order('created_at', {ascending: false}),
    ]);

    if (programsRes.error || graduatesRes.error) {
      setError('No se pudo cargar la información de graduados.');
      setLoading(false);
      return;
    }

    setPrograms((programsRes.data ?? []) as Program[]);
    setGraduates((graduatesRes.data ?? []) as Graduate[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    graduates.forEach((g) => {
      if (g.graduation_date && g.graduation_date.length >= 4) {
        years.add(g.graduation_date.slice(0, 4));
      }
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [graduates]);

  const filteredGraduates = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return graduates.filter((g) => {
      if (query && !g.full_name.toLowerCase().includes(query)) return false;
      if (yearFilter !== 'all' && !g.graduation_date.startsWith(yearFilter)) {
        return false;
      }
      return true;
    });
  }, [graduates, searchTerm, yearFilter]);

  const visiblePrograms = useMemo(() => {
    if (activeProgramId === 'all') return programs;
    return programs.filter((p) => p.id === activeProgramId);
  }, [programs, activeProgramId]);

  const clearPendingPhoto = () => {
    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingPhotoFile(null);
    setPendingPreviewUrl(null);
    setPhotoInfoText(null);
  };

  const openCreateModal = (defaultProgramId?: string) => {
    clearPendingPhoto();
    setFormState({
      person_id: null,
      program_id:
        defaultProgramId ||
        (activeProgramId !== 'all' ? activeProgramId : programs[0]?.id ?? ''),
      full_name: '',
      graduation_date: getTodayIsoDate(),
      photo_path: null,
      photo_data_authorized: false,
      authorization_date: getTodayIsoDate(),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (graduate: Graduate) => {
    clearPendingPhoto();
    setFormState({
      id: graduate.id,
      person_id: graduate.person_id,
      program_id: graduate.program_id,
      full_name: graduate.full_name,
      graduation_date: graduate.graduation_date,
      photo_path: graduate.photo_path,
      photo_data_authorized: graduate.photo_data_authorized,
      authorization_date: graduate.authorization_date || getTodayIsoDate(),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingPhoto(true);
    setFormError(null);

    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 900,
        quality: 0.82,
      });
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
      setPendingPhotoFile(compressed.file);
      setPendingPreviewUrl(compressed.previewUrl);
      setPhotoInfoText(
        `Imagen optimizada (${compressed.width}×${compressed.height} · ${formatFileSize(
          compressed.sizeBytes
        )})`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo procesar la fotografía.'
      );
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleSelectLinkedPerson = (person: PersonLinkCandidate | null) => {
    if (person) {
      setFormState((s) => ({
        ...s,
        person_id: person.id,
        full_name: person.full_name,
      }));
    } else {
      setFormState((s) => ({
        ...s,
        person_id: null,
      }));
    }
  };

  const handleSaveGraduate = async (e: FormEvent) => {
    e.preventDefault();
    if (!formState.full_name.trim()) {
      setFormError('El nombre completo del graduado es obligatorio.');
      return;
    }
    if (!formState.program_id) {
      setFormError('Selecciona el programa finalizado.');
      return;
    }
    if (!formState.photo_data_authorized) {
      setFormError(
        'Debes confirmar la autorización de uso de fotografía y datos.'
      );
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      let personId = formState.person_id;
      const authDate = formState.authorization_date || getTodayIsoDate();

      if (!personId) {
        const {data: newPerson, error: personErr} = await supabase
          .from('people')
          .insert({
            full_name: formState.full_name.trim(),
            data_authorized: true,
            authorization_date: authDate,
          })
          .select('id')
          .single();

        if (personErr || !newPerson) throw personErr;
        personId = newPerson.id;
      }

      let finalPhotoPath = formState.photo_path;

      if (pendingPhotoFile) {
        const fileName = `${crypto.randomUUID()}.jpg`;
        const storagePath = `graduates/${formState.program_id}/${fileName}`;
        const {error: uploadErr} = await supabase.storage
          .from(STORAGE_BUCKETS.peoplePhotos)
          .upload(storagePath, pendingPhotoFile, {
            contentType: 'image/jpeg',
            upsert: false,
          });

        if (uploadErr) throw uploadErr;

        if (formState.photo_path && formState.photo_path !== storagePath) {
          await supabase.storage
            .from(STORAGE_BUCKETS.peoplePhotos)
            .remove([formState.photo_path]);
          invalidateSignedUrlCache(
            STORAGE_BUCKETS.peoplePhotos,
            formState.photo_path
          );
        }

        finalPhotoPath = storagePath;

        if (personId) {
          await supabase
            .from('people')
            .update({photo_path: storagePath})
            .eq('id', personId);
        }
      }

      if (formState.id) {
        const {error: updateErr} = await supabase
          .from('graduates')
          .update({
            person_id: personId,
            program_id: formState.program_id,
            full_name: formState.full_name.trim(),
            graduation_date: formState.graduation_date,
            photo_path: finalPhotoPath,
            photo_data_authorized: true,
            authorization_date: authDate,
          })
          .eq('id', formState.id);

        if (updateErr) throw updateErr;
      } else {
        const {error: insertErr} = await supabase.from('graduates').insert({
          person_id: personId,
          program_id: formState.program_id,
          full_name: formState.full_name.trim(),
          graduation_date: formState.graduation_date,
          photo_path: finalPhotoPath,
          photo_data_authorized: true,
          authorization_date: authDate,
        });

        if (insertErr) throw insertErr;
      }

      setFormOpen(false);
      clearPendingPhoto();
      await loadData();
    } catch {
      setFormError(
        'No se pudo guardar el registro del graduado. Verifica tus permisos e intenta nuevamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGraduate = async (graduate: Graduate) => {
    if (
      !window.confirm(
        `¿Eliminar el registro de graduación de "${graduate.full_name}"?`
      )
    ) {
      return;
    }

    if (graduate.photo_path) {
      await supabase.storage
        .from(STORAGE_BUCKETS.peoplePhotos)
        .remove([graduate.photo_path]);
      invalidateSignedUrlCache(
        STORAGE_BUCKETS.peoplePhotos,
        graduate.photo_path
      );
    }

    const {error: delErr} = await supabase
      .from('graduates')
      .delete()
      .eq('id', graduate.id);

    if (delErr) {
      setError('No se pudo eliminar el registro.');
      return;
    }
    await loadData();
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-900">
            Registro de Graduados
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Seguimiento por programa de formación ·{' '}
            <span className="tabular-nums font-medium">
              {graduates.length} graduados registrados
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="min-h-[48px] px-5 py-3 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-5 h-5 text-gold-400" />
          <span>Registrar graduado</span>
        </button>
      </div>

      {/* Selector de sección (4 programas) + búsqueda + filtro por año */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveProgramId('all')}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeProgramId === 'all'
                ? 'bg-navy-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Todos los programas
          </button>
          {programs.map((prog) => {
            const count = graduates.filter((g) => g.program_id === prog.id).length;
            const isActive = activeProgramId === prog.id;
            return (
              <button
                key={prog.id}
                type="button"
                onClick={() => setActiveProgramId(prog.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-navy-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {prog.name}{' '}
                <span className="opacity-75 tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar graduado por nombre..."
              className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
            />
          </div>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filtrar por año de graduación"
            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
          >
            <option value="all">Año de graduación: Todos</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                Año {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {visiblePrograms.map((program) => {
            const programGrads = filteredGraduates.filter(
              (g) => g.program_id === program.id
            );

            return (
              <section key={program.id} className="space-y-4">
                <div className="flex items-center justify-between gap-4 pb-2 border-b border-slate-200">
                  <div>
                    <h3 className="text-lg font-bold text-navy-900 flex items-center gap-2">
                      <Award className="w-5 h-5 text-gold-600 shrink-0" />
                      <span>{program.name}</span>
                    </h3>
                    {program.description && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        {program.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateModal(program.id)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-navy-900 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Agregar</span>
                  </button>
                </div>

                {programGrads.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                    No hay graduados registrados en {program.name} con los filtros actuales.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {programGrads.map((graduate) => (
                      <article
                        key={graduate.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5">
                          <SignedImage
                            bucket={STORAGE_BUCKETS.peoplePhotos}
                            path={graduate.photo_path}
                            alt={`Fotografía de ${graduate.full_name}`}
                            fallbackLabel={graduate.full_name}
                            className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-slate-200"
                          />
                          <div className="min-w-0 flex-1">
                            <h4 className="text-base font-bold text-slate-900 leading-snug">
                              {graduate.full_name}
                            </h4>
                            <p className="text-xs font-medium text-gold-600 mt-0.5">
                              {program.name}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 tabular-nums">
                              Graduación: {formatDateSpanish(graduate.graduation_date)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                          <span className="text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Foto y datos autorizados</span>
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(graduate)}
                              aria-label={`Editar a ${graduate.full_name}`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-navy-900 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGraduate(graduate)}
                              aria-label={`Eliminar a ${graduate.full_name}`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Modal de Registro / Edición de Graduado */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="graduate-modal-title"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3
                id="graduate-modal-title"
                className="text-lg font-bold text-navy-900"
              >
                {formState.id ? 'Editar graduado' : 'Registrar graduado'}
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
              onSubmit={handleSaveGraduate}
              className="p-5 overflow-y-auto space-y-4"
            >
              {!formState.id && (
                <PersonSelector
                  selectedPersonId={formState.person_id}
                  currentName={formState.full_name}
                  onSelectPerson={handleSelectLinkedPerson}
                />
              )}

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
                  placeholder="Ej. Carlos Eduardo Ramírez"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Programa finalizado *
                  </label>
                  <select
                    required
                    value={formState.program_id}
                    onChange={(e) =>
                      setFormState((s) => ({...s, program_id: e.target.value}))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                  >
                    {programs.map((prog) => (
                      <option key={prog.id} value={prog.id}>
                        {prog.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Fecha de graduación *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.graduation_date}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        graduation_date: e.target.value,
                      }))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                  />
                </div>
              </div>

              {/* Carga de foto optimizada para celular */}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  Fotografía del graduado
                </label>
                <div className="flex items-center gap-4">
                  {pendingPreviewUrl ? (
                    <img
                      src={pendingPreviewUrl}
                      alt="Vista previa"
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <SignedImage
                      bucket={STORAGE_BUCKETS.peoplePhotos}
                      path={formState.photo_path}
                      alt="Fotografía actual"
                      fallbackLabel={formState.full_name}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                  )}

                  <label className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-medium text-navy-900 flex items-center justify-center gap-2 cursor-pointer transition-colors">
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>
                      {compressingPhoto
                        ? 'Optimizando fotografía...'
                        : 'Tomar o subir foto desde celular'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="sr-only"
                    />
                  </label>
                </div>
                {photoInfoText && (
                  <p className="text-xs text-emerald-700">{photoInfoText}</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.photo_data_authorized}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        photo_data_authorized: e.target.checked,
                        authorization_date:
                          s.authorization_date || getTodayIsoDate(),
                      }))
                    }
                    className="mt-0.5 w-5 h-5 rounded border-slate-300 text-navy-900 focus:ring-navy-800"
                  />
                  <span className="text-sm font-medium text-slate-800 leading-snug">
                    La persona autorizó el uso de su fotografía y datos *
                  </span>
                </label>

                {formState.photo_data_authorized && (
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
                  disabled={saving || compressingPhoto}
                  className="min-h-[44px] px-6 rounded-xl bg-navy-900 hover:bg-navy-800 disabled:bg-slate-300 text-white text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar graduado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
