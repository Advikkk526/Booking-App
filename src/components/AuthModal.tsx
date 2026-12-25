import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { UserRole } from '../../packages/shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';

export const AuthModal: React.FC = () => {
  const { authModalOpen, authModalMode, closeAuthModal, login, register, api } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(authModalMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('customer');

  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');
  const [resetToken, setResetToken] = useState('');
  const [devResetHint, setDevResetHint] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setMode(authModalMode);
    setError(null);
    setNotice(null);
    setResetStage('request');
    setDevResetHint(null);
  }, [authModalMode, authModalOpen]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else if (mode === 'register') {
        await register({ name, email, password, role, phone });
      } else if (resetStage === 'request') {
        const res = await api.auth.requestPasswordReset(email);
        setNotice(res.message);
        if (res.devResetToken) {
          setDevResetHint(res.devResetToken);
          setResetToken(res.devResetToken);
        }
        setResetStage('confirm');
      } else {
        const res = await api.auth.confirmPasswordReset({ email, token: resetToken, newPassword });
        setNotice(res.message);
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (demoEmail: string, demoPassword: string) => {
    setError(null);
    setLoading(true);
    try {
      await login(demoEmail, demoPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-[var(--cova-border)]">
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl font-semibold text-[var(--cova-text)]">
              {mode === 'login' && 'Sign in to Cova'}
              {mode === 'register' && 'Create your account'}
              {mode === 'reset' && 'Reset your password'}
            </h2>
            <p className="mt-1 text-sm text-[var(--cova-text-muted)]">
              {mode === 'login' && 'Manage bookings, sandbox payments, and live chats.'}
              {mode === 'register' && 'Join as a customer to book or as a provider to host.'}
              {mode === 'reset' && 'Request a one-time reset token to update your password.'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[var(--cova-text-muted)] hover:bg-[var(--cova-surface-muted)] hover:text-[var(--cova-text)] transition-colors cursor-pointer"
            aria-label="Close sign in dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {/* Mode segmented tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--cova-surface-muted)] mb-5">
            {(['login', 'register', 'reset'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setError(null);
                  setNotice(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  mode === tab
                    ? 'bg-[var(--cova-surface)] text-[var(--cova-text)] shadow-xs'
                    : 'text-[var(--cova-text-secondary)] hover:text-[var(--cova-text)]'
                }`}
              >
                {tab === 'login' ? 'Sign in' : tab === 'register' ? 'Sign up' : 'Reset'}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-[var(--cova-danger-soft)] px-4 py-3 text-sm text-[var(--cova-danger)]">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 rounded-xl bg-[var(--cova-success-soft)] px-4 py-3 text-sm text-[var(--cova-success)]">
              {notice}
              {devResetHint && (
                <p className="mt-2 font-mono-num text-xs break-all text-[var(--cova-text)]">
                  Sandbox token: {devResetHint}
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                    Account role
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['customer', 'provider'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`h-10 rounded-xl border text-xs font-medium capitalize transition-colors cursor-pointer ${
                          role === r
                            ? 'border-[var(--cova-accent)] bg-[var(--cova-accent-soft)] text-[var(--cova-accent-hover)]'
                            : 'border-[var(--cova-border)] text-[var(--cova-text-secondary)] hover:bg-[var(--cova-surface-muted)]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                  Phone (optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (415) 555-0100"
                  className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register') && (
              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
                  className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                />
              </div>
            )}

            {mode === 'reset' && resetStage === 'confirm' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                    Reset token
                  </label>
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-xs font-mono-num text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                    New password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                ? 'Create account'
                : resetStage === 'request'
                ? 'Send reset token'
                : 'Update password'}
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-6 pt-5 border-t border-[var(--cova-border)]">
              <p className="text-xs text-[var(--cova-text-muted)] mb-3">
                Quick access with seeded sample accounts
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin('maya.patel@cova.example', 'CovaDemo!2026')}
                  className="text-left px-3 py-2.5 rounded-xl border border-[var(--cova-border)] hover:bg-[var(--cova-surface-muted)] transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[var(--cova-text)]">Maya Patel</div>
                  <div className="text-xs text-[var(--cova-text-muted)]">Customer</div>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin('elena.roberts@cova.example', 'CovaHost!2026')}
                  className="text-left px-3 py-2.5 rounded-xl border border-[var(--cova-border)] hover:bg-[var(--cova-surface-muted)] transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[var(--cova-text)]">Elena Roberts</div>
                  <div className="text-xs text-[var(--cova-text-muted)]">Provider</div>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => quickLogin('admin@cova.example', 'CovaAdmin!2026')}
                  className="text-left px-3 py-2.5 rounded-xl border border-[var(--cova-border)] hover:bg-[var(--cova-surface-muted)] transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[var(--cova-text)]">Nadia Alvarez</div>
                  <div className="text-xs text-[var(--cova-text-muted)]">Admin</div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
