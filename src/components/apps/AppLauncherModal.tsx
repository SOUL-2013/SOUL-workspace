import React, { useState } from 'react';
import { X, Search, Pin, PinOff, ArrowLeft, ArrowRight } from 'lucide-react';
import { SOUL_APPS } from '../../lib/appsRegistry';
import { useAuth } from '../../contexts/AuthContext';
import { SoulAppLogo } from '../common/SoulAppLogo';
import type { AppId } from '../../types/workspace';

interface AppLauncherModalProps {
  open: boolean;
  onClose: () => void;
  onSelectApp: (app: AppId) => void;
}

const FEATURED_HERO_IDS: AppId[] = ['mail', 'connect', 'writer', 'sheets', 'slides', 'drive', 'notes', 'tasks', 'ai'];

export function AppLauncherModal({ open, onClose, onSelectApp }: AppLauncherModalProps) {
  const { preferences, systemConfig, updatePreferences } = useAuth();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');

  if (!open) return null;

  const available = SOUL_APPS.filter(
    (app) => app.id !== 'home' && !systemConfig.disabledApps.includes(app.id)
  );

  const heroApps = FEATURED_HERO_IDS
    .map((id) => available.find((a) => a.id === id))
    .filter((a): a is (typeof available)[number] => Boolean(a));

  const ordered = [...available].sort((a, b) => {
    const idxA = preferences.appOrder.indexOf(a.id);
    const idxB = preferences.appOrder.indexOf(b.id);
    if (idxA === -1 && idxB === -1) return 0;
    if (idxA === -1) return 1;
    if (idxB === -1) return -1;
    return idxA - idxB;
  });

  const categories = ['All', 'Productivity', 'Communication', 'Data & Cloud', 'Intelligence'];

  const filtered = ordered.filter((app) => {
    if (category !== 'All' && app.category !== category) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      app.name.toLowerCase().includes(q) ||
      app.description.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q)
    );
  });

  const togglePin = (id: AppId) => {
    const isPinned = preferences.pinnedApps.includes(id);
    const nextPinned = isPinned
      ? preferences.pinnedApps.filter((p) => p !== id)
      : [...preferences.pinnedApps, id];
    updatePreferences({ pinnedApps: nextPinned });
  };

  const moveApp = (id: AppId, dir: -1 | 1) => {
    const currentOrder = ordered.map((a) => a.id);
    const idx = currentOrder.indexOf(id);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= currentOrder.length) return;
    const copy = [...currentOrder];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    updatePreferences({ appOrder: copy });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141414] shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SoulAppLogo id="soul" size={28} />
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight">Apps</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Launch any SOUL WORKSPACE tool, pin favorites to Home, or customize order.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close application launcher"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Video-Matched Hero Suite Strip */}
          {!query.trim() && category === 'All' && (
            <section>
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
                {heroApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      onSelectApp(app.id);
                      onClose();
                    }}
                    className="group flex flex-col items-center justify-center gap-2.5 py-4 px-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F9FAFB] dark:bg-[#1F1F1F] hover:border-[#0078D4]/70 hover:bg-white dark:hover:bg-[#262626] transition-all"
                  >
                    <div className="transition-transform duration-150 group-hover:scale-105">
                      <SoulAppLogo id={app.id} size={38} />
                    </div>
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate w-full text-center">
                      {app.shortName}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <h3 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200">
              More from SOUL WORKSPACE
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search apps..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1F1F1F] text-xs focus:outline-none focus:ring-2 focus:ring-[#0078D4]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1 text-xs">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                      category === cat
                        ? 'bg-[#0078D4] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1F1F1F]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3-Column Directory Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((app) => {
              const pinned = preferences.pinnedApps.includes(app.id);
              return (
                <div
                  key={app.id}
                  className="flex flex-col justify-between p-4 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#0078D4]/60 hover:shadow-md transition-all"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectApp(app.id);
                      onClose();
                    }}
                    className="w-full flex items-start gap-3.5 text-left group"
                  >
                    <SoulAppLogo id={app.id} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-semibold text-sm group-hover:text-[#0078D4] dark:group-hover:text-blue-400 truncate">
                        {app.name}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {app.description}
                      </p>
                    </div>
                  </button>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Move ${app.name} left`}
                        onClick={() => moveApp(app.id, -1)}
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${app.name} right`}
                        onClick={() => moveApp(app.id, 1)}
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePin(app.id)}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        pinned
                          ? 'bg-[#EFF6FC] text-[#005A9E] dark:bg-blue-500/15 dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
                      <span>{pinned ? 'Pinned' : 'Pin'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
