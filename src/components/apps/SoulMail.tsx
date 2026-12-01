import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Inbox,
  Send,
  FileEdit,
  Archive,
  AlertOctagon,
  Trash2,
  Star,
  Bookmark,
  Plus,
  Search,
  Reply,
  ReplyAll,
  Forward,
  Settings,
  AlertCircle,
  X,
  Folder,
  Tag,
  MessageSquare,
  Paperclip,
  ChevronLeft,
  ChevronRight,
  Mail,
  MailOpen,
  Download,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface MailMessage {
  id: string;
  thread_id: string;
  folder: string;
  from_address: string;
  to_addresses: string[];
  cc_addresses: string[];
  bcc_addresses: string[];
  labels?: string[];
  subject: string;
  body_html: string;
  is_read: boolean;
  is_starred: boolean;
  is_important: boolean;
  delivery_status: string;
  created_at: string;
}

interface MailAccount {
  id: string;
  account_type: string;
  email_address: string;
  display_name: string;
  smtp_host: string;
  smtp_port: number;
  signature_html: string;
}

interface ProviderStatus {
  envSmtpConfigured: boolean;
  smtpHost: string | null;
  soulIdEmail: string;
  reservedSoulAddress: string;
  note: string;
}

interface DriveAttachmentCandidate {
  id: string;
  name: string;
  item_type: string;
}

const SYSTEM_FOLDERS = [
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'important', label: 'Important', icon: Bookmark },
  { id: 'sent', label: 'Sent', icon: Send },
  { id: 'drafts', label: 'Drafts', icon: FileEdit },
  { id: 'archive', label: 'Archive', icon: Archive },
  { id: 'spam', label: 'Spam', icon: AlertOctagon },
  { id: 'trash', label: 'Trash', icon: Trash2 },
];

const LABEL_OPTIONS = [
  { id: 'Work', dot: 'bg-blue-500' },
  { id: 'Finance', dot: 'bg-emerald-500' },
  { id: 'Urgent', dot: 'bg-red-500' },
  { id: 'Personal', dot: 'bg-purple-500' },
];

const PAGE_SIZE = 15;

