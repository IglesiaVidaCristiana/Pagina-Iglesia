import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {Session, User} from '@supabase/supabase-js';
import {isSupabaseConfigured} from '@/src/config/supabase.config';
import {supabase} from '@/src/lib/supabase';
import type {Profile, UserRole} from '@/src/types/database';

export interface RolePermissions {
  isAdmin: boolean;
  canAccessVisitors: boolean;
  canAccessGraduates: boolean;
  canAccessMinistries: boolean;
  canAccessJourney: boolean;
  canManageUsers: boolean;
}

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  assignedMinistryIds: string[];
  permissions: RolePermissions;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<{error: string | null}>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function computePermissions(profile: Profile | null): RolePermissions {
  if (!profile || !profile.is_active || profile.role === 'pendiente') {
    return {
      isAdmin: false,
      canAccessVisitors: false,
      canAccessGraduates: false,
      canAccessMinistries: false,
      canAccessJourney: false,
      canManageUsers: false,
    };
  }

  const role: UserRole = profile.role;
  return {
    isAdmin: role === 'admin',
    canAccessVisitors: role === 'admin' || role === 'ujier',
    canAccessGraduates: role === 'admin' || role === 'lider_formacion',
    canAccessMinistries: role === 'admin' || role === 'lider_ministerio',
    canAccessJourney:
      role === 'admin' || role === 'ujier' || role === 'lider_formacion',
    canManageUsers: role === 'admin',
  };
}

export function AuthProvider({children}: {children: ReactNode}) {
  const configured = isSupabaseConfigured();
  const [loading, setLoading] = useState<boolean>(configured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [assignedMinistryIds, setAssignedMinistryIds] = useState<string[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfileAndAssignments = useCallback(
    async (userId: string) => {
      if (!configured) return;
      setAuthError(null);

      const {data: profileData, error: profileErr} = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (profileErr) {
        setAuthError(
          'No se pudo cargar tu perfil de usuario. Verifica que el script SQL de Supabase esté ejecutado.'
        );
        setProfile(null);
        setAssignedMinistryIds([]);
        return;
      }

      if (!profileData) {
        setProfile(null);
        setAssignedMinistryIds([]);
        return;
      }

      const typedProfile = profileData as Profile;
      setProfile(typedProfile);

      if (typedProfile.role === 'lider_ministerio' && typedProfile.is_active) {
        const {data: assignments} = await supabase
          .from('ministry_leaders')
          .select('ministry_id')
          .eq('user_id', userId);

        setAssignedMinistryIds(
          (assignments ?? []).map((row: {ministry_id: string}) => row.ministry_id)
        );
      } else {
        setAssignedMinistryIds([]);
      }
    },
    [configured]
  );

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({data, error}) => {
      if (!mounted) return;
      if (error) {
        setAuthError(error.message);
        setLoading(false);
        return;
      }
      setSession(data.session);
      if (data.session?.user) {
        await loadProfileAndAssignments(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const {
      data: {subscription},
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        loadProfileAndAssignments(nextSession.user.id);
      } else {
        setProfile(null);
        setAssignedMinistryIds([]);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [configured, loadProfileAndAssignments]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!configured) {
        return {
          error:
            'Configura primero tu URL y clave anon en src/config/supabase.config.ts.',
        };
      }
      setAuthError(null);
      const {data, error} = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (error.message.toLowerCase().includes('invalid login credentials')) {
          return {error: 'Correo o contraseña incorrectos.'};
        }
        return {error: error.message};
      }

      if (data.user) {
        await loadProfileAndAssignments(data.user.id);
      }
      return {error: null};
    },
    [configured, loadProfileAndAssignments]
  );

  const signOut = useCallback(async () => {
    if (configured) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
    setAssignedMinistryIds([]);
  }, [configured]);

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadProfileAndAssignments(session.user.id);
    }
  }, [loadProfileAndAssignments, session?.user]);

  const permissions = useMemo(() => computePermissions(profile), [profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      loading,
      session,
      user: session?.user ?? null,
      profile,
      assignedMinistryIds,
      permissions,
      authError,
      signIn,
      signOut,
      refreshProfile,
    }),
    [
      configured,
      loading,
      session,
      profile,
      assignedMinistryIds,
      permissions,
      authError,
      signIn,
      signOut,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  }
  return ctx;
}
