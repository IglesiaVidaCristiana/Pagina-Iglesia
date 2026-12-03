import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {
  CheckCircle2,
  Edit3,
  Info,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {useAuth} from '@/src/hooks/useAuth';
import {supabase} from '@/src/lib/supabase';
import {
  ROLE_LABELS,
  type AssignableRole,
  type Ministry,
  type MinistryLeader,
  type Profile,
  type UserInvitation,
  type UserRole,
} from '@/src/types/database';

const ASSIGNABLE_ROLES: AssignableRole[] = [
  'admin',
  'ujier',
  'lider_formacion',
  'lider_ministerio',
];

export function AdminUsersView() {
  const {user: currentUser, refreshProfile} = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [assignments, setAssignments] = useState<MinistryLeader[]>([]);
  const [invitations, setInvitations] = useState<UserInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal de edición de perfil
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('ujier');
  const [editActive, setEditActive] = useState(true);
  const [editMinistryIds, setEditMinistryIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal de pre-autorización de nuevo usuario
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<AssignableRole>('ujier');
  const [inviteMinistryIds, setInviteMinistryIds] = useState<string[]>([]);
  const [savingInvite, setSavingInvite] = useState(false);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [profRes, minRes, assignRes, invRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', {ascending: true}),
      supabase
        .from('ministries')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', {ascending: true}),
      supabase.from('ministry_leaders').select('*'),
      supabase
        .from('user_invitations')
        .select('*')
        .order('created_at', {ascending: false}),
    ]);

    if (profRes.error || minRes.error || assignRes.error) {
      setError('No se pudo cargar la administración de usuarios.');
      setLoading(false);
      return;
    }

    setProfiles((profRes.data ?? []) as Profile[]);
    setMinistries((minRes.data ?? []) as Ministry[]);
    setAssignments((assignRes.data ?? []) as MinistryLeader[]);
    setInvitations((invRes.data ?? []) as UserInvitation[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const openEditUser = (prof: Profile) => {
    setEditingProfile(prof);
    setEditFullName(prof.full_name);
    setEditRole(prof.role);
    setEditActive(prof.is_active);
    setEditMinistryIds(
      assignments
        .filter((a) => a.user_id === prof.id)
        .map((a) => a.ministry_id)
    );
  };

  const toggleMinistrySelection = (
    ministryId: string,
    list: string[],
    setter: (next: string[]) => void
  ) => {
    if (list.includes(ministryId)) {
      setter(list.filter((id) => id !== ministryId));
    } else {
      setter([...list, ministryId]);
    }
  };

  const handleSaveUserEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProfile) return;
    setSavingEdit(true);
    setError(null);

    try {
      const {error: updErr} = await supabase
        .from('profiles')
        .update({
          full_name: editFullName.trim(),
          role: editRole,
          is_active: editActive,
        })
        .eq('id', editingProfile.id);

      if (updErr) throw updErr;

      await supabase
        .from('ministry_leaders')
        .delete()
        .eq('user_id', editingProfile.id);

      if (editRole === 'lider_ministerio' && editMinistryIds.length > 0) {
        const rows = editMinistryIds.map((ministryId) => ({
          ministry_id: ministryId,
          user_id: editingProfile.id,
        }));
        const {error: insErr} = await supabase
          .from('ministry_leaders')
          .insert(rows);
        if (insErr) throw insErr;
      }

      if (editingProfile.id === currentUser?.id) {
        await refreshProfile();
      }

      setEditingProfile(null);
      await loadAdminData();
    } catch {
      setError('No se pudo actualizar el rol o los ministerios del usuario.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateInvitation = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setSavingInvite(true);
    setError(null);

    const {error: invErr} = await supabase.from('user_invitations').upsert(
      {
        email: inviteEmail.trim().toLowerCase(),
        full_name: inviteName.trim(),
        role: inviteRole,
        assigned_ministry_ids:
          inviteRole === 'lider_ministerio' ? inviteMinistryIds : [],
      },
      {onConflict: 'email'}
    );

    if (invErr) {
      setError('No se pudo guardar la pre-asignación.');
      setSavingInvite(false);
      return;
    }

    setInviteOpen(false);
    setInviteEmail('');
    setInviteName('');
    setInviteRole('ujier');
    setInviteMinistryIds([]);
    setSavingInvite(false);
    await loadAdminData();
  };

  const handleDeleteInvitation = async (id: string) => {
    await supabase.from('user_invitations').delete().eq('id', id);
    await loadAdminData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-900">
            Administración de Usuarios y Roles
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Asigna permisos y ministerios a cada líder de la iglesia.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4 text-gold-400" />
          <span>Pre-asignar nuevo usuario</span>
        </button>
      </div>

      {/* Nota informativa sobre creación segura en sitio estático */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex items-start gap-3">
        <Info className="w-5 h-5 text-navy-800 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-slate-700 space-y-1 leading-relaxed">
          <p className="font-semibold text-navy-900">
            ¿Cómo dar de alta un nuevo líder sin registro público?
          </p>
          <p>
            1) Haz clic en <strong>Pre-asignar nuevo usuario</strong> arriba para
            definir su correo, rol y ministerios. 2) En tu panel de Supabase ve a{' '}
            <em>Authentication → Users → Add user</em> y crea su cuenta con ese mismo
            correo y una contraseña inicial. Al crearse, su rol se activará
            automáticamente.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Lista de usuarios registrados */}
      {loading ? (
        <div className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      ) : (
        <section className="space-y-3">
          <h3 className="text-base font-bold text-navy-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-gold-600" />
            <span>Cuentas registradas ({profiles.length})</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {profiles.map((prof) => {
              const userMinIds = assignments
                .filter((a) => a.user_id === prof.id)
                .map((a) => a.ministry_id);
              const userMinistries = ministries.filter((m) =>
                userMinIds.includes(m.id)
              );

              return (
                <article
                  key={prof.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-bold text-slate-900 truncate">
                        {prof.full_name || 'Sin nombre asignado'}
                      </p>
                      <p className="text-xs font-mono text-slate-500 truncate">
                        {prof.email}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditUser(prof)}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-navy-900 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar rol</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-navy-900">
                        {ROLE_LABELS[prof.role]}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          prof.is_active ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {prof.is_active ? 'Activo' : 'Inactivo / Pendiente'}
                      </span>
                    </div>

                    {prof.role === 'lider_ministerio' && (
                      <p className="text-slate-600">
                        Ministerios asignados:{' '}
                        <strong className="text-slate-800">
                          {userMinistries.length > 0
                            ? userMinistries.map((m) => m.name).join(', ')
                            : 'Ninguno asignado'}
                        </strong>
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Pre-asignaciones pendientes */}
      {invitations.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-base font-bold text-navy-900">
            Pre-asignaciones pendientes de crear en Supabase Auth
          </h3>
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {inv.full_name || inv.email}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    <span className="font-mono">{inv.email}</span> ·{' '}
                    {ROLE_LABELS[inv.role]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteInvitation(inv.id)}
                  aria-label="Eliminar pre-asignación"
                  className="p-2 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modal de Edición de Usuario */}
      {editingProfile && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-navy-900 truncate">
                  Editar permisos de usuario
                </h3>
                <p className="text-xs font-mono text-slate-500 truncate">
                  {editingProfile.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProfile(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveUserEdit}
              className="p-5 overflow-y-auto space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Rol en la plataforma
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  {ASSIGNABLE_ROLES.map((roleKey) => (
                    <option key={roleKey} value={roleKey}>
                      {ROLE_LABELS[roleKey]}
                    </option>
                  ))}
                  <option value="pendiente">{ROLE_LABELS.pendiente}</option>
                </select>
              </div>

              {editRole === 'lider_ministerio' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Ministerios que puede ver y editar este líder:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ministries.map((m) => (
                      <label
                        key={m.id}
                        className="flex items-center gap-2.5 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={editMinistryIds.includes(m.id)}
                          onChange={() =>
                            toggleMinistrySelection(
                              m.id,
                              editMinistryIds,
                              setEditMinistryIds
                            )
                          }
                          className="w-4 h-4 rounded border-slate-300 text-navy-900"
                        />
                        <span className="truncate">{m.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 text-navy-900"
                />
                <span className="text-sm font-medium text-slate-800">
                  Usuario activo (puede iniciar sesión y usar su rol)
                </span>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[44px] px-6 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Pre-asignación de Usuario */}
      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-navy-900">
                Pre-asignar nuevo usuario
              </h3>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateInvitation}
              className="p-5 overflow-y-auto space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="nuevo.lider@iglesia.org"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Ej. Ana Sofía Morales"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Rol a asignar *
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as AssignableRole)
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              {inviteRole === 'lider_ministerio' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Ministerios asignados:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ministries.map((m) => (
                      <label
                        key={m.id}
                        className="flex items-center gap-2.5 p-2 rounded-lg bg-white border border-slate-200 cursor-pointer text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={inviteMinistryIds.includes(m.id)}
                          onChange={() =>
                            toggleMinistrySelection(
                              m.id,
                              inviteMinistryIds,
                              setInviteMinistryIds
                            )
                          }
                          className="w-4 h-4 rounded border-slate-300 text-navy-900"
                        />
                        <span className="truncate">{m.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingInvite}
                  className="min-h-[44px] px-6 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold cursor-pointer"
                >
                  {savingInvite ? 'Guardando...' : 'Guardar pre-asignación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