export function SoulMail() {
  const [folder, setFolder] = useState('inbox');
  const [customFolders, setCustomFolders] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('soul_mail_custom_folders');
      return saved ? JSON.parse(saved) : ['Projects', 'Receipts'];
    } catch {
      return ['Projects', 'Receipts'];
    }
  });
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [activeLabelFilter, setActiveLabelFilter] = useState<string>('');
  const [threadMode, setThreadMode] = useState(true);
  const [page, setPage] = useState(0);

  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [accounts, setAccounts] = useState<MailAccount[]>([]);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [toField, setToField] = useState('');
  const [ccField, setCcField] = useState('');
  const [bccField, setBccField] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [accountId, setAccountId] = useState('');
  const [attachedNames, setAttachedNames] = useState<string[]>([]);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveAttachmentCandidate[]>([]);
  const [composeNotice, setComposeNotice] = useState('');
  const [composeError, setComposeError] = useState('');

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [smtpEmail, setSmtpEmail] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [signature, setSignature] = useState('');

  const autosaveTimerRef = useRef<number | null>(null);

  const loadMail = async () => {
    const res = await apiFetch<{
      providerStatus: ProviderStatus;
      accounts: MailAccount[];
      messages: MailMessage[];
    }>('/api/mail');
    setProviderStatus(res.providerStatus);
    setAccounts(res.accounts);
    setMessages(res.messages);
    if (res.accounts[0] && !accountId) setAccountId(res.accounts[0].id);
  };

  useEffect(() => {
    loadMail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draft autosave while compose modal is open
  useEffect(() => {
    if (!composeOpen) return;
    if (!toField.trim() && !subject.trim() && !body.trim()) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ id: string }>('/api/mail/drafts', {
          method: 'POST',
          body: JSON.stringify({
            id: draftId,
            to: toField,
            cc: ccField,
            bcc: bccField,
            subject,
            body_html: body,
          }),
        });
        setDraftId(res.id);
        setComposeNotice('Draft autosaved.');
      } catch {
        // silent background autosave
      }
    }, 1800);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [composeOpen, toField, ccField, bccField, subject, body, draftId]);

  const filtered = useMemo(() => {
    return messages.filter((m) => {
      if (folder === 'starred' && !m.is_starred) return false;
      else if (folder === 'important' && !m.is_important) return false;
      else if (folder !== 'starred' && folder !== 'important' && m.folder !== folder) return false;
      if (activeLabelFilter && !(m.labels || []).includes(activeLabelFilter)) return false;
      if (unreadOnly && m.is_read) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.subject.toLowerCase().includes(q) ||
          m.from_address.toLowerCase().includes(q) ||
          m.body_html.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [messages, folder, activeLabelFilter, unreadOnly, search]);

  const displayedList = useMemo(() => {
    if (!threadMode) return filtered;
    const seenThreads = new Set<string>();
    const threaded: MailMessage[] = [];
    for (const m of filtered) {
      const tid = m.thread_id || m.id;
      if (!seenThreads.has(tid)) {
        seenThreads.add(tid);
        threaded.push(m);
      }
    }
    return threaded;
  }, [filtered, threadMode]);

  const totalPages = Math.max(1, Math.ceil(displayedList.length / PAGE_SIZE));
  const pagedList = displayedList.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const selected = messages.find((m) => m.id === selectedId);
  const threadMessages = useMemo(() => {
    if (!selected) return [];
    const tid = selected.thread_id || selected.id;
    return messages
      .filter((m) => (m.thread_id || m.id) === tid)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }, [messages, selected]);

  const handleOpenMessage = async (msg: MailMessage) => {
    setSelectedId(msg.id);
    if (!msg.is_read) {
      await apiFetch(`/api/mail/${msg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_read: true }),
      });
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, is_read: true } : m)));
    }
  };

  const handleSaveDraft = async () => {
    const res = await apiFetch<{ id: string }>('/api/mail/drafts', {
      method: 'POST',
      body: JSON.stringify({
        id: draftId,
        to: toField,
        cc: ccField,
        bcc: bccField,
        subject,
        body_html: body,
      }),
    });
    setDraftId(res.id);
    setComposeNotice('Draft saved.');
    loadMail();
  };

  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposeError('');
    setComposeNotice('');
    const finalBody =
      attachedNames.length > 0
        ? `${body}\n\n[Drive Attachments Referenced: ${attachedNames.join(', ')}]`
        : body;
    try {
      await apiFetch('/api/mail/send', {
        method: 'POST',
        body: JSON.stringify({
          draftId,
          accountId: accountId || undefined,
          to: toField,
          cc: ccField,
          bcc: bccField,
          subject,
          body_html: finalBody,
        }),
      });
      setComposeOpen(false);
      setDraftId(undefined);
      setToField('');
      setCcField('');
      setBccField('');
      setSubject('');
      setBody('');
      setAttachedNames([]);
      loadMail();
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : 'Unable to send email.');
      loadMail();
    }
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/mail/accounts', {
      method: 'POST',
      body: JSON.stringify({
        email_address: smtpEmail,
        smtp_host: smtpHost,
        smtp_port: Number(smtpPort),
        smtp_user: smtpUser,
        smtp_pass: smtpPass,
        signature_html: signature,
      }),
    });
    setSettingsOpen(false);
    loadMail();
  };

  const toggleFlag = async (msg: MailMessage, field: 'is_starred' | 'is_important' | 'is_read') => {
    await apiFetch(`/api/mail/${msg.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: !msg[field] }),
    });
    loadMail();
  };

  const handleExportEml = (msg: MailMessage) => {
    const eml = [
      `From: ${msg.from_address}`,
      `To: ${msg.to_addresses.join(', ')}`,
      msg.cc_addresses.length ? `Cc: ${msg.cc_addresses.join(', ')}` : '',
      `Subject: ${msg.subject || '(No subject)'}`,
      `Date: ${new Date(msg.created_at).toUTCString()}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      msg.body_html,
    ]
      .filter(Boolean)
      .join('\r\n');
    const blob = new Blob([eml], { type: 'message/rfc822;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(msg.subject || 'message').replace(/[^a-z0-9-_]+/gi, '_')}.eml`;
    a.click();
  };

  const toggleLabel = async (msg: MailMessage, label: string) => {
    const current = msg.labels || [];
    const next = current.includes(label) ? current.filter((l) => l !== label) : [...current, label];
    await apiFetch(`/api/mail/${msg.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ labels: next }),
    });
    loadMail();
  };

  const moveFolder = async (id: string, targetFolder: string) => {
    await apiFetch(`/api/mail/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ folder: targetFolder }),
    });
    setSelectedId('');
    loadMail();
  };

  const handleAddCustomFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean || customFolders.includes(clean)) return;
    const next = [...customFolders, clean];
    setCustomFolders(next);
    localStorage.setItem('soul_mail_custom_folders', JSON.stringify(next));
    setNewFolderName('');
    setNewFolderOpen(false);
  };

  const openDriveAttachmentPicker = async () => {
    setDrivePickerOpen((v) => !v);
    if (driveFiles.length === 0) {
      const res = await apiFetch<{ items: DriveAttachmentCandidate[] }>('/api/drive');
      setDriveFiles(res.items.filter((i) => i.item_type === 'file'));
    }
  };

  const smtpReady = Boolean(providerStatus?.envSmtpConfigured || accounts.length > 0);
  const unreadInboxCount = messages.filter((m) => m.folder === 'inbox' && !m.is_read).length;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Honest Provider Status Banner */}
      {!smtpReady && (
        <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              External SMTP/IMAP mailbox not connected. Drafts save locally; sending external email requires configuring an SMTP server.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-2.5 py-1 rounded bg-amber-600 text-white font-medium hover:bg-amber-700"
          >
            Configure Mailbox
          </button>
        </div>
      )}

      {/* Outlook Command Bar */}
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDraftId(undefined);
              setComposeError('');
              setComposeNotice('');
              const sig = accounts.find((a) => a.id === accountId)?.signature_html;
              if (sig && !body) setBody(`\n\n--\n${sig}`);
              setComposeOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0078D4] hover:bg-[#106EBE] text-white font-medium shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" /> New Mail
          </button>
          <button
            type="button"
            onClick={() => setThreadMode((v) => !v)}
            className={`px-2.5 py-1.5 rounded-md border flex items-center gap-1 ${threadMode ? 'bg-[#EFF6FC] text-[#0078D4] border-[#0078D4]/40 dark:bg-blue-950/40 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700'}`}
          >
            <MessageSquare className="w-3.5 h-3.5" /> Threading {threadMode ? 'On' : 'Off'}
          </button>
        </div>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
        >
          <Settings className="w-3.5 h-3.5" /> Mail Accounts ({accounts.length})
        </button>
      </div>

      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* Folders & Labels Sidebar */}
        <aside className="w-full md:w-56 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-col gap-3 overflow-y-auto shrink-0">
          <nav className="space-y-0.5">
            {SYSTEM_FOLDERS.map((f) => {
              const Icon = f.icon;
              const isInbox = f.id === 'inbox';
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => { setFolder(f.id); setActiveLabelFilter(''); setPage(0); setSelectedId(''); }}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-md text-xs font-medium ${
                    folder === f.id && !activeLabelFilter
                      ? 'bg-[#EFF6FC] text-[#0078D4] dark:bg-blue-500/15 dark:text-blue-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-3.5 h-3.5" />
                    <span>{f.label}</span>
                  </span>
                  {isInbox && unreadInboxCount > 0 && (
                    <span className="text-[11px] font-bold tabular-nums">{unreadInboxCount}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Custom Folders */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <div className="px-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Folders</span>
              <button type="button" onClick={() => setNewFolderOpen((v) => !v)} aria-label="Create custom folder" className="hover:text-[#0078D4]">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {newFolderOpen && (
              <form onSubmit={handleAddCustomFolder} className="flex gap-1 px-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name..."
                  className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
                />
                <button type="submit" className="px-2 py-1 rounded bg-[#0078D4] text-white text-xs">Add</button>
              </form>
            )}
            {customFolders.map((cf) => (
              <button
                key={cf}
                type="button"
                onClick={() => { setFolder(cf); setActiveLabelFilter(''); setPage(0); setSelectedId(''); }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium ${
                  folder === cf ? 'bg-[#EFF6FC] text-[#0078D4] dark:bg-blue-500/15 dark:text-blue-300' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                <span className="truncate">{cf}</span>
              </button>
            ))}
          </div>

          {/* Labels */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Labels</div>
            {LABEL_OPTIONS.map((lbl) => (
              <button
                key={lbl.id}
                type="button"
                onClick={() => setActiveLabelFilter((prev) => (prev === lbl.id ? '' : lbl.id))}
                className={`w-full flex items-center gap-2 px-3 py-1 rounded-md text-xs ${
                  activeLabelFilter === lbl.id ? 'bg-[#EFF6FC] text-[#0078D4] dark:bg-blue-500/15 dark:text-blue-300 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${lbl.dot}`} />
                <span>{lbl.id}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Message List */}
        <section className="w-full md:w-84 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col shrink-0">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                placeholder="Search mail..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
                <span>Unread only</span>
              </label>
              <span className="tabular-nums">{displayedList.length} items</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {pagedList.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No messages in {folder}.</div>
            ) : (
              pagedList.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleOpenMessage(m)}
                  className={`w-full p-3 text-left transition-colors ${
                    selectedId === m.id ? 'bg-[#EFF6FC] dark:bg-blue-950/30 ring-1 ring-inset ring-blue-500/25' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`truncate ${!m.is_read ? 'font-bold text-slate-900 dark:text-white' : 'font-medium text-slate-700 dark:text-slate-300'}`}>
                      {m.to_addresses[0] || m.from_address}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {new Date(m.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-xs font-medium truncate mt-0.5">{m.subject || '(No subject)'}</div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="text-[11px] text-slate-500 truncate">
                      {m.delivery_status === 'provider_not_configured' ? 'Draft (SMTP not configured)' : m.delivery_status}
                    </span>
                    {(m.labels || []).length > 0 && (
                      <span className="text-[10px] font-medium text-[#0078D4] dark:text-blue-400 truncate">
                        {(m.labels || []).join(', ')}
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <button type="button" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"><ChevronLeft className="w-3.5 h-3.5" /></button>
              <span className="tabular-nums text-slate-500">Page {page + 1} / {totalPages}</span>
              <button type="button" disabled={page >= totalPages - 1} onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"><ChevronRight className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </section>

        {/* Reading Pane */}
        <section className="flex-1 bg-[#F3F4F6] dark:bg-[#0D1017] p-6 overflow-y-auto">
          {!selected ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-sm">
              <Mail className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-3" />
              Select a message to read or compose a new email.
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h2 className="font-display text-lg font-bold">{selected.subject || '(No subject)'}</h2>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 space-y-0.5">
                      <div>From: {selected.from_address}</div>
                      <div>To: {selected.to_addresses.join(', ')}</div>
                      {selected.cc_addresses.length > 0 && <div>CC: {selected.cc_addresses.join(', ')}</div>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={selected.is_read ? 'Mark as unread' : 'Mark as read'}
                      title={selected.is_read ? 'Mark as unread' : 'Mark as read'}
                      onClick={() => toggleFlag(selected, 'is_read')}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {selected.is_read ? <Mail className="w-3.5 h-3.5" /> : <MailOpen className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      aria-label="Export EML"
                      title="Export .eml"
                      onClick={() => handleExportEml(selected)}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" aria-label="Star email" onClick={() => toggleFlag(selected, 'is_starred')} className={`p-1.5 rounded border border-slate-200 dark:border-slate-700 ${selected.is_starred ? 'text-amber-500' : ''}`}>
                      <Star className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" aria-label="Mark important" onClick={() => toggleFlag(selected, 'is_important')} className={`p-1.5 rounded border border-slate-200 dark:border-slate-700 ${selected.is_important ? 'text-[#0078D4]' : ''}`}>
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToField(selected.from_address);
                        setSubject(`Re: ${selected.subject}`);
                        setBody(`\n\n--- Original ---\n${selected.body_html}`);
                        setComposeOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                    >
                      <Reply className="w-3.5 h-3.5" /> Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToField([...selected.to_addresses, selected.from_address].join(', '));
                        setSubject(`Re: ${selected.subject}`);
                        setComposeOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                    >
                      <ReplyAll className="w-3.5 h-3.5" /> All
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToField('');
                        setSubject(`Fwd: ${selected.subject}`);
                        setBody(selected.body_html);
                        setComposeOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                    >
                      <Forward className="w-3.5 h-3.5" /> Fwd
                    </button>
                    <select
                      aria-label="Move to folder"
                      value={selected.folder}
                      onChange={(e) => moveFolder(selected.id, e.target.value)}
                      className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
                    >
                      <option value="inbox">Inbox</option>
                      <option value="archive">Archive</option>
                      <option value="spam">Spam</option>
                      <option value="trash">Trash</option>
                      {customFolders.map((cf) => (
                        <option key={cf} value={cf}>{cf}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Label Assignment Strip */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-400 flex items-center gap-1"><Tag className="w-3 h-3" /> Labels:</span>
                  {LABEL_OPTIONS.map((lbl) => {
                    const active = (selected.labels || []).includes(lbl.id);
                    return (
                      <button
                        key={lbl.id}
                        type="button"
                        onClick={() => toggleLabel(selected, lbl.id)}
                        className={`px-2 py-0.5 rounded border text-[11px] flex items-center gap-1 ${
                          active ? 'bg-[#EFF6FC] border-[#0078D4] text-[#0078D4] dark:bg-blue-950/40 dark:text-blue-300 font-medium' : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${lbl.dot}`} />
                        {lbl.id}
                      </button>
                    );
                  })}
                </div>

                {/* Conversation Thread Messages */}
                <div className="space-y-4">
                  {(threadMode ? threadMessages : [selected]).map((item) => (
                    <div key={item.id} className="p-4 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0D1017]/50 space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{item.from_address}</span>
                        <span className="tabular-nums">{new Date(item.created_at).toLocaleString()}</span>
                      </div>
                      <div className="text-sm whitespace-pre-wrap leading-relaxed">{item.body_html}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Compose Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <form onSubmit={handleSendMail} className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">New Message</h3>
              <button type="button" onClick={() => setComposeOpen(false)} aria-label="Close compose"><X className="w-4 h-4" /></button>
            </div>
            {composeError && <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 text-xs">{composeError}</div>}
            {composeNotice && <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 text-xs">{composeNotice}</div>}

            {accounts.length > 0 && (
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>From: {a.display_name} ({a.email_address})</option>
                ))}
              </select>
            )}

            <input type="text" required placeholder="To (comma-separated emails)" value={toField} onChange={(e) => setToField(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input type="text" placeholder="CC" value={ccField} onChange={(e) => setCcField(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
              <input type="text" placeholder="BCC" value={bccField} onChange={(e) => setBccField(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
            </div>
            <input type="text" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm" />
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400">Quick templates:</span>
              {[
                { label: 'Acknowledge', text: 'Thank you for reaching out. I have received this update and will review it shortly.' },
                { label: 'Schedule Sync', text: 'Are you available for a 20-minute sync tomorrow afternoon to finalize next steps?' },
                { label: 'Request Follow-up', text: 'Following up on our previous thread—please let me know once the deliverables are ready for review.' },
              ].map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => setBody((prev) => (prev.trim() ? `${tpl.text}\n\n${prev}` : tpl.text))}
                  className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
            <textarea rows={7} placeholder="Write your message..." value={body} onChange={(e) => setBody(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm" />

            {attachedNames.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-xs">
                {attachedNames.map((n) => (
                  <span key={n} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 flex items-center gap-1">
                    <Paperclip className="w-3 h-3" /> {n}
                    <button type="button" onClick={() => setAttachedNames((prev) => prev.filter((x) => x !== n))}><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}

            {drivePickerOpen && (
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] max-h-32 overflow-y-auto space-y-1 text-xs">
                <div className="font-semibold text-slate-500">Attach Reference from SOUL Drive:</div>
                {driveFiles.length === 0 ? (
                  <div className="text-slate-400">No files in SOUL Drive yet.</div>
                ) : (
                  driveFiles.map((df) => (
                    <button
                      key={df.id}
                      type="button"
                      onClick={() => {
                        if (!attachedNames.includes(df.name)) setAttachedNames((prev) => [...prev, df.name]);
                        setDrivePickerOpen(false);
                      }}
                      className="w-full text-left px-2 py-1 rounded hover:bg-white dark:hover:bg-slate-800 flex items-center gap-2"
                    >
                      <Paperclip className="w-3 h-3 text-[#0078D4]" /> {df.name}
                    </button>
                  ))
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                <button type="button" onClick={handleSaveDraft} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">
                  Save Draft
                </button>
                <button type="button" onClick={openDriveAttachmentPicker} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1">
                  <Paperclip className="w-3.5 h-3.5" /> Attach from Drive
                </button>
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" /> Send Email
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mail Account Architecture & SMTP Configuration Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">SOUL Mail Identity & Provider Setup</h3>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Close mail settings"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-xs space-y-1.5">
              <div><strong>1. SOUL ID Auth Email:</strong> {providerStatus?.soulIdEmail}</div>
              <div><strong>2. Future SOUL-Hosted Mailbox:</strong> {providerStatus?.reservedSoulAddress} (requires custom domain MX/DNS & mail infrastructure)</div>
              <div><strong>3. External Connected Mailboxes:</strong> {accounts.length} configured</div>
            </div>
            <form onSubmit={handleAddAccount} className="space-y-3 text-xs">
              <input type="email" required placeholder="Sender Email Address" value={smtpEmail} onChange={(e) => setSmtpEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <div className="grid grid-cols-3 gap-2">
                <input type="text" required placeholder="SMTP Host (e.g. smtp.gmail.com)" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} className="col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                <input type="number" required placeholder="Port" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="text" required placeholder="SMTP Username" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                <input type="password" required placeholder="SMTP Password / App Password" value={smtpPass} onChange={(e) => setSmtpPass(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              </div>
              <input type="text" placeholder="Default Email Signature" value={signature} onChange={(e) => setSignature(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <button type="submit" className="w-full py-2 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] text-white font-medium">
                Save External SMTP Account
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
