import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Bell,
  HelpCircle,
  Sun,
  Moon,
  Grid,
  Menu,
  X,
  LogOut,
  Settings,
  Shield,
  FileText,
  Table2,
  Presentation,
  CheckSquare,
  Calendar,
  NotebookPen,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowRight,
  Star,
  Keyboard,
  Layers,
  ChevronDown,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { SOUL_APPS, getAppMeta } from '../../lib/appsRegistry';
import { apiFetch } from '../../lib/api';
import { SoulAppLogo } from '../common/SoulAppLogo';
import type { AppId, WorkspaceNotification } from '../../types/workspace';

interface WorkspaceShellProps {
  activeApp: AppId;
  onSelectApp: (app: AppId, itemId?: string) => void;
  onOpenLauncher: () => void;
  children: React.ReactNode;
}

interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  app: AppId;
  updated_at: string;
}

const PRESET_WORKSPACES = ['SOUL Core', 'Engineering', 'Executive'];

export function WorkspaceShell({
  activeApp,
  onSelectApp,
  onOpenLauncher,
  children,
}: WorkspaceShellProps) {
  const { user, systemConfig, logout, updatePreferences, toggleFavoriteDoc, preferences } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCompact, setSidebarCompact] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [waffleOpen, setWaffleOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [customWsName, setCustomWsName] = useState('');
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const chordRef = useRef<string | null>(null);
  const chordTimerRef = useRef<number | null>(null);

  const isAdmin = user?.role === 'Super Administrator' || user?.role === 'Workspace Administrator';
  const visibleApps = SOUL_APPS.filter(
    (app) => !systemConfig.disabledApps.includes(app.id)
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        setWaffleOpen(false);
        setCreateMenuOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setFavoritesOpen(false);
        setWorkspaceMenuOpen(false);
        setSearchOpen(false);
        setShortcutsOpen(false);
        setHelpOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      const key = e.key.toLowerCase();
      if (chordRef.current === 'g') {
        chordRef.current = null;
        if (chordTimerRef.current) window.clearTimeout(chordTimerRef.current);
        const map: Record<string, AppId> = {
          h: 'home',
          w: 'writer',
          s: 'sheets',
          p: 'slides',
          m: 'mail',
          d: 'drive',
          c: 'calendar',
          t: 'connect',
          n: 'notes',
          k: 'tasks',
          a: 'ai',
        };
        if (map[key]) {
          e.preventDefault();
          onSelectApp(map[key]);
        }
        return;
      }

      if (key === 'g') {
        chordRef.current = 'g';
        if (chordTimerRef.current) window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = window.setTimeout(() => {
          chordRef.current = null;
        }, 1200);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onSelectApp]);

  const loadNotifications = async () => {
    try {
      const res = await apiFetch<{ notifications: WorkspaceNotification[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [activeApp]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ results: SearchHit[] }>(
          `/api/workspace/search?q=${encodeURIComponent(q)}`
        );
        const appMatches: SearchHit[] = SOUL_APPS.filter((a) =>
          a.name.toLowerCase().includes(q.toLowerCase()) ||
          a.description.toLowerCase().includes(q.toLowerCase())
        ).map((a) => ({
          id: a.id,
          title: a.name,
          subtitle: 'SOUL Application',
          app: a.id,
          updated_at: '',
        }));
        setSearchResults([...appMatches, ...res.results]);
      } catch {
        setSearchResults([]);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  const handleQuickCreate = async (type: 'writer' | 'sheets' | 'slides' | 'tasks' | 'notes' | 'calendar') => {
    setCreateMenuOpen(false);
    try {
      if (type === 'writer') {
        const res = await apiFetch<{ document: { id: string } }>('/api/docs', {
          method: 'POST',
          body: JSON.stringify({ title: 'Untitled Document' }),
        });
        onSelectApp('writer', res.document.id);
      } else if (type === 'sheets') {
        const res = await apiFetch<{ spreadsheet: { id: string } }>('/api/sheets', {
          method: 'POST',
          body: JSON.stringify({ title: 'Untitled Workbook' }),
        });
        onSelectApp('sheets', res.spreadsheet.id);
      } else if (type === 'slides') {
        const res = await apiFetch<{ presentation: { id: string } }>('/api/slides', {
          method: 'POST',
          body: JSON.stringify({ title: 'Untitled Presentation' }),
        });
        onSelectApp('slides', res.presentation.id);
      } else {
        onSelectApp(type);
      }
    } catch {
      onSelectApp(type);
    }
  };

  const setExplicitTheme = (next: 'light' | 'dark') => {
    if (theme !== next) {
      toggleTheme();
    }
    updatePreferences({ ...preferences, theme: next });
  };

  const activeMeta =
    activeApp === 'settings'
      ? {
          id: 'settings' as AppId,
          name: 'SOUL ID Settings',
        }
      : getAppMeta(activeApp);

  const waffleAppIds: AppId[] = ['mail', 'writer', 'sheets', 'slides', 'drive', 'connect', 'notes', 'calendar', 'database', 'tasks', 'forms', 'ai'];
  const waffleApps = waffleAppIds
    .map((id) => visibleApps.find((a) => a.id === id))
    .filter((a): a is (typeof visibleApps)[number] => Boolean(a));

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F5F7] dark:bg-[#0D1017] text-slate-900 dark:text-slate-100">
      {/* Microsoft 365 Style Top Suite Bar */}
      <header className="h-13 px-2.5 sm:px-3 lg:px-4 border-b border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#141821]/95 backdrop-blur-md flex items-center justify-between gap-1.5 sm:gap-3 sticky top-0 z-40 no-print">
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 relative">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileNavOpen(true)}
            className="lg:hidden p-1.5 sm:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          {/* 9-Dot Waffle Quick Switcher */}
          <button
            type="button"
            onClick={() => {
              setWaffleOpen((v) => !v);
              setCreateMenuOpen(false);
              setNotifOpen(false);
              setProfileOpen(false);
            }}
            aria-label="Open application launcher"
            aria-expanded={waffleOpen}
            title="SOUL App Launcher (All 16 Apps)"
            className={`p-1.5 sm:p-2 rounded-lg transition-colors shrink-0 ${
              waffleOpen
                ? 'bg-[#EFF6FC] text-[#0078D4] dark:bg-blue-500/20 dark:text-blue-400'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Grid className="w-4 h-4" />
          </button>

          {/* Floating Waffle Quick App Popover matching video 00:16 */}
          {waffleOpen && (
            <div className="absolute left-0 top-11 w-[310px] rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#1F1F1F] shadow-2xl p-4 z-50">
              <div className="flex items-center justify-between mb-3">
                <span className="font-display text-sm font-semibold">Apps</span>
                <button
                  type="button"
                  onClick={() => {
                    setWaffleOpen(false);
                    onSelectApp('home');
                  }}
                  className="text-xs font-medium text-[#0078D4] dark:text-blue-400 hover:underline flex items-center gap-1"
                >
                  <span>Workspace Home</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {waffleApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      setWaffleOpen(false);
                      onSelectApp(app.id);
                    }}
                    className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#2B2B2B] transition-colors"
                  >
                    <SoulAppLogo id={app.id} size={28} />
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate w-full text-center">
                      {app.shortName}
                    </span>
                  </button>
                ))}
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700/70">
                <button
                  type="button"
                  onClick={() => {
                    setWaffleOpen(false);
                    onOpenLauncher();
                  }}
                  className="w-full py-1.5 px-2 rounded-lg text-xs font-medium text-[#0078D4] dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#2B2B2B] flex items-center justify-between"
                >
                  <span>More apps</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Brand Home */}
          <button
            type="button"
            onClick={() => {
              setWaffleOpen(false);
              onSelectApp('home');
            }}
            className="flex items-center gap-2 pr-1 sm:pr-2 py-1 rounded-lg hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors whitespace-nowrap shrink-0"
          >
            <SoulAppLogo id="soul" size={26} />
            <span className="font-display font-bold text-sm tracking-tight hidden sm:inline">SOUL WORKSPACE</span>
          </button>

          <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 hidden sm:inline-block" />

          {/* Current App Badge */}
          <div className="hidden sm:flex items-center gap-2 min-w-0 pl-1">
            <SoulAppLogo id={activeMeta.id} size={22} />
            <span className="font-display font-semibold text-sm truncate whitespace-nowrap">
              {activeMeta.name}
            </span>
          </div>

          {/* Workspace Environment Switcher */}
          <div className="relative hidden xl:block">
            <button
              type="button"
              onClick={() => {
                setWorkspaceMenuOpen((v) => !v);
                setWaffleOpen(false);
                setCreateMenuOpen(false);
                setNotifOpen(false);
                setFavoritesOpen(false);
                setProfileOpen(false);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#191E29] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#0078D4] whitespace-nowrap"
            >
              <Layers className="w-3 h-3 text-[#0078D4]" />
              <span>{preferences.activeWorkspace || 'SOUL Core'}</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {workspaceMenuOpen && (
              <div className="absolute left-0 mt-1.5 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-2xl p-2 z-50 space-y-1">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Switch Workspace
                </div>
                {Array.from(new Set([...PRESET_WORKSPACES, ...(preferences.activeWorkspace ? [preferences.activeWorkspace] : [])])).map((ws) => (
                  <button
                    key={ws}
                    type="button"
                    onClick={() => {
                      updatePreferences({ activeWorkspace: ws });
                      setWorkspaceMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between ${
                      (preferences.activeWorkspace || 'SOUL Core') === ws
                        ? 'bg-[#EFF6FC] text-[#0078D4] dark:bg-blue-500/15 dark:text-blue-300 font-semibold'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{ws}</span>
                    {(preferences.activeWorkspace || 'SOUL Core') === ws && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!customWsName.trim()) return;
                    updatePreferences({ activeWorkspace: customWsName.trim() });
                    setCustomWsName('');
                    setWorkspaceMenuOpen(false);
                  }}
                  className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={customWsName}
                    onChange={(e) => setCustomWsName(e.target.value)}
                    placeholder="New workspace..."
                    className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded bg-[#0078D4] text-white text-[11px] font-medium"
                  >
                    Use
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Center Fluent Global Search */}
        <div className="relative flex-1 max-w-md hidden md:block">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Global workspace search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search docs, sheets, files, mail, tasks... (Ctrl+K)"
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#F5F6F8] dark:bg-[#0D1017] text-xs focus:outline-none focus:bg-white dark:focus:bg-[#191E29] focus:ring-2 focus:ring-[#0078D4] transition-all"
            />
          </div>

          {searchOpen && searchQuery.trim() !== '' && (
            <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-2xl max-h-80 overflow-y-auto z-50">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>Results ({searchResults.length})</span>
                <button type="button" onClick={() => setSearchOpen(false)} className="hover:text-slate-900 dark:hover:text-white">
                  Close
                </button>
              </div>
              {searchResults.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">No matching workspace items found.</div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {searchResults.map((hit) => {
                    return (
                      <button
                        key={`${hit.app}-${hit.id}`}
                        type="button"
                        onClick={() => {
                          onSelectApp(hit.app, hit.id);
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SoulAppLogo id={hit.app} size={24} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{hit.title}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{hit.subtitle}</div>
                          </div>
                        </div>
                        <span className="text-[11px] font-medium text-[#0078D4] dark:text-blue-400 shrink-0">Open</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Prominent White / Dark Mode Segmented Toggle */}
          <div
            role="group"
            aria-label="Color theme switcher"
            className="flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F3F4F6] dark:bg-[#0D1017] shrink-0"
          >
            <button
              type="button"
              onClick={() => setExplicitTheme('light')}
              aria-label="Switch to White Light mode"
              aria-pressed={theme === 'light'}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Light</span>
            </button>
            <button
              type="button"
              onClick={() => setExplicitTheme('dark')}
              aria-label="Switch to Dark mode"
              aria-pressed={theme === 'dark'}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                theme === 'dark'
                  ? 'bg-[#222836] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5 text-blue-500" />
              <span className="hidden sm:inline">Dark</span>
            </button>
          </div>

          {/* Quick Create */}
          <div className="relative">
            <button
              type="button"
              aria-label="Create new workspace item"
              onClick={() => {
                setCreateMenuOpen((v) => !v);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Create</span>
            </button>

            {createMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-2xl py-1.5 z-50">
                <button
                  type="button"
                  onClick={() => handleQuickCreate('writer')}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <FileText className="w-4 h-4 text-[#185ABD] dark:text-blue-400" />
                  <span>New Writer Document</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickCreate('sheets')}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Table2 className="w-4 h-4 text-[#107C41] dark:text-emerald-400" />
                  <span>New Sheets Workbook</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickCreate('slides')}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Presentation className="w-4 h-4 text-[#C43E1C] dark:text-orange-400" />
                  <span>New Slides Deck</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickCreate('tasks')}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <CheckSquare className="w-4 h-4 text-[#008272] dark:text-emerald-400" />
                  <span>New Task</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickCreate('notes')}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <NotebookPen className="w-4 h-4 text-[#7719AA] dark:text-purple-400" />
                  <span>New Note Page</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickCreate('calendar')}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Calendar className="w-4 h-4 text-[#0078D4] dark:text-blue-400" />
                  <span>New Calendar Event</span>
                </button>
              </div>
            )}
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              aria-label={`Notifications (${unreadCount} unread)`}
              onClick={() => {
                setNotifOpen((v) => !v);
                setCreateMenuOpen(false);
                setProfileOpen(false);
              }}
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#0078D4] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-1.5 w-80 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-2xl z-50">
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-xs text-[#0078D4] dark:text-blue-400 hover:underline flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">No notifications yet.</div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`px-3.5 py-2.5 text-xs ${n.is_read ? 'opacity-65' : 'bg-blue-50/50 dark:bg-blue-950/20'}`}
                      >
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</div>
                        <div className="text-slate-600 dark:text-slate-400 mt-0.5">{n.body}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Starred Favorites Popover */}
          <div className="relative">
            <button
              type="button"
              aria-label="Starred favorites"
              title="Starred Favorites"
              onClick={() => {
                setFavoritesOpen((v) => !v);
                setNotifOpen(false);
                setCreateMenuOpen(false);
                setProfileOpen(false);
                setWorkspaceMenuOpen(false);
              }}
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Star className={`w-4 h-4 ${(preferences.favoriteDocs || []).length > 0 ? 'text-amber-500' : ''}`} />
            </button>
            {favoritesOpen && (
              <div className="absolute right-0 mt-1.5 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-2xl z-50">
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold">Starred Favorites</span>
                  <span className="text-[11px] text-slate-400">{(preferences.favoriteDocs || []).length}</span>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {(preferences.favoriteDocs || []).length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      Star documents or workbooks from Dashboard Home for quick access.
                    </div>
                  ) : (
                    (preferences.favoriteDocs || []).map((fav) => (
                      <div key={`${fav.app}-${fav.id}`} className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                        <button
                          type="button"
                          onClick={() => {
                            setFavoritesOpen(false);
                            onSelectApp(fav.app, fav.id);
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          <SoulAppLogo id={fav.app} size={20} />
                          <span className="text-xs font-medium truncate">{fav.title}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${fav.title} from favorites`}
                          onClick={() => toggleFavoriteDoc(fav)}
                          className="p-1 text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Keyboard shortcuts"
            title="Keyboard Shortcuts (?)"
            onClick={() => setShortcutsOpen(true)}
            className="hidden sm:inline-flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Help and support"
            onClick={() => setHelpOpen(true)}
            className="hidden sm:inline-flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {/* Profile Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-label="User profile menu"
              onClick={() => {
                setProfileOpen((v) => !v);
                setCreateMenuOpen(false);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <img
                src={user?.avatar_url || '/src/assets/images/avatar_soul_member_1796019923491.jpg'}
                alt={user?.display_name || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700"
              />
              <span className="hidden xl:inline text-xs font-medium max-w-[110px] truncate">{user?.display_name}</span>
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-2xl py-2 z-50">
                <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="text-sm font-semibold truncate">{user?.display_name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</div>
                  <div className="text-[11px] font-medium text-[#0078D4] dark:text-blue-400 mt-0.5">{user?.role}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onSelectApp('settings');
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Settings className="w-4 h-4" />
                  <span>SOUL ID & Account Settings</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSelectApp('admin');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Shield className="w-4 h-4" />
                    <span>SOUL Admin Console</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    logout();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-2.5 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Body: Left Microsoft App Rail + Active App Viewport */}
      <div className="flex-1 flex min-h-0">
        {/* Desktop App Rail */}
        <aside
          className={`hidden lg:flex flex-col border-r border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#141821] shrink-0 no-print transition-all duration-150 ${
            sidebarCompact ? 'w-16' : 'w-56'
          }`}
        >
          <div className="px-2.5 pt-2 pb-0.5 flex items-center justify-between">
            {!sidebarCompact && (
              <span className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Suite Apps
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarCompact((v) => !v)}
              aria-label={sidebarCompact ? 'Expand app sidebar' : 'Collapse app sidebar'}
              title={sidebarCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 ml-auto"
            >
              {sidebarCompact ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
            </button>
          </div>

          <nav aria-label="Primary SOUL Applications" className="flex-1 overflow-y-auto px-2 py-0.5 space-y-0.5">
            {visibleApps.map((app) => {
              const isActive = activeApp === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  title={app.name}
                  onClick={() => onSelectApp(app.id)}
                  className={`relative w-full flex items-center gap-2.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    sidebarCompact ? 'justify-center' : ''
                  } ${
                    isActive
                      ? 'bg-[#EFF6FC] text-[#005A9E] dark:bg-blue-500/15 dark:text-blue-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1 bottom-1 w-[3px] rounded-r bg-[#0078D4] dark:bg-blue-400" />
                  )}
                  <SoulAppLogo id={app.id} size={22} />
                  {!sidebarCompact && <span className="truncate">{app.shortName}</span>}
                </button>
              );
            })}

            {isAdmin && (
              <div className="pt-1.5 mt-1.5 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  title="SOUL Admin"
                  onClick={() => onSelectApp('admin')}
                  className={`relative w-full flex items-center gap-2.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    sidebarCompact ? 'justify-center' : ''
                  } ${
                    activeApp === 'admin'
                      ? 'bg-[#EFF6FC] text-[#005A9E] dark:bg-blue-500/15 dark:text-blue-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <SoulAppLogo id="admin" size={22} />
                  {!sidebarCompact && <span className="truncate">Admin</span>}
                </button>
              </div>
            )}
          </nav>

          <div className="p-2.5 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onSelectApp('settings')}
              title="SOUL ID & Account Settings"
              className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-left ${
                sidebarCompact ? 'justify-center' : ''
              }`}
            >
              <img
                src={user?.avatar_url || '/src/assets/images/avatar_soul_member_1796019923491.jpg'}
                alt={user?.display_name || 'User'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
              {!sidebarCompact && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{user?.display_name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">@{user?.username}</div>
                </div>
              )}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} />
            <aside className="relative w-68 max-w-[82vw] bg-white dark:bg-[#141821] h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
              <div className="h-13 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                <span className="font-display font-bold text-sm">SOUL WORKSPACE</span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
                {visibleApps.map((app) => {
                  const isActive = activeApp === app.id;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        onSelectApp(app.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium ${
                        isActive
                          ? 'bg-[#EFF6FC] text-[#005A9E] dark:bg-blue-500/15 dark:text-blue-300'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <SoulAppLogo id={app.id} size={22} />
                      <span>{app.name}</span>
                    </button>
                  );
                })}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectApp('admin');
                      setMobileNavOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    <SoulAppLogo id="admin" size={22} />
                    <span>SOUL Admin</span>
                  </button>
                )}
              </nav>
            </aside>
          </div>
        )}

        <main className="flex-1 min-w-0 flex flex-col min-h-0">
          {children}
        </main>
      </div>

      {/* Help & Support Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold">SOUL WORKSPACE Help & Integration Status</h3>
              <button
                type="button"
                aria-label="Close help dialog"
                onClick={() => setHelpOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <p>
                Built by <strong>Soumadip Orbit Universal Labs (SOUL)</strong>. Press <kbd className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-xs font-mono">Ctrl+K</kbd> anytime to search across all workspace modules.
              </p>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">Deployment & Integration Status</div>
                <div className="flex justify-between">
                  <span>SOUL AI (Pollinations Zero-Key Engine)</span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">Active</span>
                </div>
                <div className="flex justify-between">
                  <span>SOUL AI (Optional Gemini SDK)</span>
                  <span className="font-medium">{systemConfig.capabilities.geminiConfigured ? 'Configured' : 'Optional Key Not Set'}</span>
                </div>
                <div className="flex justify-between">
                  <span>SOUL Mail (SMTP Relay)</span>
                  <span className="font-medium">{systemConfig.capabilities.smtpConfigured ? 'Configured' : 'Local / In-Workspace Relay'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Supabase / PostgreSQL Persistence</span>
                  <span className="font-medium">
                    {systemConfig.capabilities.supabaseConfigured || systemConfig.capabilities.postgresConfigured
                      ? 'Configured'
                      : 'Local SQLite Active (Vercel /api/index.ts Ready)'}
                  </span>
                </div>
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setHelpOpen(false);
                    setShortcutsOpen(true);
                  }}
                  className="text-xs font-medium text-[#0078D4] dark:text-blue-400 hover:underline flex items-center gap-1"
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  View Keyboard Shortcuts
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-[#0078D4]" />
                <h3 className="font-display text-base font-bold">SOUL WORKSPACE Keyboard Shortcuts</h3>
              </div>
              <button
                type="button"
                aria-label="Close shortcuts dialog"
                onClick={() => setShortcutsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {[
                ['Ctrl / Cmd + K', 'Global Workspace Search'],
                ['?', 'Toggle Shortcuts Overlay'],
                ['Esc', 'Close Popovers & Dialogs'],
                ['G then H', 'Go to Dashboard Home'],
                ['G then W', 'Open SOUL Writer'],
                ['G then S', 'Open SOUL Sheets'],
                ['G then P', 'Open SOUL Slides'],
                ['G then M', 'Open SOUL Mail'],
                ['G then D', 'Open SOUL Drive'],
                ['G then C', 'Open SOUL Calendar'],
                ['G then N', 'Open SOUL Notes'],
                ['G then K', 'Open SOUL Tasks'],
                ['G then A', 'Open SOUL AI Studio'],
                ['G then T', 'Open SOUL Connect'],
              ].map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11151F]">
                  <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[11px] shrink-0">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
