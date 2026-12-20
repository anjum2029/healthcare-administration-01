import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, Eye, EyeOff } from 'lucide-react';
import type { SafeUser } from '../../shared/types.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import { NoticeStrip } from './ui.tsx';

interface AuthScreenProps {
  needsAdminSetup: boolean;
  aiMode: 'live' | 'demo';
  onAuthenticated: (user: SafeUser, aiMode: 'live' | 'demo') => void;
}

export function AuthScreen({
  needsAdminSetup,
  aiMode,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>(
    needsAdminSetup ? 'register' : 'login',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'Receptionist' | 'Billing Staff' | 'Insurance Staff'>(
    'Receptionist',
  );
  const [department, setDepartment] = useState('Front Desk & Intake');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (needsAdminSetup) {
        const res = await apiRequest<{ token: string; user: SafeUser }>(
          '/api/auth/setup-admin',
          {
            method: 'POST',
            body: JSON.stringify({ name, email, password }),
          },
        );
        setAuthToken(res.token);
        onAuthenticated(res.user, aiMode);
      } else if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: SafeUser }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          },
        );
        setAuthToken(res.token);
        onAuthenticated(res.user, aiMode);
      } else {
        const res = await apiRequest<{ token: string; user: SafeUser }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({ name, email, password, role, department }),
          },
        );
        setAuthToken(res.token);
        onAuthenticated(res.user, aiMode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm items-stretch">
        {/* Left: Calm architectural hospital atrium panel */}
        <div className="relative bg-[#0A4375] text-white min-h-[260px] lg:min-h-[600px] flex flex-col justify-between overflow-hidden">
          {!imgFailed ? (
            <img
              src="/src/assets/images/clinic_login_hero_1797760988707.jpg"
              alt="Modern bright hospital administrative atrium"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#0F5C9E] via-[#0D7C7B] to-[#0A4375]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/45 to-slate-900/30" />

          <div className="relative z-10 p-8 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center backdrop-blur-xs">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-white">
              MediAdmin AI
            </span>
          </div>

          <div className="relative z-10 p-8 space-y-4">
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight leading-tight text-white">
              Calm, human-supervised healthcare administration.
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed max-w-md">
              Automate scheduling, reminders, insurance tracking, billing records,
              and intake document summaries while keeping clinical and official
              approvals strictly under staff control.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
              <span>Role-based access</span>
              <span aria-hidden="true">·</span>
              <span>Audit logging</span>
              <span aria-hidden="true">·</span>
              <span>Administrative only</span>
            </div>
          </div>
        </div>

        {/* Right: Auth Form */}
        <div className="p-8 md:p-10 flex flex-col justify-center">
          <div className="max-w-sm w-full mx-auto">
            {needsAdminSetup ? (
              <div className="mb-6">
                <p className="text-xs font-medium text-[#0D7C7B] mb-1">
                  First-run workspace setup
                </p>
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                  Create Administrator Account
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Claim the initial administrator account to unlock MediAdmin AI.
                  Passwords are hashed securely on the server.
                </p>
              </div>
            ) : (
              <div className="mb-6">
                <div className="inline-flex p-1 bg-slate-100 rounded-lg mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                    }}
                    className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Register Staff
                  </button>
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                  {mode === 'login' ? 'Staff & Admin Sign In' : 'Create Staff Account'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {mode === 'login'
                    ? 'Enter your credentials to access authorized administrative records.'
                    : 'New staff accounts receive department-scoped access permissions.'}
                </p>
              </div>
            )}

            {error && (
              <div className="mb-4">
                <NoticeStrip tone="error">{error}</NoticeStrip>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {(needsAdminSetup || mode === 'register') && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ananya Deshmukh"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C9E]/25 focus:border-[#0F5C9E]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Work Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@mediadmin.local"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C9E]/25 focus:border-[#0F5C9E]"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={needsAdminSetup || mode === 'register' ? 8 : 1}
                    autoComplete={
                      needsAdminSetup || mode === 'register'
                        ? 'new-password'
                        : 'current-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      needsAdminSetup || mode === 'register'
                        ? 'At least 8 characters'
                        : 'Enter your password'
                    }
                    className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C9E]/25 focus:border-[#0F5C9E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {!needsAdminSetup && mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="auth-role"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Staff Role
                    </label>
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) =>
                        setRole(
                          e.target.value as
                            | 'Receptionist'
                            | 'Billing Staff'
                            | 'Insurance Staff',
                        )
                      }
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C9E]/25 focus:border-[#0F5C9E]"
                    >
                      <option value="Receptionist">Receptionist</option>
                      <option value="Billing Staff">Billing Staff</option>
                      <option value="Insurance Staff">Insurance Staff</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="auth-dept"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Department
                    </label>
                    <input
                      id="auth-dept"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C9E]/25 focus:border-[#0F5C9E]"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F5C9E] hover:bg-[#0A4375] rounded-lg transition-colors disabled:opacity-60"
              >
                <span>
                  {busy
                    ? 'Please wait...'
                    : needsAdminSetup
                      ? 'Create Admin & Continue'
                      : mode === 'login'
                        ? 'Sign In'
                        : 'Register Account'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-1">
              <p>
                Demo workspace uses synthetic fictional patient records only. Never enter real
                patient health information.
              </p>
              <p>
                Assistant mode:{' '}
                <span className="font-medium text-slate-700">
                  {aiMode === 'live' ? 'Live Gemini API configured' : 'Demo Mode (predefined routing)'}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
