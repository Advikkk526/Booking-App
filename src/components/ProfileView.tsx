import React, { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import type { UserRole } from '../../packages/shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { getInitials } from '../lib/format.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export const ProfileView: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const { api, user, setUser, logout, openAuthModal } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [role, setRole] = useState<UserRole>('customer');
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [pushNotifications, setPushNotifications] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone);
    setLocation(user.location);
    setBio(user.bio);
    setAvatarUrl(user.avatarUrl);
    setRole(user.role);
    setEmailNotifications(user.emailNotifications);
    setPushNotifications(user.pushNotifications);
  }, [user]);

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Account &amp; Profile</h1>
        <p className="mt-2 text-sm text-[var(--cova-text-secondary)] max-w-md mx-auto">
          Sign in or register to edit your profile, switch roles, and manage notification hooks.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-6 h-11 px-6 rounded-xl bg-[var(--cova-accent)] text-white text-sm font-medium cursor-pointer"
        >
          Sign in
        </button>
      </section>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await api.profile.update({
        name,
        phone,
        location,
        bio,
        avatarUrl,
        ...(user.role !== 'admin' ? { role } : {}),
        emailNotifications,
        pushNotifications,
      });
      setUser(res.user);
      onToast('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-[820px] mx-auto px-5 sm:px-8 py-8 sm:py-12">
      <div className="flex items-center justify-between gap-4 pb-6 border-b border-[var(--cova-border)]">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--cova-accent)] text-white font-display text-xl font-semibold flex items-center justify-center overflow-hidden shrink-0">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              getInitials(user.name)
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-[var(--cova-text)]">{user.name}</h1>
            <p className="text-xs text-[var(--cova-text-muted)]">
              {user.email} · {user.role === 'provider' ? 'Provider account' : 'Customer account'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="h-10 px-4 rounded-xl border border-[var(--cova-border)] hover:bg-[var(--cova-surface-muted)] text-xs font-medium text-[var(--cova-text)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>

      <form onSubmit={handleSave} className="mt-8 space-y-6">
        {error && (
          <div className="rounded-xl bg-[var(--cova-danger-soft)] px-4 py-3 text-sm text-[var(--cova-danger)]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">Full name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">Phone</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">Location</label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">Avatar URL (optional)</label>
            <input
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">Bio</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm resize-none"
          />
        </div>

        <div className="pt-4 border-t border-[var(--cova-border)]">
          <div className="text-xs font-medium text-[var(--cova-text-secondary)] mb-2.5">Account role</div>
          {user.role === 'admin' ? (
            <p className="text-sm text-[var(--cova-text)]">Administrator (full platform access)</p>
          ) : (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--cova-surface-muted)]">
              {(['customer', 'provider'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`px-4 py-2 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                    role === r
                      ? 'bg-[var(--cova-surface)] text-[var(--cova-text)] shadow-xs'
                      : 'text-[var(--cova-text-secondary)]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-[var(--cova-border)] space-y-3">
          <div className="text-xs font-medium text-[var(--cova-text-secondary)]">Notification hooks</div>
          <label className="flex items-center justify-between gap-4 text-sm text-[var(--cova-text)] cursor-pointer">
            <span>Email receipts &amp; booking updates (Resend hook)</span>
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
              className="w-4 h-4 accent-[var(--cova-accent)]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 text-sm text-[var(--cova-text)] cursor-pointer">
            <span>Mobile push alerts (Expo Push hook)</span>
            <input
              type="checkbox"
              checked={pushNotifications}
              onChange={(e) => setPushNotifications(e.target.checked)}
              className="w-4 h-4 accent-[var(--cova-accent)]"
            />
          </label>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-sm font-medium cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>

          <PWAInstallButton variant="panel" />
        </div>
      </form>
    </section>
  );
};
