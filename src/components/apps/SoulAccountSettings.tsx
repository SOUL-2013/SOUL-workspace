import React, { useEffect, useRef, useState } from 'react';
import { Key, Monitor, Trash2, MailCheck, CheckCircle2, Sun, Moon, Upload, Layers } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';

const AVATAR_PRESETS = [
  '/src/assets/images/avatar_soul_member_1796019923491.jpg',
  'https://api.dicebear.com/9.x/glass/svg?seed=SOUL-Alpha',
  'https://api.dicebear.com/9.x/glass/svg?seed=SOUL-Orbit',
  'https://api.dicebear.com/9.x/shapes/svg?seed=SOUL-Lab',
];

interface SessionRow {
  id: string;
  user_agent: string;
  ip_address: string;
  expires_at: string;
  last_active_at: string;
  current: boolean;
}

export function SoulAccountSettings() {
  const { user, preferences, updatePreferences, refreshSession, logout } = useAuth();

  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
  const [discoverable, setDiscoverable] = useState(user?.privacy_discoverable ?? true);
  const [readReceipts, setReadReceipts] = useState(user?.privacy_read_receipts ?? true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const handleAvatarFile = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        setAvatarUrl(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const loadSessions = async () => {
    try {
      const res = await apiFetch<{ sessions: SessionRow[] }>('/api/auth/sessions');
      setSessions(res.sessions);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          display_name: displayName,
          username,
          avatar_url: avatarUrl,
          privacy_discoverable: discoverable,
          privacy_read_receipts: readReceipts,
        }),
      });
      await refreshSession();
      setStatusMsg('SOUL ID profile and privacy preferences updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    try {
      await apiFetch('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg('Password changed successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  const handleRequestVerification = async () => {
    setErrorMsg('');
    try {
      const res = await apiFetch<{ message: string; verificationToken?: string }>('/api/auth/verify-email/request', {
        method: 'POST',
      });
      if (res.verificationToken) setVerifyToken(res.verificationToken);
      setStatusMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate verification token.');
    }
  };

  const handleConfirmVerification = async () => {
    setErrorMsg('');
    try {
      await apiFetch('/api/auth/verify-email/confirm', {
        method: 'POST',
        body: JSON.stringify({ token: verifyToken }),
      });
      await refreshSession();
      setStatusMsg('Email address verified for SOUL ID.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleRevokeSession = async (id: string) => {
    await apiFetch(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    loadSessions();
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      await logout(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Account deletion failed.');
    }
  };

  return (
    <div className="flex-1 bg-[#F3F4F6] dark:bg-[#0D1017] overflow-y-auto">
      <div className="p-6 lg:p-8 max-w-4xl w-full mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">SOUL ID & Account Settings</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage your unified SOUL identity, appearance theme, security sessions, and privacy preferences.
          </p>
        </div>

        {statusMsg && (
          <div className="px-4 py-3 rounded-md border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-sm">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="px-4 py-3 rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-sm">
            {errorMsg}
          </div>
        )}

        {/* Theme & Appearance */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-3">
          <h2 className="font-display text-base font-semibold">Workspace Appearance</h2>
          <div className="flex flex-wrap gap-3 text-xs">
            <button
              type="button"
              onClick={() => updatePreferences({ theme: 'light' })}
              className={`px-4 py-2.5 rounded-md border flex items-center gap-2 font-medium transition ${
                preferences.theme === 'light'
                  ? 'border-[#0078D4] bg-[#EFF6FC] text-[#0078D4]'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sun className="w-4 h-4" /> Light Mode (Crisp White)
            </button>
            <button
              type="button"
              onClick={() => updatePreferences({ theme: 'dark' })}
              className={`px-4 py-2.5 rounded-md border flex items-center gap-2 font-medium transition ${
                preferences.theme === 'dark'
                  ? 'border-[#0078D4] bg-[#0078D4]/15 text-blue-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Moon className="w-4 h-4" /> Dark Mode (Midnight Slate)
            </button>
          </div>
        </section>

        {/* Profile & Privacy */}
        <form onSubmit={handleSaveProfile} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Profile & Privacy</h2>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">Role: {user?.role}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Display Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
              />
            </div>
          </div>

          {/* Workspace Context */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium">
              <Layers className="w-3.5 h-3.5 text-[#0078D4]" />
              <span>Active Workspace Environment</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {['SOUL Core', 'Engineering', 'Executive'].map((ws) => (
                <button
                  key={ws}
                  type="button"
                  onClick={() => updatePreferences({ activeWorkspace: ws })}
                  className={`px-3 py-1.5 rounded-md border text-xs font-medium ${
                    (preferences.activeWorkspace || 'SOUL Core') === ws
                      ? 'border-[#0078D4] bg-[#EFF6FC] text-[#0078D4] dark:bg-blue-500/15 dark:text-blue-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {ws}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-medium">Profile Avatar (Upload image, choose preset, or paste URL)</label>
            <div className="flex flex-wrap items-center gap-3">
              <img
                src={avatarUrl || AVATAR_PRESETS[0]}
                alt="Avatar preview"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-slate-300 dark:border-slate-700"
              />
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleAvatarFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => avatarFileRef.current?.click()}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Photo
              </button>
              <div className="flex items-center gap-1.5">
                {AVATAR_PRESETS.map((preset, idx) => (
                  <button
                    key={preset}
                    type="button"
                    aria-label={`Use avatar preset ${idx + 1}`}
                    onClick={() => setAvatarUrl(preset)}
                    className={`w-8 h-8 rounded-full overflow-hidden border-2 transition ${
                      avatarUrl === preset ? 'border-[#0078D4]' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={preset} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="/src/assets/images/avatar_soul_member_1796019923491.jpg"
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
            />
          </div>

          <div className="pt-2 space-y-2.5 text-sm">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={discoverable} onChange={(e) => setDiscoverable(e.target.checked)} />
              <span>Allow SOUL Connect members in this workspace to discover my profile</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" checked={readReceipts} onChange={(e) => setReadReceipts(e.target.checked)} />
              <span>Send read receipts in SOUL Connect and SOUL Mail</span>
            </label>
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-md bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium"
          >
            Save Profile Changes
          </button>
        </form>

        {/* Email Verification */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MailCheck className="w-4 h-4 text-[#0078D4]" />
              <h2 className="font-display text-base font-semibold">Email Verification</h2>
            </div>
            {user?.email_verified ? (
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Verified ({user.email})
              </span>
            ) : (
              <span className="text-xs text-amber-600 dark:text-amber-400">Pending Verification</span>
            )}
          </div>
          {!user?.email_verified && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRequestVerification}
                className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Generate Verification Token
              </button>
              <input
                type="text"
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                placeholder="Paste verification token"
                className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleConfirmVerification}
                className="px-3.5 py-2 rounded-md bg-[#0078D4] text-white text-xs font-medium hover:bg-[#106EBE]"
              >
                Verify Email
              </button>
            </div>
          )}
        </section>

        {/* Notification Preferences */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-3">
          <h2 className="font-display text-base font-semibold">Notification Preferences</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            {(['email', 'tasks', 'calendar', 'connect'] as const).map((key) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer capitalize">
                <input
                  type="checkbox"
                  checked={preferences.notificationPrefs[key]}
                  onChange={(e) =>
                    updatePreferences({
                      notificationPrefs: { ...preferences.notificationPrefs, [key]: e.target.checked },
                    })
                  }
                />
                <span>{key}</span>
              </label>
            ))}
          </div>
        </section>

        {/* Password Update */}
        <form onSubmit={handleChangePassword} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Key className="w-4 h-4 text-[#0078D4]" />
            <h2 className="font-display text-base font-semibold">Change Password</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="password"
              required
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="New password (8+ characters)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
          >
            Update Password
          </button>
        </form>

        {/* Active Sessions */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Monitor className="w-4 h-4 text-[#0078D4]" />
            <h2 className="font-display text-base font-semibold">Active Sessions</h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sessions.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {s.user_agent || 'Browser Session'} {s.current ? '(Current session)' : ''}
                  </div>
                  <div className="text-slate-500">
                    IP: {s.ip_address || 'local'} · Last active {new Date(s.last_active_at).toLocaleString()}
                  </div>
                </div>
                {!s.current && (
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(s.id)}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Account Deletion */}
        <form onSubmit={handleDeleteAccount} className="rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#141821] p-6 space-y-3">
          <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
            <Trash2 className="w-4 h-4" />
            <h2 className="font-display text-base font-semibold">Delete SOUL ID Account</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Permanently deletes your SOUL ID, documents, spreadsheets, drive files, and messages. This action cannot be undone.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Confirm password to delete"
              className="px-3 py-2 rounded-md border border-red-300 dark:border-red-800 bg-slate-50 dark:bg-[#0D1017] text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
            >
              Permanently Delete Account
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
