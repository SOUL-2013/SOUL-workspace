import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Folder,
  File,
  FileText,
  FileImage,
  Upload,
  FolderPlus,
  Star,
  Trash2,
  RotateCcw,
  Download,
  Copy,
  Search,
  ChevronRight,
  Share2,
  X,
  LayoutGrid,
  List,
  Pencil,
  Check,
  HardDrive,
  Info,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatBytes } from '../../lib/appsRegistry';
import type { StorageSummary } from '../../types/workspace';

interface DriveItem {
  id: string;
  parent_id: string | null;
  name: string;
  item_type: 'folder' | 'file';
  mime_type: string;
  size_bytes: number;
  starred: number;
  trashed: number;
  share_permission: string;
  share_token: string;
  updated_at: string;
}

export function SoulDrive() {
  const [items, setItems] = useState<DriveItem[]>([]);
  const [storage, setStorage] = useState<StorageSummary>({ driveBytes: 0, docsBytes: 0, totalBytes: 0, quotaBytes: 1073741824 });
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [viewFilter, setViewFilter] = useState<'all' | 'starred' | 'recent' | 'trash'>('all');
  const [layoutMode, setLayoutMode] = useState<'list' | 'grid'>('list');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [error, setError] = useState('');
  const [previewItem, setPreviewItem] = useState<DriveItem | null>(null);
  const [previewText, setPreviewText] = useState<string>('');
  const [inspectorItem, setInspectorItem] = useState<DriveItem | null>(null);
  const [renameTarget, setRenameTarget] = useState<DriveItem | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [shareTarget, setShareTarget] = useState<DriveItem | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const openPreview = async (item: DriveItem) => {
    setPreviewItem(item);
    setPreviewText('');
    const isTextLike =
      item.mime_type.startsWith('text/') ||
      item.mime_type.includes('json') ||
      /\.(txt|md|csv|json|ts|tsx|js|html|css)$/i.test(item.name);
    if (isTextLike) {
      try {
        const res = await fetch(`/api/drive/download/${item.id}?inline=1`, { credentials: 'include' });
        if (res.ok) {
          const txt = await res.text();
          setPreviewText(txt.slice(0, 12000));
        }
      } catch {
        // fallback message shown
      }
    }
  };

  const loadDrive = async () => {
    const res = await apiFetch<{ items: DriveItem[]; storage: StorageSummary }>('/api/drive');
    setItems(res.items);
    setStorage(res.storage);
    setShareTarget((prev) => (prev ? res.items.find((i) => i.id === prev.id) || null : null));
  };

  useEffect(() => {
    loadDrive();
  }, []);

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        const fd = new FormData();
        fd.append('file', file);
        if (currentFolderId) fd.append('parent_id', currentFolderId);
        await apiFetch('/api/drive/upload', { method: 'POST', body: fd });
      }
      await loadDrive();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await apiFetch('/api/drive/folder', {
      method: 'POST',
      body: JSON.stringify({ name: newFolderName, parent_id: currentFolderId }),
    });
    setNewFolderName('');
    loadDrive();
  };

  const submitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameInput.trim() || renameInput.trim() === renameTarget.name) {
      setRenameTarget(null);
      return;
    }
    await apiFetch(`/api/drive/${renameTarget.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: renameInput.trim() }),
    });
    setRenameTarget(null);
    loadDrive();
  };

  const handleToggleStar = async (item: DriveItem) => {
    await apiFetch(`/api/drive/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ starred: !item.starred }),
    });
    loadDrive();
  };

  const handleTrash = async (item: DriveItem, trashed: boolean) => {
    await apiFetch(`/api/drive/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ trashed }),
    });
    loadDrive();
  };

  const handlePermanentDelete = async (id: string) => {
    await apiFetch(`/api/drive/${id}`, { method: 'DELETE' });
    loadDrive();
  };

  const handleCopy = async (id: string) => {
    await apiFetch(`/api/drive/${id}/copy`, { method: 'POST' });
    loadDrive();
  };

  const handleSetSharePermission = async (item: DriveItem, perm: 'private' | 'view') => {
    await apiFetch(`/api/drive/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ share_permission: perm }),
    });
    await loadDrive();
  };

  const downloadUrl = (id: string, inline = false) => `/api/drive/download/${id}${inline ? '?inline=1' : ''}`;

  const breadcrumbs = useMemo(() => {
    const chain: DriveItem[] = [];
    let cursor = currentFolderId;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      const found = items.find((i) => i.id === cursor);
      if (!found) break;
      chain.unshift(found);
      cursor = found.parent_id;
    }
    return chain;
  }, [items, currentFolderId]);

  const visibleItems = items.filter((item) => {
    if (viewFilter === 'trash') return Boolean(item.trashed);
    if (item.trashed) return false;
    if (viewFilter === 'starred') return Boolean(item.starred);
    if (search.trim()) return item.name.toLowerCase().includes(search.toLowerCase());
    if (viewFilter === 'recent') return item.item_type === 'file';
    return item.parent_id === currentFolderId;
  });

  const usedPct = Math.min(100, Math.round((storage.totalBytes / Math.max(1, storage.quotaBytes)) * 100));

  const renderFileIcon = (item: DriveItem) => {
    if (item.item_type === 'folder') return <Folder className="w-4 h-4 text-[#0364B8] dark:text-blue-400 shrink-0" />;
    if (item.mime_type.startsWith('image/')) return <FileImage className="w-4 h-4 text-emerald-600 shrink-0" />;
    if (item.mime_type.includes('pdf') || item.mime_type.includes('text')) return <FileText className="w-4 h-4 text-rose-500 shrink-0" />;
    return <File className="w-4 h-4 text-slate-400 shrink-0" />;
  };

  return (
    <div
      className={`flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017] relative ${
        isDraggingOver ? 'ring-2 ring-inset ring-[#0364B8]' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        handleUploadFiles(e.dataTransfer.files);
      }}
    >
      {/* OneDrive Sidebar */}
      <aside className="w-full lg:w-60 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 flex flex-col justify-between gap-4 shrink-0">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded bg-[#0364B8] text-white flex items-center justify-center">
              <HardDrive className="w-3 h-3" />
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              SOUL Drive
            </span>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="w-full py-2 px-3 rounded-lg bg-[#0364B8] hover:bg-[#025196] text-white text-xs font-medium flex items-center justify-center gap-2 shadow-xs"
          >
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'Uploading...' : 'Upload Files'}</span>
          </button>
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => handleUploadFiles(e.target.files)} />

          <nav className="space-y-1 text-xs">
            {([
              ['all', 'My Files'],
              ['recent', 'Recent'],
              ['starred', 'Favorites'],
              ['trash', 'Recycle Bin'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setViewFilter(id);
                  if (id === 'all') setCurrentFolderId(null);
                }}
                className={`w-full text-left px-3 py-2 rounded-md font-medium ${
                  viewFilter === id
                    ? 'bg-[#EFF6FC] text-[#0364B8] dark:bg-blue-500/15 dark:text-blue-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-2 bg-slate-50/70 dark:bg-[#0D1017]/60">
          <div className="font-semibold">Cloud Storage</div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-[#0364B8] rounded-full" style={{ width: `${Math.max(usedPct, storage.totalBytes > 0 ? 4 : 0)}%` }} />
          </div>
          <div className="text-slate-500 tabular-nums">
            {formatBytes(storage.totalBytes)} of {formatBytes(storage.quotaBytes)}
          </div>
        </div>
      </aside>

      {/* Main Vault */}
      <div className="flex-1 flex flex-col min-w-0 p-6 space-y-4 overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
            <button type="button" onClick={() => { setViewFilter('all'); setCurrentFolderId(null); }} className="hover:text-[#0364B8]">
              My Files
            </button>
            {breadcrumbs.map((crumb) => (
              <React.Fragment key={crumb.id}>
                <ChevronRight className="w-4 h-4 text-slate-400" />
                <button type="button" onClick={() => { setViewFilter('all'); setCurrentFolderId(crumb.id); }} className="hover:text-[#0364B8]">
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Drive..."
                className="pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] text-xs"
              />
            </div>

            <form onSubmit={handleCreateFolder} className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder="New folder..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                className="w-32 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] text-xs"
              />
              <button type="submit" aria-label="Create folder" className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] hover:bg-slate-100 dark:hover:bg-slate-800">
                <FolderPlus className="w-4 h-4 text-[#0364B8]" />
              </button>
            </form>

            <div className="flex p-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821]">
              <button type="button" aria-label="List view" onClick={() => setLayoutMode('list')} className={`p-1.5 rounded ${layoutMode === 'list' ? 'bg-[#EFF6FC] text-[#0364B8] dark:bg-blue-950 dark:text-blue-300' : 'text-slate-500'}`}>
                <List className="w-3.5 h-3.5" />
              </button>
              <button type="button" aria-label="Grid view" onClick={() => setLayoutMode('grid')} className={`p-1.5 rounded ${layoutMode === 'grid' ? 'bg-[#EFF6FC] text-[#0364B8] dark:bg-blue-950 dark:text-blue-300' : 'text-slate-500'}`}>
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-xs">{error}</div>
        )}

        {layoutMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleItems.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 flex flex-col justify-between gap-3 hover:border-[#0364B8]/60 transition-colors">
                <button
                  type="button"
                  onClick={() => {
                    if (item.item_type === 'folder') {
                      setCurrentFolderId(item.id);
                      setViewFilter('all');
                    } else {
                      openPreview(item);
                    }
                  }}
                  className="flex items-start gap-2.5 text-left"
                >
                  {renderFileIcon(item)}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {item.item_type === 'folder' ? 'Folder' : formatBytes(item.size_bytes)}
                    </div>
                  </div>
                </button>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-[11px] text-slate-400 capitalize">{item.share_permission}</span>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`Share ${item.name}`} onClick={() => setShareTarget(item)} className="p-1 text-slate-400 hover:text-[#0364B8]"><Share2 className="w-3.5 h-3.5" /></button>
                    <button type="button" aria-label={`Rename ${item.name}`} onClick={() => { setRenameTarget(item); setRenameInput(item.name); }} className="p-1 text-slate-400 hover:text-[#0364B8]"><Pencil className="w-3.5 h-3.5" /></button>
                    <button type="button" aria-label={`Trash ${item.name}`} onClick={() => handleTrash(item, true)} className="p-1 text-slate-400 hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-[#181C26] border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Size</th>
                  <th className="px-4 py-2.5">Sharing</th>
                  <th className="px-4 py-2.5">Modified</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                      Drag and drop files here or click Upload Files.
                    </td>
                  </tr>
                ) : (
                  visibleItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.item_type === 'folder') {
                              setCurrentFolderId(item.id);
                              setViewFilter('all');
                            } else {
                              openPreview(item);
                            }
                          }}
                          className="flex items-center gap-2.5 font-semibold text-left hover:text-[#0364B8]"
                        >
                          {renderFileIcon(item)}
                          <span>{item.name}</span>
                        </button>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-500">
                        {item.item_type === 'folder' ? '—' : formatBytes(item.size_bytes)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 capitalize">
                        {item.share_permission === 'view' ? 'Public link' : 'Private'}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-500">
                        {new Date(item.updated_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {!item.trashed ? (
                            <>
                              <button type="button" aria-label={`Star ${item.name}`} onClick={() => handleToggleStar(item)} className={`p-1 rounded ${item.starred ? 'text-amber-500' : 'text-slate-400'}`}>
                                <Star className="w-3.5 h-3.5" />
                              </button>
                              {item.item_type === 'file' && (
                                <a href={downloadUrl(item.id)} download={item.name} aria-label={`Download ${item.name}`} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
                                  <Download className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button type="button" aria-label={`Inspect ${item.name}`} onClick={() => setInspectorItem(item)} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
                                <Info className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" aria-label={`Share ${item.name}`} onClick={() => setShareTarget(item)} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
                                <Share2 className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" aria-label={`Copy ${item.name}`} onClick={() => handleCopy(item.id)} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" onClick={() => { setRenameTarget(item); setRenameInput(item.name); }} className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800">
                                Rename
                              </button>
                              <button type="button" aria-label={`Trash ${item.name}`} onClick={() => handleTrash(item, true)} className="p-1 rounded text-slate-400 hover:text-red-500">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button type="button" onClick={() => handleTrash(item, false)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1">
                                <RotateCcw className="w-3 h-3" /> Restore
                              </button>
                              <button type="button" onClick={() => handlePermanentDelete(item.id)} className="px-2 py-1 rounded bg-red-600 text-white">
                                Delete Forever
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* File Details & Inspector Drawer */}
      {inspectorItem && (
        <aside className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-4 text-xs shrink-0">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <span className="font-display font-bold text-sm truncate">File Details</span>
            <button type="button" onClick={() => setInspectorItem(null)} aria-label="Close inspector"><X className="w-4 h-4" /></button>
          </div>
          <div className="flex items-center gap-2.5">
            {renderFileIcon(inspectorItem)}
            <div className="min-w-0">
              <div className="font-semibold truncate">{inspectorItem.name}</div>
              <div className="text-[11px] text-slate-400 capitalize">{inspectorItem.item_type}</div>
            </div>
          </div>
          <dl className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Size</dt>
              <dd className="tabular-nums font-medium">{inspectorItem.item_type === 'folder' ? '—' : formatBytes(inspectorItem.size_bytes)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Type</dt>
              <dd className="truncate max-w-[140px]">{inspectorItem.mime_type || 'Folder'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Access</dt>
              <dd className="capitalize font-medium">{inspectorItem.share_permission === 'view' ? 'Public View Link' : 'Private'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Modified</dt>
              <dd className="tabular-nums">{new Date(inspectorItem.updated_at).toLocaleString()}</dd>
            </div>
          </dl>
          <div className="pt-2 space-y-1.5">
            {inspectorItem.item_type === 'file' && (
              <button type="button" onClick={() => openPreview(inspectorItem)} className="w-full py-1.5 rounded bg-[#0364B8] text-white font-medium">
                Preview File
              </button>
            )}
            <button type="button" onClick={() => setShareTarget(inspectorItem)} className="w-full py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium">
              Manage Sharing
            </button>
          </div>
        </aside>
      )}

      {/* Inline Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <form onSubmit={submitRename} className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">Rename Item</h3>
              <button type="button" onClick={() => setRenameTarget(null)} aria-label="Close rename modal"><X className="w-4 h-4" /></button>
            </div>
            <input
              type="text"
              required
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              autoFocus
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
            />
            <div className="flex justify-end gap-2 text-xs">
              <button type="button" onClick={() => setRenameTarget(null)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#0364B8] text-white font-medium">Save Name</button>
            </div>
          </form>
        </div>
      )}

      {/* Share Link Modal */}
      {shareTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm truncate">Share "{shareTarget.name}"</h3>
              <button type="button" onClick={() => setShareTarget(null)} aria-label="Close share dialog"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleSetSharePermission(shareTarget, 'private')}
                className={`flex-1 py-2 rounded-lg border font-medium ${shareTarget.share_permission !== 'view' ? 'bg-[#EFF6FC] border-[#0364B8] text-[#0364B8] dark:bg-blue-950/40 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700'}`}
              >
                Private (Owner Only)
              </button>
              <button
                type="button"
                onClick={() => handleSetSharePermission(shareTarget, 'view')}
                className={`flex-1 py-2 rounded-lg border font-medium ${shareTarget.share_permission === 'view' ? 'bg-[#EFF6FC] border-[#0364B8] text-[#0364B8] dark:bg-blue-950/40 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700'}`}
              >
                Public View Link
              </button>
            </div>
            {shareTarget.share_permission === 'view' && shareTarget.share_token && (
              <div className="space-y-2">
                <div className="text-slate-500">Read-only public endpoint:</div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/api/drive/shared/${shareTarget.share_token}`}
                    className="flex-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${window.location.origin}/api/drive/shared/${shareTarget.share_token}`);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 1800);
                    }}
                    className="px-3 py-1.5 rounded bg-[#0364B8] text-white font-medium flex items-center gap-1"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : null}
                    {copiedLink ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base truncate">{previewItem.name}</h3>
              <button type="button" onClick={() => setPreviewItem(null)} aria-label="Close preview"><X className="w-4 h-4" /></button>
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-3">
              <span>{previewItem.mime_type}</span>
              <span>·</span>
              <span className="tabular-nums">{formatBytes(previewItem.size_bytes)}</span>
            </div>
            {previewItem.mime_type.startsWith('image/') ? (
              <img src={`/api/drive/download/${previewItem.id}?inline=1`} alt={previewItem.name} className="max-h-96 mx-auto rounded-lg" />
            ) : previewText ? (
              <pre className="p-4 rounded-lg bg-slate-100 dark:bg-[#0D1017] text-xs font-mono overflow-auto max-h-80 whitespace-pre-wrap leading-relaxed">
                {previewText}
              </pre>
            ) : (
              <div className="p-6 rounded-lg bg-slate-100 dark:bg-[#0D1017] text-center text-xs text-slate-500">
                File stored securely. Use Download below to open locally.
              </div>
            )}
            <div className="flex justify-end">
              <a href={`/api/drive/download/${previewItem.id}`} download={previewItem.name} className="px-4 py-2 rounded-lg bg-[#0364B8] text-white text-xs font-medium">
                Download File
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
