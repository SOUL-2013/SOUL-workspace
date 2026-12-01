import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  ArrowRight,
  Sun,
  Moon,
  ShieldCheck,
  KeyRound,
  MailCheck,
  UserCheck,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { apiFetch } from '../../lib/api';
import { SoulAppLogo } from '../common/SoulAppLogo';

type AuthMode = 'login' | 'register' | 'bootstrap' | 'reset';

export function SoulIdAuth() {
  const { needsBootstrap, login, register, bootstrapAdmin, enterGuestWorkspace } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AuthMode>('login');

  useEffect(() => {
    if (!needsBootstrap && mode === 'bootstrap') {
      setMode('login');
    }
  }, [needsBootstrap, mode]);

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const sanitizeUsername = (val: string) =>
    val.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_.-]/g, '');

  const handleGuestEntry = async () => {
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      await enterGuestWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start guest workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      if (mode === 'bootstrap') {
        await bootstrapAdmin({
          email: email.trim(),
          username: sanitizeUsername(username),
          displayName: displayName.trim(),
          password,
        });
      } else if (mode === 'login') {
        await login(identifier.trim(), password);
      } else if (mode === 'register') {
        await register({
          email: email.trim(),
          username: sanitizeUsername(username),
          displayName: displayName.trim(),
          password,
        });
      } else if (mode === 'reset') {
        if (resetStep === 'request') {
          const res = await apiFetch<{ message: string; resetToken?: string }>('/api/auth/password-reset/request', {
            method: 'POST',
            body: JSON.stringify({ email: resetEmail.trim() }),
          });
          setInfo(res.message);
          if (res.resetToken) setResetToken(res.resetToken);
          setResetStep('confirm');
        } else {
          await apiFetch('/api/auth/password-reset/confirm', {
            method: 'POST',
            body: JSON.stringify({ token: resetToken.trim(), newPassword: resetNewPassword }),
          });
          setInfo('Password updated. You can now sign in with your new password.');
          setMode('login');
          setResetStep('request');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Architectural Showcase */}
      <div className="relative lg:w-[46%] min-h-[240px] lg:min-h-screen overflow-hidden bg-slate-900 flex flex-col justify-between p-8 lg:p-12 text-white">
        <img
          src="/src/assets/images/soul_workspace_backdrop_1796019923307.jpg"
          alt="SOUL WORKSPACE architectural glass field"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/55 to-slate-950/40" />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="p-1 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 shadow-lg">
            <SoulAppLogo id="soul" size={40} />
          </div>
          <div>
            <div className="font-display text-lg font-bold tracking-tight">SOUL WORKSPACE</div>
            <div className="text-xs text-slate-300">Unified Cloud Productivity Suite</div>
          </div>
        </div>

        <div className="relative z-10 max-w-md my-8 lg:my-0">
          <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight leading-tight text-balance">
            Where ideas meet advanced ecosystem.
          </h1>
          <p className="mt-4 text-sm lg:text-base text-slate-200 leading-relaxed">
            One unified SOUL ID connects rich documents, formula spreadsheets, presentations, relational databases, encrypted file storage, and built-in Pollinations AI.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-3 text-xs text-slate-300">
          <span>Unified SOUL ID</span>
          <span aria-hidden="true">·</span>
          <span>16 Integrated Apps</span>
          <span aria-hidden="true">·</span>
          <span>Role-Based Governance</span>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="flex-1 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-20 relative bg-white dark:bg-[#0D1017]">
        <div
          role="group"
          aria-label="Color theme switcher"
          className="absolute top-6 right-6 flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F3F4F6] dark:bg-[#161A24]"
        >
          <button
            type="button"
            onClick={() => theme === 'dark' && toggleTheme()}
            aria-label="Switch to Light White mode"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              theme === 'light' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            <span>Light</span>
          </button>
          <button
            type="button"
            onClick={() => theme === 'light' && toggleTheme()}
            aria-label="Switch to Dark mode"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              theme === 'dark' ? 'bg-[#222836] text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            <Moon className="w-3.5 h-3.5 text-blue-500" />
            <span>Dark</span>
          </button>
        </div>

        <div className="w-full max-w-md mx-auto">
          <div className="mb-5">
            <h2 className="font-display text-2xl font-bold tracking-tight">
              {mode === 'bootstrap'
                ? 'Initialize Workspace Admin'
                : mode === 'register'
                ? 'Create your SOUL ID'
                : mode === 'reset'
                ? 'Reset SOUL ID Password'
                : 'Sign in with SOUL ID'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {mode === 'bootstrap'
                ? 'Create the primary Super Administrator account for this workspace.'
                : mode === 'register'
                ? needsBootstrap
                  ? 'Register to create your workspace account (first account receives Admin role).'
                  : 'Register once to access every SOUL WORKSPACE application.'
                : mode === 'reset'
                ? 'Verify your recovery token to set a new password.'
                : 'Sign in with your account credentials or choose another sign-in option below.'}
            </p>
          </div>

          {/* Always-visible Sign-In Mode Switcher */}
          <div className="flex items-center gap-1 p-1 mb-5 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); setInfo(''); }}
              className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Create Account
            </button>
            {needsBootstrap && (
              <button
                type="button"
                onClick={() => { setMode('bootstrap'); setError(''); setInfo(''); }}
                className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'bootstrap'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Admin Setup
              </button>
            )}
            <button
              type="button"
              onClick={() => { setMode('reset'); setError(''); setInfo(''); }}
              className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'reset'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Reset
            </button>
          </div>

          {error && (
            <div role="alert" className="mb-4 px-3.5 py-2.5 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-sm">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg border border-blue-300 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200 text-sm">
              {info}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === 'bootstrap' || mode === 'register') && (
              <>
                <div>
                  <label htmlFor="auth-display-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-username" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Username
                    </label>
                    <input
                      id="auth-username"
                      type="text"
                      autoComplete="username"
                      required
                      minLength={3}
                      value={username}
                      onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
                      placeholder="username"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </>
            )}

            {mode === 'login' && (
              <div>
                <label htmlFor="auth-identifier" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Email or Username
                </label>
                <input
                  id="auth-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="name@company.com or username"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {mode !== 'reset' && (
              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    minLength={mode === 'login' ? 1 : 8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? 'Enter password' : 'Minimum 8 characters'}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'reset' && resetStep === 'request' && (
              <div>
                <label htmlFor="reset-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  SOUL ID Email
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {mode === 'reset' && resetStep === 'confirm' && (
              <>
                <div>
                  <label htmlFor="reset-token" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Recovery Token
                  </label>
                  <input
                    id="reset-token"
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste recovery token"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="reset-new-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    New Password
                  </label>
                  <input
                    id="reset-new-password"
                    type="password"
                    required
                    minLength={8}
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-medium text-sm transition-colors"
            >
              {mode === 'bootstrap' && <ShieldCheck className="w-4 h-4" />}
              {mode === 'reset' && <KeyRound className="w-4 h-4" />}
              {mode === 'register' && <MailCheck className="w-4 h-4" />}
              {mode === 'login' && <LogIn className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Please wait...'
                  : mode === 'bootstrap'
                  ? 'Claim Admin & Enter Workspace'
                  : mode === 'register'
                  ? 'Create SOUL ID'
                  : mode === 'reset'
                  ? resetStep === 'request'
                    ? 'Generate Reset Token'
                    : 'Confirm Password Reset'
                  : 'Sign In to Workspace'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Alternative Instant Sign-In Options */}
          <div className="mt-6">
            <div className="relative flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              <span className="px-3 bg-white dark:bg-[#0D1017] whitespace-nowrap">Or sign-in options</span>
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={handleGuestEntry}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-blue-600 dark:hover:border-blue-500 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Guest Workspace</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMode(mode === 'register' ? 'login' : 'register');
                  setError('');
                  setInfo('');
                }}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131722] hover:border-blue-600 dark:hover:border-blue-500 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <MailCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{mode === 'register' ? 'Existing Account' : 'New SOUL ID'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
