import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { authApi, extractErrorMessage } from '../services/api.ts';
import { getHomeRouteForRole } from '../routes/ProtectedRoute.tsx';

type AuthMode = 'login' | 'register' | 'claim-admin' | 'forgot' | 'reset';

export function AuthPage({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const {
    user,
    health,
    needsAdminClaim,
    initializing,
    login,
    register,
    claimAdmin,
    refreshHealthAndSession,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  useEffect(() => {
    if (user) {
      navigate(getHomeRouteForRole(user.role?.slug), { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    if (needsAdminClaim && initialMode === 'login') {
      setMode('claim-admin');
    }
  }, [needsAdminClaim, initialMode]);

  const dbConnected = health?.database.state === 'connected';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const loggedUser = await login(email, password);
        showToast(`Welcome back, ${loggedUser.name}.`, 'success');
        navigate(getHomeRouteForRole(loggedUser.role?.slug), { replace: true });
      } else if (mode === 'register') {
        const created = await register({ name, email, password, department, jobTitle });
        showToast('Account registered successfully.', 'success');
        navigate(getHomeRouteForRole(created.role?.slug), { replace: true });
      } else if (mode === 'claim-admin') {
        const admin = await claimAdmin({ name, email, password, department, jobTitle });
        showToast('Administrator account initialized.', 'success');
        navigate(getHomeRouteForRole(admin.role?.slug), { replace: true });
      } else if (mode === 'forgot') {
        const res = await authApi.forgotPassword(email);
        setFormSuccess(res.message);
      } else if (mode === 'reset') {
        const res = await authApi.resetPassword({ token: resetToken, newPassword: password });
        setFormSuccess(res.message);
        setPassword('');
        setResetToken('');
        setMode('login');
        showToast('Password updated. You may now sign in.', 'success');
      }
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
          <p className="text-sm font-medium text-slate-600">Checking system status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Architectural Brand Column */}
      <div className="hidden lg:flex lg:col-span-5 relative bg-slate-900 text-white flex-col justify-between overflow-hidden">
        <img
          src="/src/assets/images/auth_enterprise_vault_1797488758990.jpg"
          alt="Enterprise glass and steel architecture"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-900/40" />

        <div className="relative z-10 p-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Shield className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight">AccessPro 360</span>
        </div>

        <div className="relative z-10 p-10 max-w-lg">
          <h1 className="font-display text-3xl font-bold leading-tight text-balance">
            Role-based access governance built for modern teams.
          </h1>
          <p className="mt-4 text-sm text-slate-300 leading-relaxed">
            Centralize user lifecycle management, enforce granular permissions across administrators,
            managers, and contributors, and maintain a verifiable audit trail backed by MongoDB Atlas.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/15 pt-6 text-xs text-slate-300">
            <div>
              <p className="font-semibold text-white">RBAC Matrix</p>
              <p className="mt-1 text-slate-400">Granular backend checks</p>
            </div>
            <div>
              <p className="font-semibold text-white">JWT + Rotation</p>
              <p className="mt-1 text-slate-400">In-memory access tokens</p>
            </div>
            <div>
              <p className="font-semibold text-white">Audit Trail</p>
              <p className="mt-1 text-slate-400">Immutable event history</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication / Database Setup Panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16 bg-slate-50">
        <div className="mx-auto w-full max-w-md">
          <div className="flex items-center gap-2.5 lg:hidden mb-8">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Shield className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-bold text-slate-900">AccessPro 360</span>
          </div>

          {!dbConnected ? (
            <div className="rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
              <div className="flex items-center gap-3 text-amber-700">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200">
                  <Database className="h-5 w-5 text-amber-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    MongoDB Atlas Setup Required
                  </h2>
                  <p className="text-xs text-slate-500">
                    Persistent database connection not yet configured
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-600 leading-relaxed">
                {health?.database.message ||
                  'AccessPro 360 requires a live MongoDB Atlas database to store users, RBAC permissions, tasks, and audit logs permanently.'}
              </p>

              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">Connection checklist</p>
                <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                  <li>
                    Create a MongoDB Atlas cluster and copy your connection string.
                  </li>
                  <li>
                    Add <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">MONGODB_URI</span>{' '}
                    to your AI Studio Secrets panel or server <span className="font-mono">.env</span> file.
                  </li>
                  <li>
                    Optionally run <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">npm run seed</span>{' '}
                    or restart the server and claim your initial administrator directly here.
                  </li>
                </ol>
              </div>

              <button
                type="button"
                onClick={() => void refreshHealthAndSession()}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                Re-check database connection
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm">
              {/* Mode Switcher */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                {needsAdminClaim && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('claim-admin');
                      setFormError('');
                      setFormSuccess('');
                    }}
                    className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      mode === 'claim-admin'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Admin Setup
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setFormError('');
                    setFormSuccess('');
                  }}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setFormError('');
                    setFormSuccess('');
                  }}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Register
                </button>
              </div>

              <div className="mb-6">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {mode === 'claim-admin'
                    ? 'Claim Initial Administrator'
                    : mode === 'register'
                      ? 'Create Employee Account'
                      : mode === 'forgot'
                        ? 'Reset Your Password'
                        : mode === 'reset'
                          ? 'Enter Reset Token'
                          : 'Sign in to AccessPro 360'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {mode === 'claim-admin'
                    ? 'No administrator exists yet. Create the primary organization admin account.'
                    : mode === 'register'
                      ? 'Standard accounts start with Regular User permissions.'
                      : mode === 'forgot'
                        ? 'Request a password reset for your registered email address.'
                        : mode === 'reset'
                          ? 'Paste the one-time reset token and choose a new password.'
                          : 'Enter your credentials to access your role-scoped workspace.'}
                </p>
              </div>

              {formError && (
                <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{formSuccess}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {(mode === 'register' || mode === 'claim-admin') && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Mercer"
                      className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                )}

                {mode !== 'reset' && (
                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Work Email
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                )}

                {mode === 'reset' && (
                  <div>
                    <label htmlFor="reset-token" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Reset Token
                    </label>
                    <input
                      id="reset-token"
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste reset token"
                      className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                )}

                {(mode === 'register' || mode === 'claim-admin') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="auth-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Department
                      </label>
                      <input
                        id="auth-dept"
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder={mode === 'claim-admin' ? 'Security' : 'Operations'}
                        className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="auth-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Job Title
                      </label>
                      <input
                        id="auth-title"
                        type="text"
                        value={jobTitle}
                        onChange={(e) => setJobTitle(e.target.value)}
                        placeholder={mode === 'claim-admin' ? 'Administrator' : 'Analyst'}
                        className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                        {mode === 'reset' ? 'New Password' : 'Password'}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setFormError('');
                            setFormSuccess('');
                          }}
                          className="text-xs font-medium text-blue-600 hover:text-blue-700"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {(mode === 'register' || mode === 'claim-admin' || mode === 'reset') && (
                      <PasswordStrengthMeter password={password} />
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
                >
                  {submitting
                    ? 'Please wait...'
                    : mode === 'claim-admin'
                      ? 'Initialize Administrator'
                      : mode === 'register'
                        ? 'Create Account'
                        : mode === 'forgot'
                          ? 'Submit Reset Request'
                          : mode === 'reset'
                            ? 'Update Password'
                            : 'Sign In'}
                </button>
              </form>

              {(mode === 'forgot' || mode === 'reset') && (
                <div className="mt-5 flex items-center justify-between text-xs border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setMode(mode === 'forgot' ? 'reset' : 'forgot')}
                    className="inline-flex items-center gap-1.5 font-medium text-blue-600 hover:text-blue-700"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {mode === 'forgot' ? 'Already have a reset token?' : 'Request a reset instead'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    Back to Sign In
                  </button>
                </div>
              )}
            </div>
          )}

          {dbConnected && health?.database.mode === 'local_embedded' && (
            <p className="mt-4 text-center text-xs text-slate-500">
              Connected to local workspace MongoDB · Set <span className="font-mono">MONGODB_URI</span> for cloud Atlas persistence.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
