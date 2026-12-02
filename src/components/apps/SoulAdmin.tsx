import React, { useEffect, useState } from 'react';
import { Shield, Users, HardDrive, Activity, Settings, Search, Cloud, CheckCircle2, AlertTriangle, Download } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { SOUL_APPS, formatBytes } from '../../lib/appsRegistry';
import { useAuth } from '../../contexts/AuthContext';
import type { AppId, UserRole } from '../../types/workspace';

interface AdminUser {
  id: string;
  email: string;
  username: string;
  display_name: string;
  role: UserRole;
  status: 'active' | 'suspended';
  storage: { totalBytes: number; quotaBytes: number };
}

interface AdminOverview {
  users: AdminUser[];
  stats: {
    userCount: number;
    totalDocs: number;
    totalSheets: number;
    totalSlides: number;
    totalFiles: number;
    totalDriveBytes: number;
  };
  auditLogs: Array<{
    id: string;
    actor_email: string;
    action: string;
    target_type: string;
    created_at: string;
  }>;
  systemConfig: {
    workspaceName: string;
    disabledApps: AppId[];
  };
}

export function SoulAdmin() {
  const { user, systemConfig, refreshSession } = useAuth();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [workspaceName, setWorkspaceName] = useState('');
  const [disabledApps, setDisabledApps] = useState<AppId[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAdmin = async () => {
    setError('');
    try {
      const res = await apiFetch<AdminOverview>('/api/admin/overview');
      setData(res);
      setWorkspaceName(res.systemConfig.workspaceName);
      setDisabledApps(res.systemConfig.disabledApps);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console.');
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const handleUpdateUser = async (id: string, patch: { role?: UserRole; status?: 'active' | 'suspended' }) => {
    setError('');
    try {
      await apiFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const handleSaveSystemConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/admin/config', {
        method: 'PUT',
        body: JSON.stringify({ workspaceName, disabledApps }),
      });
      await refreshSession();
      setNotice('System configuration updated.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save configuration.');
    }
  };

  const handleDownloadBackup = async () => {
    setError('');
    try {
      const res = await apiFetch<{ backup: unknown }>('/api/admin/backup');
      const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `soul-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setNotice('Workspace governance backup exported cleanly.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup export failed.');
    }
  };

  if (error && !data) {
    return (
      <div className="flex-1 bg-[#F3F4F6] dark:bg-[#0D1017] p-8 flex items-center justify-center">
        <div className="max-w-md w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 text-center space-y-2">
          <Shield className="w-10 h-10 text-red-500 mx-auto" />
          <h2 className="font-display text-lg font-bold">Access Restricted</h2>
          <p className="text-sm text-slate-500">{error}</p>
        </div>
      </div>
    );
  }

  const filteredUsers = (data?.users || []).filter((u) => {
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return (
      u.display_name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  const filteredLogs = (data?.auditLogs || []).filter((log) => {
    if (!auditFilter.trim()) return true;
    const q = auditFilter.toLowerCase();
    return (
      log.action.toLowerCase().includes(q) ||
      (log.actor_email || '').toLowerCase().includes(q) ||
      log.target_type.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 bg-[#F3F4F6] dark:bg-[#0D1017] overflow-y-auto">
      <div className="p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">SOUL Admin Center</h1>
            <p className="text-sm text-slate-500">Server-verified governance, RBAC, storage telemetry, deployment readiness, and audit logs.</p>
          </div>
          {user?.role === 'Super Administrator' && (
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="px-4 py-2 rounded-md bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export System Backup JSON
            </button>
          )}
        </div>

        {error && <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-600 text-xs">{error}</div>}
        {notice && <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-600 text-xs">{notice}</div>}

        {data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-[#0078D4]" /> SOUL IDs</div>
                <div className="text-2xl font-display font-bold mt-1 tabular-nums">{data.stats.userCount}</div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4">
                <div className="text-xs text-slate-500">Workspace Artifacts</div>
                <div className="text-2xl font-display font-bold mt-1 tabular-nums">
                  {data.stats.totalDocs + data.stats.totalSheets + data.stats.totalSlides}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4">
                <div className="text-xs text-slate-500 flex items-center gap-1.5"><HardDrive className="w-3.5 h-3.5 text-[#0364B8]" /> Drive Files</div>
                <div className="text-2xl font-display font-bold mt-1 tabular-nums">{data.stats.totalFiles}</div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4">
                <div className="text-xs text-slate-500">Drive Bytes Used</div>
                <div className="text-2xl font-display font-bold mt-1 tabular-nums">{formatBytes(data.stats.totalDriveBytes)}</div>
              </div>
            </div>

            {/* Vercel & Supabase Deployment Readiness */}
            <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 space-y-3">
              <div className="flex items-center gap-2 font-display font-semibold text-sm">
                <Cloud className="w-4 h-4 text-[#0078D4]" />
                <span>Vercel & Cloud Integration Readiness</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0D1017] border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex items-center justify-between font-semibold">
                    <span>Vercel Serverless API</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  </div>
                  <p className="text-slate-500">Configured via <code className="font-mono">/api/index.ts</code> and <code className="font-mono">vercel.json</code>.</p>
                </div>

                <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0D1017] border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex items-center justify-between font-semibold">
                    <span>Database Persistence</span>
                    {systemConfig.capabilities.postgresConfigured || systemConfig.capabilities.supabaseConfigured ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                    )}
                  </div>
                  <p className="text-slate-500">
                    {systemConfig.capabilities.postgresConfigured
                      ? 'PostgreSQL / Supabase URL detected.'
                      : 'SQLite local mode (ephemeral /tmp on Vercel). Set DATABASE_URL & SUPABASE_* for persistent Vercel production.'}
                  </p>
                </div>

                <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0D1017] border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex items-center justify-between font-semibold">
                    <span>SOUL AI (Pollinations)</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  </div>
                  <p className="text-slate-500">
                    {systemConfig.capabilities.geminiConfigured
                      ? 'Pollinations active + GEMINI_API_KEY configured.'
                      : 'Pollinations zero-key AI active. Optional: add GEMINI_API_KEY.'}
                  </p>
                </div>

                <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0D1017] border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex items-center justify-between font-semibold">
                    <span>SOUL Mail SMTP</span>
                    {systemConfig.capabilities.smtpConfigured ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                    )}
                  </div>
                  <p className="text-slate-500">
                    {systemConfig.capabilities.smtpConfigured ? 'SMTP relay active.' : 'Add SMTP_HOST/USER/PASS for external mail delivery.'}
                  </p>
                </div>
              </div>
            </section>

            {/* User Management */}
            <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="font-display font-semibold text-sm">User & Role Management</span>
                <div className="relative text-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filter users..."
                    className="pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-[#0D1017] border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">User</th>
                      <th className="px-4 py-2.5">Email</th>
                      <th className="px-4 py-2.5">Role</th>
                      <th className="px-4 py-2.5">Storage</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-2.5 font-medium">{u.display_name} (@{u.username})</td>
                        <td className="px-4 py-2.5 text-slate-500">{u.email}</td>
                        <td className="px-4 py-2.5">
                          <select
                            aria-label={`Role for ${u.username}`}
                            value={u.role}
                            disabled={u.id === user?.id}
                            onChange={(e) => handleUpdateUser(u.id, { role: e.target.value as UserRole })}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                          >
                            <option value="Super Administrator">Super Administrator</option>
                            <option value="Workspace Administrator">Workspace Administrator</option>
                            <option value="Member">Member</option>
                            <option value="Guest">Guest</option>
                          </select>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-500">{formatBytes(u.storage.totalBytes)}</td>
                        <td className="px-4 py-2.5">
                          <select
                            aria-label={`Status for ${u.username}`}
                            value={u.status}
                            disabled={u.id === user?.id}
                            onChange={(e) => handleUpdateUser(u.id, { status: e.target.value as 'active' | 'suspended' })}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                          >
                            <option value="active">Active</option>
                            <option value="suspended">Suspended</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* System Configuration (Super Admin) */}
            {user?.role === 'Super Administrator' && (
              <form onSubmit={handleSaveSystemConfig} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 space-y-4">
                <div className="flex items-center gap-2 font-display font-semibold text-sm">
                  <Settings className="w-4 h-4 text-[#0078D4]" />
                  <span>System & Application Availability</span>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Workspace Organization Name</label>
                  <input
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    className="w-full max-w-md px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
                  />
                </div>
                <div>
                  <div className="text-xs font-medium mb-2">Enabled Modules (uncheck to disable workspace-wide)</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {SOUL_APPS.filter((a) => a.id !== 'home').map((app) => {
                      const enabled = !disabledApps.includes(app.id);
                      return (
                        <label key={app.id} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) => {
                              if (e.target.checked) setDisabledApps((prev) => prev.filter((id) => id !== app.id));
                              else setDisabledApps((prev) => [...prev, app.id]);
                            }}
                          />
                          <span>{app.shortName}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <button type="submit" className="px-4 py-2 rounded-md bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium">
                  Save System Settings
                </button>
              </form>
            )}

            {/* Security Audit Logs */}
            <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-display font-semibold text-sm">
                  <Activity className="w-4 h-4 text-[#0078D4]" />
                  <span>Security Audit Trail</span>
                </div>
                <div className="relative text-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value)}
                    placeholder="Filter audit events..."
                    className="pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  />
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
                {filteredLogs.map((log) => (
                  <div key={log.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <span className="font-mono font-semibold">{log.action}</span>
                      <span className="text-slate-500 ml-2">{log.actor_email || 'system'} · {log.target_type}</span>
                    </div>
                    <span className="text-slate-400 tabular-nums">{new Date(log.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
