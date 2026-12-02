import React, { useEffect, useState } from 'react';
import { X, Search, Check, Paperclip } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatBytes } from '../../lib/appsRegistry';
import { SoulAppLogo } from './SoulAppLogo';
import type { AppId } from '../../types/workspace';

export interface SharedFileItem {
  id: string;
  app: AppId;
  title: string;
  subtitle: string;
  mime_type?: string;
  size_bytes?: number;
  content_preview?: string;
  updated_at?: string;
}

interface SharedFilePickerModalProps {
  open: boolean;
  onClose: () => void;
  onPick: (item: SharedFileItem) => void;
  title?: string;
  allowedApps?: AppId[];
}

export function SharedFilePickerModal({
  open,
  onClose,
  onPick,
  title = 'Select Workspace File',
  allowedApps,
}: SharedFilePickerModalProps) {
  const [items, setItems] = useState<SharedFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'all' | 'drive' | 'writer' | 'sheets' | 'notes'>('all');

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    apiFetch<{ items: SharedFileItem[] }>('/api/workspace/shared-files')
      .then((res) => setItems(res.items || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const filtered = items.filter((it) => {
    if (allowedApps && allowedApps.length > 0 && !allowedApps.includes(it.app)) return false;
    if (tab !== 'all' && it.app !== tab) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        it.title.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const tabs: Array<{ id: 'all' | 'drive' | 'writer' | 'sheets' | 'notes'; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'drive', label: 'Drive' },
    { id: 'writer', label: 'Writer' },
    { id: 'sheets', label: 'Sheets' },
    { id: 'notes', label: 'Notes' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Paperclip className="w-4 h-4 text-[#0078D4]" />
            <h3 className="font-display text-sm font-semibold">{title}</h3>
          </div>
          <button
            type="button"
            aria-label="Close file picker"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/60 dark:bg-[#11151E]">
          <div className="flex items-center gap-1">
            {tabs
              .filter((t) => t.id === 'all' || !allowedApps || allowedApps.includes(t.id))
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-[#0078D4] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
          </div>
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter workspace files..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] text-xs focus:outline-none focus:ring-2 focus:ring-[#0078D4]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading workspace files...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No matching files found across Drive, Writer, Sheets, or Notes.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={`${item.app}-${item.id}`}
                type="button"
                onClick={() => {
                  onPick(item);
                  onClose();
                }}
                className="w-full px-5 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <SoulAppLogo id={item.app} size={28} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.subtitle}
                      {item.size_bytes ? ` · ${formatBytes(item.size_bytes)}` : ''}
                      {item.updated_at ? ` · ${new Date(item.updated_at).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0078D4] dark:text-blue-400 shrink-0">
                  <Check className="w-3.5 h-3.5" />
                  Select
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
