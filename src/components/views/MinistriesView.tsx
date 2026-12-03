import {useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent} from 'react';
import {
  Camera,
  CheckCircle2,
  Church,
  Clock,
  Edit3,
  ImagePlus,
  PauseCircle,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {STORAGE_BUCKETS} from '@/src/config/supabase.config';
import {PersonSelector} from '@/src/components/ui/PersonSelector';
import {SignedImage} from '@/src/components/ui/SignedImage';
import {useAuth} from '@/src/hooks/useAuth';
import {formatDateSpanish, getTodayIsoDate, slugifySpanish} from '@/src/lib/formatters';
import {compressImageFile, formatFileSize} from '@/src/lib/imageUtils';
import {invalidateSignedUrlCache, supabase} from '@/src/lib/supabase';
import {
  ENROLLMENT_STATUSES,
  type Ministry,
  type MinistryEnrollment,
  type MinistryEnrollmentStatus,
  type PersonLinkCandidate,
} from '@/src/types/database';

interface EnrollmentFormState {
  id?: string;
  person_id: string | null;
  full_name: string;
  photo_path: string | null;
  start_date: string;
  end_date: string;
  status: MinistryEnrollmentStatus;
  official_incorporation_date: string;
  photo_data_authorized: boolean;
  authorization_date: string;
}

function StatusLabel({status}: {status: MinistryEnrollmentStatus}) {
  if (status === 'Completado') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Completado</span>
      </span>
    );
  }
  if (status === 'Pausado') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <PauseCircle className="w-4 h-4 shrink-0" />
        <span>Pausado</span>
      </span>
    );
  }
  if (status === 'Cancelado') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
        <XCircle className="w-4 h-4 shrink-0" />
        <span>Cancelado</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-800">
      <Clock className="w-4 h-4 shrink-0 text-gold-600" />
      <span>En proceso</span>
    </span>
  );
}

