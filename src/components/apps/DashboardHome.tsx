import React, { useEffect, useState } from 'react';
import {
  Grid,
  FileText,
  Table2,
  Presentation,
  HardDrive,
  CheckSquare,
  Calendar,
  ArrowRight,
  PinOff,
  NotebookPen,
  ClipboardList,
  Check,
  Sun,
  Moon,
  Sparkles,
  Send,
  Star,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { apiFetch } from '../../lib/api';
import { formatBytes, getAppMeta } from '../../lib/appsRegistry';
import { SoulAppLogo } from '../common/SoulAppLogo';
import type { AppId } from '../../types/workspace';

interface DashboardHomeProps {
  onSelectApp: (app: AppId, itemId?: string) => void;
  onOpenLauncher: () => void;
}

interface OverviewPayload {
  recentDocuments: Array<{ id: string; title: string; app: AppId; updated_at: string; word_count?: number }>;
  recentFiles: Array<{ id: string; name: string; item_type: string; size_bytes: number; updated_at: string }>;
  upcomingTasks: Array<{ id: string; title: string; status: string; priority: string; due_date: string }>;
  upcomingEvents: Array<{ id: string; title: string; start_iso: string; color: string }>;
  storage: { driveBytes: number; docsBytes: number; totalBytes: number; quotaBytes: number };
}

export function DashboardHome({ onSelectApp, onOpenLauncher }: DashboardHomeProps) {
  const { user, preferences, systemConfig, updatePreferences, toggleFavoriteDoc } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [docFilter, setDocFilter] = useState<'all' | 'writer' | 'sheets' | 'slides'>('all');
  const [quickAiPrompt, setQuickAiPrompt] = useState('');
  const [quickAiReply, setQuickAiReply] = useState('');
  const [quickAiBusy, setQuickAiBusy] = useState(false);

  const loadOverview = () => {
    apiFetch<OverviewPayload>('/api/workspace/overview')
      .then((data) => setOverview(data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const pinned = preferences.pinnedApps
    .filter((id) => !systemConfig.disabledApps.includes(id))
    .map((id) => getAppMeta(id));

  const recentApps = preferences.recentApps
    .filter((id) => !systemConfig.disabledApps.includes(id))
    .map((id) => getAppMeta(id));

  const storage = overview?.storage || {
    driveBytes: 0,
    docsBytes: 0,
    totalBytes: 0,
    quotaBytes: user?.storage_quota_bytes || 1073741824,
  };
  const usedPct = Math.min(100, Math.round((storage.totalBytes / Math.max(1, storage.quotaBytes)) * 100));

  const quickCreateDoc = async (kind: 'writer' | 'sheets' | 'slides' | 'meeting' | 'forms' | 'notes') => {
    if (kind === 'writer') {
      const res = await apiFetch<{ document: { id: string } }>('/api/docs', {
        method: 'POST',
        body: JSON.stringify({ title: 'Untitled Document' }),
      });
      onSelectApp('writer', res.document.id);
    } else if (kind === 'meeting') {
      const res = await apiFetch<{ document: { id: string } }>('/api/docs', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Team Sync Notes',
          content_html: '<h1>Team Sync Notes</h1><h2>Agenda</h2><ul><li>Key updates</li><li>Decisions & Owners</li></ul>',
        }),
      });
      onSelectApp('writer', res.document.id);
    } else if (kind === 'sheets') {
      const res = await apiFetch<{ spreadsheet: { id: string } }>('/api/sheets', {
        method: 'POST',
        body: JSON.stringify({ title: 'Untitled Workbook' }),
      });
      onSelectApp('sheets', res.spreadsheet.id);
    } else if (kind === 'slides') {
      const res = await apiFetch<{ presentation: { id: string } }>('/api/slides', {
        method: 'POST',
        body: JSON.stringify({ title: 'Untitled Presentation' }),
      });
      onSelectApp('slides', res.presentation.id);
    } else {
      onSelectApp(kind);
    }
  };

  const toggleTaskDone = async (taskId: string) => {
    await apiFetch(`/api/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'done' }),
    });
    loadOverview();
  };

  const filteredDocs = (overview?.recentDocuments || []).filter(
    (d) => docFilter === 'all' || d.app === docFilter
  );

  const handleQuickAiAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAiPrompt.trim() || quickAiBusy) return;
    setQuickAiBusy(true);
    setQuickAiReply('');
    try {
      const res = await apiFetch<{ text: string }>('/api/ai/assist', {
        method: 'POST',
        body: JSON.stringify({ mode: 'chat', prompt: quickAiPrompt.trim() }),
      });
      setQuickAiReply(res.text);
    } catch {
      setQuickAiReply('Open SOUL AI for full multi-turn assistance and image generation.');
    } finally {
      setQuickAiBusy(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-7">
      {/* Microsoft 365 Style Welcome Header + Quick Templates */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#161A24] p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {user?.display_name}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {systemConfig.workspaceName} · {preferences.activeWorkspace || 'SOUL Core'} · Unified SOUL ID & 16 Integrated Applications
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = theme === 'dark' ? 'light' : 'dark';
                toggleTheme();
                updatePreferences({ ...preferences, theme: next });
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8F9FA] dark:bg-[#1E2432] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-blue-600" />}
              <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenLauncher}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Grid className="w-3.5 h-3.5" />
              <span>All 16 Apps</span>
            </button>
          </div>
        </div>

        {/* Inline Pollinations AI Assistant Bar */}
        <form onSubmit={handleQuickAiAsk} className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-[#F8FAFC] dark:bg-[#11151F] p-2.5 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 pl-2 text-xs font-semibold text-[#0078D4] dark:text-blue-400 shrink-0">
            <Sparkles className="w-4 h-4" />
            <span>SOUL AI</span>
          </div>
          <input
            type="text"
            value={quickAiPrompt}
            onChange={(e) => setQuickAiPrompt(e.target.value)}
            placeholder="Ask Pollinations AI to draft a memo, formula, or meeting agenda..."
            className="flex-1 min-w-[220px] px-3 py-1.5 bg-white dark:bg-[#161A24] rounded-lg border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-[#0078D4]/40"
          />
          <button
            type="submit"
            disabled={quickAiBusy || !quickAiPrompt.trim()}
            className="px-3 py-1.5 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{quickAiBusy ? 'Thinking...' : 'Ask AI'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectApp('ai')}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] hover:border-[#0078D4] text-xs font-medium whitespace-nowrap shrink-0"
          >
            Open Studio
          </button>
        </form>

        {quickAiReply && (
          <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/25 p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between font-semibold text-[#0078D4] dark:text-blue-300">
              <span>Pollinations Response</span>
              <button type="button" onClick={() => setQuickAiReply('')} className="text-slate-400 hover:text-slate-600">Dismiss</button>
            </div>
            <div className="whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-200">{quickAiReply}</div>
          </div>
        )}

        {/* Create from Template Strip */}
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
            Create New
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { id: 'writer', logo: 'writer' as AppId, title: 'Blank Document', sub: 'SOUL Writer' },
              { id: 'meeting', logo: 'writer' as AppId, title: 'Meeting Brief', sub: 'Writer Template' },
              { id: 'sheets', logo: 'sheets' as AppId, title: 'Workbook', sub: 'SOUL Sheets' },
              { id: 'slides', logo: 'slides' as AppId, title: 'Presentation', sub: 'SOUL Slides' },
              { id: 'notes', logo: 'notes' as AppId, title: 'Notebook Page', sub: 'SOUL Notes' },
              { id: 'forms', logo: 'forms' as AppId, title: 'Survey Form', sub: 'SOUL Forms' },
            ].map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => quickCreateDoc(tpl.id as 'writer' | 'sheets' | 'slides' | 'meeting' | 'forms' | 'notes')}
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-[#F9FAFB] dark:bg-[#1B202C] hover:border-[#0078D4]/60 hover:bg-white dark:hover:bg-[#202636] transition-all text-left"
              >
                <SoulAppLogo id={tpl.logo} size={32} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{tpl.title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{tpl.sub}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Pinned Applications */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-base font-semibold">Pinned Applications</h2>
          <button
            type="button"
            onClick={onOpenLauncher}
            className="text-xs font-medium text-[#0078D4] dark:text-blue-400 hover:underline"
          >
            Customize pins
          </button>
        </div>
        {pinned.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500">
            No pinned applications. Open the Application Launcher to pin tools here.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {pinned.map((app) => (
              <div
                key={app.id}
                className="group relative rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#161A24] p-3.5 hover:border-[#0078D4]/60 hover:shadow-md transition-all"
              >
                <button
                  type="button"
                  aria-label={`Unpin ${app.name}`}
                  onClick={() =>
                    updatePreferences({
                      pinnedApps: preferences.pinnedApps.filter((id) => id !== app.id),
                    })
                  }
                  className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity"
                >
                  <PinOff className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectApp(app.id)}
                  className="w-full flex flex-col items-start text-left gap-2.5"
                >
                  <SoulAppLogo id={app.id} size={36} />
                  <span className="text-xs font-semibold truncate w-full">{app.shortName}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recently Opened Apps */}
      {recentApps.length > 0 && (
        <section>
          <h2 className="font-display text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2.5">Recently Opened</h2>
          <div className="flex flex-wrap gap-2">
            {recentApps.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => onSelectApp(app.id)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161A24] hover:border-[#0078D4]/60 text-xs font-medium transition-colors"
              >
                <SoulAppLogo id={app.id} size={20} />
                <span>{app.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Starred Favorites */}
      {(preferences.favoriteDocs || []).length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="font-display text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
              <span>Starred Favorites</span>
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">{(preferences.favoriteDocs || []).length} saved</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(preferences.favoriteDocs || []).map((fav) => (
              <div
                key={`${fav.app}-${fav.id}`}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#161A24] hover:border-[#0078D4]/60 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectApp(fav.app, fav.id)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                >
                  <SoulAppLogo id={fav.app} size={24} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{fav.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{getAppMeta(fav.app).name}</div>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`Unstar ${fav.title}`}
                  onClick={() => toggleFavoriteDoc(fav)}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-500 shrink-0"
                >
                  <Star className="w-3.5 h-3.5 fill-amber-500" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Bento Grid: Quick Access Recent Docs + Storage & Focus Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#161A24] overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-base font-semibold">Quick Access</h2>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0D1017] text-[11px]">
                {([
                  ['all', 'All'],
                  ['writer', 'Writer'],
                  ['sheets', 'Sheets'],
                  ['slides', 'Slides'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDocFilter(key)}
                    className={`px-2.5 py-1 rounded-md font-medium ${
                      docFilter === key ? 'bg-white dark:bg-[#1E2432] shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectApp('writer')}
              className="text-xs font-medium text-[#0078D4] dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <span>Open Writer</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-11 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No matching documents yet. Use Create New above to start writing or modeling.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredDocs.map((doc) => {
                const meta = getAppMeta(doc.app);
                const isFav = (preferences.favoriteDocs || []).some(
                  (f) => f.id === doc.id && f.app === doc.app
                );
                return (
                  <div
                    key={`${doc.app}-${doc.id}`}
                    className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectApp(doc.app, doc.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <SoulAppLogo id={doc.app} size={32} />
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{doc.title}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {meta.name} · Updated {new Date(doc.updated_at).toLocaleDateString()}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {doc.word_count !== undefined ? `${doc.word_count} words` : 'Open'}
                      </span>
                      <button
                        type="button"
                        aria-label={isFav ? `Remove ${doc.title} from favorites` : `Add ${doc.title} to favorites`}
                        onClick={() => toggleFavoriteDoc({ id: doc.id, app: doc.app, title: doc.title })}
                        className={`p-1.5 rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors ${
                          isFav ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-500' : ''}`} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="space-y-6">
          {/* Storage */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#161A24] p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#0364B8] text-white flex items-center justify-center">
                  <HardDrive className="w-3.5 h-3.5" />
                </span>
                <h2 className="font-display text-base font-semibold">SOUL Drive Storage</h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectApp('drive')}
                className="text-xs font-medium text-[#0078D4] dark:text-blue-400 hover:underline"
              >
                Manage
              </button>
            </div>
            <div className="text-2xl font-display font-bold tabular-nums">
              {formatBytes(storage.totalBytes)}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                of {formatBytes(storage.quotaBytes)}
              </span>
            </div>
            <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#0078D4] rounded-full transition-all"
                style={{ width: `${Math.max(usedPct, storage.totalBytes > 0 ? 2 : 0)}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>Drive files: {formatBytes(storage.driveBytes)}</span>
              <span>Docs & data: {formatBytes(storage.docsBytes)}</span>
            </div>
          </section>

          {/* My Day Focus Queue */}
          <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#161A24] p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">My Day Queue</h2>
              <button
                type="button"
                onClick={() => onSelectApp('tasks')}
                className="text-xs font-medium text-[#0078D4] dark:text-blue-400 hover:underline"
              >
                Open Tasks
              </button>
            </div>

            {overview?.upcomingTasks && overview.upcomingTasks.length > 0 ? (
              <div className="space-y-2">
                {overview.upcomingTasks.slice(0, 4).map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 text-xs py-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        aria-label={`Mark ${t.title} complete`}
                        onClick={() => toggleTaskDone(t.id)}
                        className="w-4 h-4 rounded border border-slate-300 dark:border-slate-600 hover:border-[#008272] flex items-center justify-center shrink-0"
                      >
                        <Check className="w-3 h-3 opacity-0 hover:opacity-100 text-[#008272]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectApp('tasks')}
                        className="truncate text-left hover:text-[#0078D4] dark:hover:text-blue-400"
                      >
                        {t.title}
                      </button>
                    </div>
                    <span className="text-slate-400 shrink-0 capitalize">{t.priority}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <CheckSquare className="w-4 h-4 text-emerald-500" />
                <span>All caught up!</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">Upcoming Schedule</span>
                <button
                  type="button"
                  onClick={() => onSelectApp('calendar')}
                  className="text-xs text-[#0078D4] dark:text-blue-400 hover:underline"
                >
                  Calendar
                </button>
              </div>
              {overview?.upcomingEvents && overview.upcomingEvents.length > 0 ? (
                <div className="space-y-2">
                  {overview.upcomingEvents.slice(0, 3).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectApp('calendar')}
                      className="w-full flex items-center justify-between gap-2 text-left text-xs py-1 hover:text-[#0078D4] dark:hover:text-blue-400"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Calendar className="w-3.5 h-3.5 text-[#0078D4] shrink-0" />
                        <span className="truncate">{ev.title}</span>
                      </span>
                      <span className="text-slate-400 tabular-nums shrink-0">
                        {new Date(ev.start_iso).toLocaleDateString()}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No upcoming events.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
