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
  FolderInput,
  History,
  ArrowUpDown,
} from 'lucide-react';
import { apiFetch, getAuthToken } from '../../lib/api';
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
  share_expires_at?: string;
  shared_with?: string[];
  updated_at: string;
}

interface DriveVersion {
  id: string;
  drive_item_id: string;
  version_number: number;
  size_bytes: number;
  created_at: string;
}

function uploadWithProgress(url: string, formData: FormData, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'SoulWorkspace');
    const token = getAuthToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText);
          reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload.'));
    xhr.send(formData);
  });
}

export function SoulDrive() {
  const [items, setItems] = useState<DriveItem[]>([]);
  const [storage, setStorage] = useState<StorageSummary>({ driveBytes: 0, docsBytes: 0, totalBytes: 0, quotaBytes: 1073741824 });
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [viewFilter, setViewFilter] = useState<'all' | 'starred' | 'recent' | 'trash'>('all');
  const [layoutMode, setLayoutMode] = useState<'list' | 'grid'>('list');
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'modified' | 'type'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [search, setSearch] = useState('');
  const [uploadingName, setUploadingName] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [error, setError] = useState('');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewItem, setPreviewItem] = useState<DriveItem | null>(null);
  const [previewText, setPreviewText] = useState<string>('');
  const [inspectorItem, setInspectorItem] = useState<DriveItem | null>(null);
  const [renameTarget, setRenameTarget] = useState<DriveItem | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [moveTargets, setMoveTargets] = useState<string[]>([]);
  const [moveDestId, setMoveDestId] = useState<string>('');
  const [shareTarget, setShareTarget] = useState<DriveItem | null>(null);
  const [shareExpires, setShareExpires] = useState('');
  const [shareEmailsInput, setShareEmailsInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [versionsTarget, setVersionsTarget] = useState<DriveItem | null>(null);
  const [versions, setVersions] = useState<DriveVersion[]>([]);
  const versionUploadRef = useRef<HTMLInputElement>(null);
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
    setInspectorItem((prev) => (prev ? res.items.find((i) => i.id === prev.id) || null : null));
  };

  useEffect(() => {
    loadDrive();
  }, []);

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    try {
      for (const file of Array.from(fileList)) {
        setUploadingName(file.name);
        setUploadProgress(0);
        const fd = new FormData();
        fd.append('file', file);
        if (currentFolderId) fd.append('parent_id', currentFolderId);
        await uploadWithProgress('/api/drive/upload', fd, setUploadProgress);
      }
      await loadDrive();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingName('');
      setUploadProgress(0);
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

  const submitMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (moveTargets.length === 0) return;
    await apiFetch('/api/drive/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids: moveTargets, action: 'move', parent_id: moveDestId || null }),
    });
    setMoveTargets([]);
    setSelectedIds([]);
    loadDrive();
  };

  const handleBulkAction = async (action: 'trash' | 'restore' | 'delete') => {
    if (selectedIds.length === 0) return;
    await apiFetch('/api/drive/bulk', {
      method: 'POST',
      body: JSON.stringify({ ids: selectedIds, action }),
    });
    setSelectedIds([]);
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

  const openShareModal = (item: DriveItem) => {
    setShareTarget(item);
    setShareExpires(item.share_expires_at ? item.share_expires_at.slice(0, 16) : '');
    setShareEmailsInput((item.shared_with || []).join(', '));
  };

  const handleUpdateShare = async (item: DriveItem, perm: 'private' | 'view' | 'edit') => {
    const emails = shareEmailsInput.split(',').map((s) => s.trim()).filter(Boolean);
    await apiFetch(`/api/drive/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        share_permission: perm,
        share_expires_at: shareExpires ? new Date(shareExpires).toISOString() : '',
        shared_with: emails,
      }),
    });
    await loadDrive();
  };

  const openVersionsModal = async (item: DriveItem) => {
    setVersionsTarget(item);
    const res = await apiFetch<{ versions: DriveVersion[] }>(`/api/drive/${item.id}/versions`);
    setVersions(res.versions || []);
  };

  const handleUploadNewVersion = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !versionsTarget) return;
    const fd = new FormData();
    fd.append('file', file);
    setUploadingName(file.name);
    setUploadProgress(0);
    await uploadWithProgress(`/api/drive/${versionsTarget.id}/version`, fd, setUploadProgress);
    setUploadingName('');
    setUploadProgress(0);
    await openVersionsModal(versionsTarget);
    await loadDrive();
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!versionsTarget) return;
    await apiFetch(`/api/drive/${versionsTarget.id}/versions/${versionId}/restore`, { method: 'POST' });
    await openVersionsModal(versionsTarget);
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

  const folders = useMemo(() => items.filter((i) => i.item_type === 'folder' && !i.trashed), [items]);

  const visibleItems = useMemo(() => {
    const base = items.filter((item) => {
      if (viewFilter === 'trash') return Boolean(item.trashed);
      if (item.trashed) return false;
      if (viewFilter === 'starred') return Boolean(item.starred);
      if (search.trim()) return item.name.toLowerCase().includes(search.toLowerCase());
      if (viewFilter === 'recent') return item.item_type === 'file';
      return item.parent_id === currentFolderId;
    });
    return [...base].sort((a, b) => {
      if (a.item_type !== b.item_type) return a.item_type === 'folder' ? -1 : 1;
      let cmp = 0;
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortBy === 'size') cmp = a.size_bytes - b.size_bytes;
      else if (sortBy === 'type') cmp = a.mime_type.localeCompare(b.mime_type);
      else cmp = a.updated_at.localeCompare(b.updated_at);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [items, viewFilter, search, currentFolderId, sortBy, sortDir]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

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
            disabled={Boolean(uploadingName)}
            className="w-full py-2 px-3 rounded-lg bg-[#0364B8] hover:bg-[#025196] text-white text-xs font-medium flex items-center justify-center gap-2 shadow-xs"
          >
            <Upload className="w-4 h-4" />
            <span>{uploadingName ? `${uploadProgress}% Uploading...` : 'Upload Files'}</span>
          </button>
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => handleUploadFiles(e.target.files)} />

          {uploadingName && (
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between text-slate-500">
                <span className="truncate">{uploadingName}</span>
                <span className="tabular-nums font-semibold">{uploadProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-[#0364B8] transition-all" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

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
                  setSelectedIds([]);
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
            <button type="button" onClick={() => { setViewFilter('all'); setCurrentFolderId(null); setSelectedIds([]); }} className="hover:text-[#0364B8]">
              My Files
            </button>
            {breadcrumbs.map((crumb) => (
              <React.Fragment key={crumb.id}>
                <ChevronRight className="w-4 h-4 text-slate-400" />
                <button type="button" onClick={() => { setViewFilter('all'); setCurrentFolderId(crumb.id); setSelectedIds([]); }} className="hover:text-[#0364B8]">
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

            <div className="flex items-center gap-1 text-xs">
              <select
                aria-label="Sort files by"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821]"
              >
                <option value="name">Sort: Name</option>
                <option value="size">Sort: Size</option>
                <option value="modified">Sort: Modified</option>
                <option value="type">Sort: Type</option>
              </select>
              <button
                type="button"
                aria-label="Toggle sort order"
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821]"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
              </button>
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

        {/* Multi-Select Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="px-4 py-2 rounded-lg bg-[#EFF6FC] dark:bg-blue-950/40 border border-[#0364B8]/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#0364B8] dark:text-blue-300">{selectedIds.length} selected</span>
            <div className="flex items-center gap-2">
              {viewFilter === 'trash' ? (
                <>
                  <button type="button" onClick={() => handleBulkAction('restore')} className="px-2.5 py-1 rounded bg-white dark:bg-[#141821] border border-slate-300 dark:border-slate-700 font-medium">Restore Selected</button>
                  <button type="button" onClick={() => handleBulkAction('delete')} className="px-2.5 py-1 rounded bg-red-600 text-white font-medium">Delete Permanently</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => { setMoveTargets(selectedIds); setMoveDestId(currentFolderId || ''); }} className="px-2.5 py-1 rounded bg-white dark:bg-[#141821] border border-slate-300 dark:border-slate-700 font-medium flex items-center gap-1">
                    <FolderInput className="w-3.5 h-3.5" /> Move To
                  </button>
                  <button type="button" onClick={() => handleBulkAction('trash')} className="px-2.5 py-1 rounded bg-red-600 text-white font-medium flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Move to Trash
                  </button>
                </>
              )}
              <button type="button" onClick={() => setSelectedIds([])} className="px-2 py-1 text-slate-500">Clear</button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-xs">{error}</div>
        )}

        {layoutMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleItems.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 flex flex-col justify-between gap-3 hover:border-[#0364B8]/60 transition-colors">
                <div className="flex items-start justify-between gap-2">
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
                    className="flex items-start gap-2.5 text-left min-w-0"
                  >
                    {renderFileIcon(item)}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {item.item_type === 'folder' ? 'Folder' : formatBytes(item.size_bytes)}
                      </div>
                    </div>
                  </button>
                  <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} aria-label={`Select ${item.name}`} />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-[11px] text-slate-400 capitalize">{item.share_permission}</span>
                  <div className="flex items-center gap-1">
                    {item.item_type === 'file' && (
                      <button type="button" aria-label={`Versions ${item.name}`} onClick={() => openVersionsModal(item)} className="p-1 text-slate-400 hover:text-[#0364B8]"><History className="w-3.5 h-3.5" /></button>
                    )}
                    <button type="button" aria-label={`Share ${item.name}`} onClick={() => openShareModal(item)} className="p-1 text-slate-400 hover:text-[#0364B8]"><Share2 className="w-3.5 h-3.5" /></button>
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
                  <th className="px-3 py-2.5 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={visibleItems.length > 0 && selectedIds.length === visibleItems.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? visibleItems.map((i) => i.id) : [])}
                    />
                  </th>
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
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                      Drag and drop files here or click Upload Files.
                    </td>
                  </tr>
                ) : (
                  visibleItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.name}`}
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleSelect(item.id)}
                        />
                      </td>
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
                        {item.share_permission === 'view' ? 'Public View' : item.share_permission === 'edit' ? 'Public Edit' : 'Private'}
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
                                <>
                                  <a href={downloadUrl(item.id)} download={item.name} aria-label={`Download ${item.name}`} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                  <button type="button" aria-label={`Version history ${item.name}`} onClick={() => openVersionsModal(item)} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
                                    <History className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              <button type="button" aria-label={`Move ${item.name}`} onClick={() => { setMoveTargets([item.id]); setMoveDestId(item.parent_id || ''); }} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
                                <FolderInput className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" aria-label={`Inspect ${item.name}`} onClick={() => setInspectorItem(item)} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
                                <Info className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" aria-label={`Share ${item.name}`} onClick={() => openShareModal(item)} className="p-1 rounded text-slate-500 hover:text-[#0364B8]">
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
              <dd className="capitalize font-medium">{inspectorItem.share_permission}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Modified</dt>
              <dd className="tabular-nums">{new Date(inspectorItem.updated_at).toLocaleString()}</dd>
            </div>
          </dl>
          <div className="pt-2 space-y-1.5">
            {inspectorItem.item_type === 'file' && (
              <>
                <button type="button" onClick={() => openPreview(inspectorItem)} className="w-full py-1.5 rounded bg-[#0364B8] text-white font-medium">
                  Preview File
                </button>
                <button type="button" onClick={() => openVersionsModal(inspectorItem)} className="w-full py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium">
                  Version History
                </button>
              </>
            )}
            <button type="button" onClick={() => openShareModal(inspectorItem)} className="w-full py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium">
              Manage Sharing
            </button>
          </div>
        </aside>
      )}

      {/* Move to Folder Modal */}
      {moveTargets.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <form onSubmit={submitMove} className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">Move {moveTargets.length} item(s)</h3>
              <button type="button" onClick={() => setMoveTargets([])}><X className="w-4 h-4" /></button>
            </div>
            <select value={moveDestId} onChange={(e) => setMoveDestId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
              <option value="">My Files (Root)</option>
              {folders.filter((f) => !moveTargets.includes(f.id)).map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMoveTargets([])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#0364B8] text-white font-medium">Move Here</button>
            </div>
          </form>
        </div>
      )}

      {/* Version History Modal */}
      {versionsTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm truncate">Versions — {versionsTarget.name}</h3>
              <button type="button" onClick={() => setVersionsTarget(null)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <button
                type="button"
                onClick={() => versionUploadRef.current?.click()}
                className="w-full py-2 rounded-lg bg-[#0364B8] text-white font-medium flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> Upload New Version
              </button>
              <input ref={versionUploadRef} type="file" className="hidden" onChange={(e) => handleUploadNewVersion(e.target.files)} />
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800">
              {versions.length === 0 ? (
                <div className="p-4 text-center text-slate-400">No saved revisions yet.</div>
              ) : (
                versions.map((v) => (
                  <div key={v.id} className="px-3 py-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold">Version v{v.version_number}</div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {formatBytes(v.size_bytes)} · {new Date(v.created_at).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreVersion(v.id)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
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
            <div className="space-y-2">
              <label className="block">
                <span className="text-slate-500">Share with collaborator emails (optional, comma-separated)</span>
                <input
                  type="text"
                  value={shareEmailsInput}
                  onChange={(e) => setShareEmailsInput(e.target.value)}
                  placeholder="teammate@company.com"
                  className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Link expiration (optional)</span>
                <input
                  type="datetime-local"
                  value={shareExpires}
                  onChange={(e) => setShareExpires(e.target.value)}
                  className="w-full mt-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['private', 'view', 'edit'] as const).map((perm) => (
                <button
                  key={perm}
                  type="button"
                  onClick={() => handleUpdateShare(shareTarget, perm)}
                  className={`py-2 rounded-lg border font-medium capitalize ${shareTarget.share_permission === perm ? 'bg-[#EFF6FC] border-[#0364B8] text-[#0364B8] dark:bg-blue-950/40 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  {perm === 'private' ? 'Private' : perm === 'view' ? 'Public View' : 'Public Edit'}
                </button>
              ))}
            </div>
            {shareTarget.share_permission !== 'private' && shareTarget.share_token && (
              <div className="space-y-2">
                <div className="text-slate-500">Shared endpoint:</div>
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