export function MinistriesView() {
  const {permissions} = useAuth();
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [selectedMinistryId, setSelectedMinistryId] = useState<string>('');
  const [enrollments, setEnrollments] = useState<MinistryEnrollment[]>([]);
  const [loadingMinistries, setLoadingMinistries] = useState(true);
  const [loadingEnrollments, setLoadingEnrollments] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filtros internos del ministerio activo
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MinistryEnrollmentStatus>('all');

  // Imagen de requisitos
  const [uploadingReqImg, setUploadingReqImg] = useState(false);
  const [reqImageRefreshKey, setReqImageRefreshKey] = useState(0);

  // Modal de agregar ministerio (Solo Admin)
  const [newMinistryOpen, setNewMinistryOpen] = useState(false);
  const [newMinistryName, setNewMinistryName] = useState('');
  const [newMinistryDesc, setNewMinistryDesc] = useState('');
  const [savingMinistry, setSavingMinistry] = useState(false);

  // Modal de persona en incorporación
  const [formOpen, setFormOpen] = useState(false);
  const [formState, setFormState] = useState<EnrollmentFormState>({
    person_id: null,
    full_name: '',
    photo_path: null,
    start_date: getTodayIsoDate(),
    end_date: '',
    status: 'En proceso',
    official_incorporation_date: '',
    photo_data_authorized: false,
    authorization_date: getTodayIsoDate(),
  });
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [photoInfoText, setPhotoInfoText] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [savingEnrollment, setSavingEnrollment] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadMinistries = useCallback(async () => {
    setLoadingMinistries(true);
    setError(null);
    const {data, error: fetchErr} = await supabase
      .from('ministries')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', {ascending: true})
      .order('name', {ascending: true});

    if (fetchErr) {
      setError('No se pudieron cargar los ministerios asignados.');
      setLoadingMinistries(false);
      return;
    }

    const list = (data ?? []) as Ministry[];
    setMinistries(list);
    setSelectedMinistryId((current) => {
      if (current && list.some((m) => m.id === current)) return current;
      return list[0]?.id ?? '';
    });
    setLoadingMinistries(false);
  }, []);

  const loadEnrollments = useCallback(async (ministryId: string) => {
    if (!ministryId) {
      setEnrollments([]);
      return;
    }
    setLoadingEnrollments(true);
    const {data, error: fetchErr} = await supabase
      .from('ministry_enrollments')
      .select('*')
      .eq('ministry_id', ministryId)
      .order('start_date', {ascending: false})
      .order('created_at', {ascending: false});

    if (fetchErr) {
      setError('No se pudo cargar el registro de este ministerio.');
      setLoadingEnrollments(false);
      return;
    }

    setEnrollments((data ?? []) as MinistryEnrollment[]);
    setLoadingEnrollments(false);
  }, []);

  useEffect(() => {
    loadMinistries();
  }, [loadMinistries]);

  useEffect(() => {
    if (selectedMinistryId) {
      loadEnrollments(selectedMinistryId);
    }
  }, [selectedMinistryId, loadEnrollments]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    };
  }, [pendingPreviewUrl]);

  const activeMinistry = useMemo(
    () => ministries.find((m) => m.id === selectedMinistryId) ?? null,
    [ministries, selectedMinistryId]
  );

  const filteredEnrollments = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return enrollments.filter((item) => {
      if (query && !item.full_name.toLowerCase().includes(query)) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });
  }, [enrollments, searchTerm, statusFilter]);

  const handleUploadRequirementsImage = async (
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !activeMinistry) return;

    setUploadingReqImg(true);
    setError(null);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 1400,
        quality: 0.85,
      });

      const storagePath = `${activeMinistry.id}/${crypto.randomUUID()}.jpg`;
      const {error: uploadErr} = await supabase.storage
        .from(STORAGE_BUCKETS.ministryRequirements)
        .upload(storagePath, compressed.file, {
          contentType: 'image/jpeg',
          upsert: false,
        });

      if (uploadErr) throw uploadErr;

      const oldPath = activeMinistry.requirements_image_path;
      const {error: updateErr} = await supabase
        .from('ministries')
        .update({requirements_image_path: storagePath})
        .eq('id', activeMinistry.id);

      if (updateErr) throw updateErr;

      if (oldPath) {
        await supabase.storage
          .from(STORAGE_BUCKETS.ministryRequirements)
          .remove([oldPath]);
        invalidateSignedUrlCache(STORAGE_BUCKETS.ministryRequirements, oldPath);
      }

      setReqImageRefreshKey((k) => k + 1);
      await loadMinistries();
    } catch {
      setError(
        'No se pudo actualizar la imagen de requisitos. Verifica tus permisos.'
      );
    } finally {
      setUploadingReqImg(false);
    }
  };

  const handleCreateMinistry = async (e: FormEvent) => {
    e.preventDefault();
    if (!newMinistryName.trim()) return;
    setSavingMinistry(true);
    setError(null);

    const slug = `${slugifySpanish(newMinistryName)}-${Date.now().toString(36).slice(-4)}`;
    const {data, error: insertErr} = await supabase
      .from('ministries')
      .insert({
        name: newMinistryName.trim(),
        slug,
        description: newMinistryDesc.trim(),
        sort_order: ministries.length + 1,
      })
      .select('*')
      .single();

    if (insertErr || !data) {
      setError('No se pudo crear el ministerio.');
      setSavingMinistry(false);
      return;
    }

    setNewMinistryOpen(false);
    setNewMinistryName('');
    setNewMinistryDesc('');
    setSavingMinistry(false);
    await loadMinistries();
    setSelectedMinistryId((data as Ministry).id);
  };

  const handleDeleteMinistry = async (ministry: Ministry) => {
    if (
      !window.confirm(
        `¿Eliminar el ministerio "${ministry.name}" y todos sus registros de incorporación? Esta acción es permanente.`
      )
    ) {
      return;
    }

    if (ministry.requirements_image_path) {
      await supabase.storage
        .from(STORAGE_BUCKETS.ministryRequirements)
        .remove([ministry.requirements_image_path]);
    }

    const {error: delErr} = await supabase
      .from('ministries')
      .delete()
      .eq('id', ministry.id);

    if (delErr) {
      setError('No se pudo eliminar el ministerio.');
      return;
    }
    setSelectedMinistryId('');
    await loadMinistries();
  };

  const clearPendingPhoto = () => {
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingPhotoFile(null);
    setPendingPreviewUrl(null);
    setPhotoInfoText(null);
  };

  const openCreateEnrollment = () => {
    clearPendingPhoto();
    setFormState({
      person_id: null,
      full_name: '',
      photo_path: null,
      start_date: getTodayIsoDate(),
      end_date: '',
      status: 'En proceso',
      official_incorporation_date: '',
      photo_data_authorized: false,
      authorization_date: getTodayIsoDate(),
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEditEnrollment = (item: MinistryEnrollment) => {
    clearPendingPhoto();
    setFormState({
      id: item.id,
      person_id: item.person_id,
      full_name: item.full_name,
      photo_path: item.photo_path,
      start_date: item.start_date,
      end_date: item.end_date || '',
      status: item.status,
      official_incorporation_date: item.official_incorporation_date || '',
      photo_data_authorized: item.photo_data_authorized,
      authorization_date: item.authorization_date || getTodayIsoDate(),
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
      setFormState((s) => ({...s, person_id: null}));
    }
  };

  const handleSaveEnrollment = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeMinistry) return;
    if (!formState.full_name.trim()) {
      setFormError('El nombre completo es obligatorio.');
      return;
    }
    if (!formState.photo_data_authorized) {
      setFormError(
        'Debes confirmar la autorización de uso de datos y fotografía.'
      );
      return;
    }

    setSavingEnrollment(true);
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
        const storagePath = `ministries/${activeMinistry.id}/${crypto.randomUUID()}.jpg`;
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
      }

      const payload = {
        ministry_id: activeMinistry.id,
        person_id: personId,
        full_name: formState.full_name.trim(),
        photo_path: finalPhotoPath,
        start_date: formState.start_date,
        end_date: formState.end_date || null,
        status: formState.status,
        official_incorporation_date:
          formState.official_incorporation_date || null,
        photo_data_authorized: true,
        authorization_date: authDate,
      };

      if (formState.id) {
        const {error: updateErr} = await supabase
          .from('ministry_enrollments')
          .update(payload)
          .eq('id', formState.id);
        if (updateErr) throw updateErr;
      } else {
        const {error: insertErr} = await supabase
          .from('ministry_enrollments')
          .insert(payload);
        if (insertErr) throw insertErr;
      }

      setFormOpen(false);
      clearPendingPhoto();
      await loadEnrollments(activeMinistry.id);
    } catch {
      setFormError(
        'No se pudo guardar el registro en este ministerio. Verifica tus permisos.'
      );
    } finally {
      setSavingEnrollment(false);
    }
  };

  const handleDeleteEnrollment = async (item: MinistryEnrollment) => {
    if (
      !window.confirm(
        `¿Eliminar a "${item.full_name}" de este ministerio?`
      )
    ) {
      return;
    }

    if (item.photo_path) {
      await supabase.storage
        .from(STORAGE_BUCKETS.peoplePhotos)
        .remove([item.photo_path]);
      invalidateSignedUrlCache(STORAGE_BUCKETS.peoplePhotos, item.photo_path);
    }

    const {error: delErr} = await supabase
      .from('ministry_enrollments')
      .delete()
      .eq('id', item.id);

    if (!delErr && activeMinistry) {
      await loadEnrollments(activeMinistry.id);
    }
  };

  if (loadingMinistries) {
    return (
      <div className="space-y-4">
        <div className="h-14 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-900">
            Incorporación a Ministerios
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {permissions.isAdmin
              ? 'Cada ministerio mantiene su propio espacio y requisitos.'
              : 'Mostrando únicamente los ministerios asignados a tu liderazgo.'}
          </p>
        </div>

        {permissions.isAdmin && (
          <button
            type="button"
            onClick={() => setNewMinistryOpen(true)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar ministerio</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {ministries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Church className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-base font-semibold text-slate-800">
            No tienes ministerios asignados todavía
          </p>
          <p className="text-sm text-slate-500">
            {permissions.isAdmin
              ? 'Agrega el primer ministerio usando el botón superior.'
              : 'Solicita al administrador que te asigne un ministerio desde Usuarios y Roles.'}
          </p>
        </div>
      ) : (
        <>
          {/* Selector por ministerio */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {ministries.map((ministry) => {
              const isSelected = ministry.id === selectedMinistryId;
              return (
                <button
                  key={ministry.id}
                  type="button"
                  onClick={() => {
                    setSelectedMinistryId(ministry.id);
                    setSearchTerm('');
                    setStatusFilter('all');
                  }}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-navy-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {ministry.name}
                </button>
              );
            })}
          </div>

          {activeMinistry && (
            <div className="space-y-6">
              {/* Imagen de requisitos del ministerio */}
              <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-navy-900">
                      Ministerio de {activeMinistry.name}
                    </h3>
                    {activeMinistry.description && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        {activeMinistry.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-navy-900 inline-flex items-center gap-2 cursor-pointer transition-colors">
                      <ImagePlus className="w-4 h-4 text-gold-600" />
                      <span>
                        {uploadingReqImg
                          ? 'Subiendo imagen...'
                          : activeMinistry.requirements_image_path
                          ? 'Reemplazar imagen de requisitos'
                          : 'Subir imagen de requisitos'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingReqImg}
                        onChange={handleUploadRequirementsImage}
                        className="sr-only"
                      />
                    </label>

                    {permissions.isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMinistry(activeMinistry)}
                        className="min-h-[42px] px-3 py-2 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar ministerio</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-4 sm:p-5 bg-slate-50/50">
                  <p className="text-xs font-semibold text-slate-600 mb-2.5">
                    Requisitos para formar parte del ministerio
                  </p>
                  <SignedImage
                    bucket={STORAGE_BUCKETS.ministryRequirements}
                    path={activeMinistry.requirements_image_path}
                    alt={`Requisitos del ministerio ${activeMinistry.name}`}
                    fallbackLabel="Aún no se ha subido la imagen de requisitos para este ministerio."
                    variant="banner"
                    refreshTrigger={reqImageRefreshKey}
                    className="w-full max-h-[420px] object-contain rounded-xl bg-white border border-slate-200"
                  />
                </div>
              </section>

              {/* Personas en proceso de incorporación */}
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h4 className="text-base font-bold text-navy-900">
                      Personas en proceso de incorporación
                    </h4>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {enrollments.length} registros en {activeMinistry.name}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={openCreateEnrollment}
                    className="min-h-[46px] px-5 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-4 h-4 text-gold-400" />
                    <span>Agregar persona</span>
                  </button>
                </div>

                {/* Búsqueda y filtro de estado */}
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar por nombre..."
                      className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(
                        e.target.value as 'all' | MinistryEnrollmentStatus
                      )
                    }
                    aria-label="Filtrar por estado"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                  >
                    <option value="all">Estado: Todos</option>
                    {ENROLLMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {loadingEnrollments ? (
                  <div className="h-32 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                ) : filteredEnrollments.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No hay personas registradas en {activeMinistry.name} con los filtros actuales.
                  </div>
                ) : (
                  <>
                    {/* Tabla escritorio */}
                    <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                            <th className="py-3.5 px-4">Persona</th>
                            <th className="py-3.5 px-4">Inicio</th>
                            <th className="py-3.5 px-4">Finalización</th>
                            <th className="py-3.5 px-4">Estado</th>
                            <th className="py-3.5 px-4">Incorporación oficial</th>
                            <th className="py-3.5 px-4 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredEnrollments.map((item) => (
                            <tr
                              key={item.id}
                              className="hover:bg-slate-50/70 transition-colors"
                            >
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <SignedImage
                                    bucket={STORAGE_BUCKETS.peoplePhotos}
                                    path={item.photo_path}
                                    alt={item.full_name}
                                    fallbackLabel={item.full_name}
                                    className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                                  />
                                  <div>
                                    <p className="font-semibold text-slate-900">
                                      {item.full_name}
                                    </p>
                                    <p className="text-xs text-emerald-700">
                                      Autorizado (
                                      {formatDateSpanish(item.authorization_date)})
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 tabular-nums text-slate-700">
                                {formatDateSpanish(item.start_date)}
                              </td>
                              <td className="py-3.5 px-4 tabular-nums text-slate-700">
                                {item.end_date
                                  ? formatDateSpanish(item.end_date)
                                  : '—'}
                              </td>
                              <td className="py-3.5 px-4">
                                <StatusLabel status={item.status} />
                              </td>
                              <td className="py-3.5 px-4 tabular-nums text-slate-700">
                                {item.official_incorporation_date
                                  ? formatDateSpanish(
                                      item.official_incorporation_date
                                    )
                                  : 'Pendiente'}
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditEnrollment(item)}
                                    aria-label={`Editar a ${item.full_name}`}
                                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-navy-900 cursor-pointer"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEnrollment(item)}
                                    aria-label={`Eliminar a ${item.full_name}`}
                                    className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Tarjetas en celular */}
                    <div className="lg:hidden space-y-3">
                      {filteredEnrollments.map((item) => (
                        <article
                          key={item.id}
                          className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <SignedImage
                                bucket={STORAGE_BUCKETS.peoplePhotos}
                                path={item.photo_path}
                                alt={item.full_name}
                                fallbackLabel={item.full_name}
                                className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                              />
                              <div className="min-w-0">
                                <h5 className="text-base font-bold text-slate-900 truncate">
                                  {item.full_name}
                                </h5>
                                <div className="mt-0.5">
                                  <StatusLabel status={item.status} />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditEnrollment(item)}
                                aria-label={`Editar a ${item.full_name}`}
                                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEnrollment(item)}
                                aria-label={`Eliminar a ${item.full_name}`}
                                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                            <div>
                              <span className="text-slate-400 block">Inicio</span>
                              <span className="font-medium text-slate-800 tabular-nums">
                                {formatDateSpanish(item.start_date)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">
                                Finalización
                              </span>
                              <span className="font-medium text-slate-800 tabular-nums">
                                {item.end_date
                                  ? formatDateSpanish(item.end_date)
                                  : '—'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">
                                Incorporación oficial
                              </span>
                              <span className="font-medium text-slate-800 tabular-nums">
                                {item.official_incorporation_date
                                  ? formatDateSpanish(
                                      item.official_incorporation_date
                                    )
                                  : 'Pendiente'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">
                                Autorización
                              </span>
                              <span className="font-medium text-emerald-700 tabular-nums">
                                {formatDateSpanish(item.authorization_date)}
                              </span>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {/* Modal para agregar ministerio (Admin) */}
      {newMinistryOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-navy-900">
                Nuevo ministerio
              </h3>
              <button
                type="button"
                onClick={() => setNewMinistryOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateMinistry} className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nombre del ministerio *
                </label>
                <input
                  type="text"
                  required
                  value={newMinistryName}
                  onChange={(e) => setNewMinistryName(e.target.value)}
                  placeholder="Ej. Intercesión, Evangelismo..."
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Descripción breve
                </label>
                <textarea
                  rows={2}
                  value={newMinistryDesc}
                  onChange={(e) => setNewMinistryDesc(e.target.value)}
                  placeholder="Área de servicio y propósito..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setNewMinistryOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingMinistry}
                  className="min-h-[44px] px-5 rounded-xl bg-navy-900 text-white text-sm font-semibold"
                >
                  {savingMinistry ? 'Creando...' : 'Crear ministerio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Registro / Edición de Incorporación */}
      {formOpen && activeMinistry && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-navy-900 truncate">
                  {formState.id
                    ? 'Editar incorporación'
                    : `Incorporar a ${activeMinistry.name}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveEnrollment}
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
                  placeholder="Nombre completo de la persona"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">
                  Fotografía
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
                      alt="Foto actual"
                      fallbackLabel={formState.full_name}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <label className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-sm font-medium text-navy-900 flex items-center justify-center gap-2 cursor-pointer">
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>
                      {compressingPhoto
                        ? 'Optimizando foto...'
                        : 'Subir foto desde celular'}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Inicio del proceso *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.start_date}
                    onChange={(e) =>
                      setFormState((s) => ({...s, start_date: e.target.value}))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Finalización del proceso
                  </label>
                  <input
                    type="date"
                    value={formState.end_date}
                    onChange={(e) =>
                      setFormState((s) => ({...s, end_date: e.target.value}))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Estado del proceso *
                  </label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        status: e.target.value as MinistryEnrollmentStatus,
                      }))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {ENROLLMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Incorporación oficial
                  </label>
                  <input
                    type="date"
                    value={formState.official_incorporation_date}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        official_incorporation_date: e.target.value,
                      }))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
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
                    className="mt-0.5 w-5 h-5 rounded border-slate-300 text-navy-900"
                  />
                  <span className="text-sm font-medium text-slate-800 leading-snug">
                    La persona autorizó el uso de sus datos y fotografía *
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
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEnrollment || compressingPhoto}
                  className="min-h-[44px] px-6 rounded-xl bg-navy-900 hover:bg-navy-800 disabled:bg-slate-300 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingEnrollment ? 'Guardando...' : 'Guardar registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
