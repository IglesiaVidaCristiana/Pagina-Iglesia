import {useState, type FormEvent} from 'react';
import {AlertCircle, ChevronDown, ChevronUp, Lock, Mail, ShieldCheck} from 'lucide-react';
import {CHURCH_CONFIG} from '@/src/config/church.config';
import {useAuth} from '@/src/hooks/useAuth';

export function LoginView() {
  const {configured, signIn} = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(!configured);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMsg('Ingresa tu correo electrónico y contraseña.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const {error} = await signIn(email, password);
    if (error) {
      setErrorMsg(error);
    }
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="w-full max-w-md mx-auto space-y-6">
        <div className="text-center space-y-3">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-white border border-slate-200 p-2 shadow-xs flex items-center justify-center overflow-hidden">
            <img
              src={CHURCH_CONFIG.logoUrl}
              alt={`Emblema de ${CHURCH_CONFIG.name}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-xl"
            />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold tracking-wider text-gold-600 uppercase">
              {CHURCH_CONFIG.name}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
              {CHURCH_CONFIG.platformTitle}
            </h1>
            <p className="text-sm text-slate-600">
              {CHURCH_CONFIG.platformSubtitle}
            </p>
          </div>
        </div>

        {!configured && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Falta conectar tu proyecto de Supabase</p>
                <p className="text-amber-900/90 leading-relaxed">
                  Edita el archivo{' '}
                  <code className="font-mono text-xs bg-amber-100 px-1.5 py-0.5 rounded">
                    src/config/supabase.config.ts
                  </code>{' '}
                  con tu URL y clave pública <code className="font-mono text-xs">anon</code>, y
                  ejecuta <code className="font-mono text-xs">supabase/schema.sql</code> en el SQL
                  Editor.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <div className="mb-6 pb-4 border-b border-slate-100 flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-navy-800 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Acceso privado para líderes
              </h2>
              <p className="text-xs text-slate-500">
                Solicita tus credenciales al administrador de la iglesia.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="lider@tuiglesia.org"
                  className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-800/20 focus:border-navy-800"
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !configured}
              className="w-full h-12 rounded-xl bg-navy-900 hover:bg-navy-800 disabled:bg-slate-300 disabled:text-slate-500 text-white font-semibold text-base transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting ? 'Ingresando...' : 'Iniciar sesión'}
            </button>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSetupGuide((prev) => !prev)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <span>Guía rápida de puesta en marcha (Administrador)</span>
            {showSetupGuide ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>
          {showSetupGuide && (
            <div className="px-5 pb-5 pt-1 text-xs text-slate-600 space-y-2.5 border-t border-slate-100 leading-relaxed">
              <p>
                <strong>1. Base de datos:</strong> Ejecuta{' '}
                <code className="font-mono bg-slate-100 px-1 rounded">supabase/schema.sql</code> en
                el SQL Editor de Supabase.
              </p>
              <p>
                <strong>2. Desactivar registro público:</strong> En Supabase ve a{' '}
                <em>Authentication → Sign In / Providers → Email</em> y desactiva{' '}
                <em>Enable email signups</em> (o <em>Allow new users to sign up</em>).
              </p>
              <p>
                <strong>3. Primer administrador:</strong> Crea el primer usuario en{' '}
                <em>Authentication → Users → Add user</em> y ejecuta en SQL Editor:
              </p>
              <pre className="bg-slate-900 text-slate-100 p-2.5 rounded-lg overflow-x-auto font-mono text-[11px]">
                {`UPDATE public.profiles\nSET role = 'admin', is_active = true\nWHERE email = 'tu-correo@iglesia.org';`}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
