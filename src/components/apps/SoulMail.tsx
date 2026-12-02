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
  Clock,
  Printer,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Link2,
  Image as ImageIcon,
  FileText,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { sanitizeEmailHtml, stripHtmlToText } from '../../utils/htmlSanitizer';
import { SharedFilePickerModal, type SharedFileItem } from '../common/SharedFilePickerModal';

interface MailAttachment {
  name: string;
  size?: number;
  type?: string;
  driveId?: string;
  dataUrl?: string;
}

interface MailMessage {
  id: string;
  thread_id: string;
  folder: string;
  from_address: string;
  to_addresses: string[];
  cc_addresses: string[];
  bcc_addresses: string[];
  labels?: string[];
  attachments?: MailAttachment[];
  scheduled_at?: string;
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

interface MailFolder {
  id: string;
  name: string;
  created_at?: string;
}

interface MailTemplate {
  id: string;
  name: string;
  subject: string;
  body_html: string;
}

interface ProviderStatus {
  envSmtpConfigured: boolean;
  smtpHost: string | null;
  soulIdEmail: string;
  reservedSoulAddress: string;
  note: string;
}

const SYSTEM_FOLDERS = [
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'important', label: 'Important', icon: Bookmark },
  { id: 'sent', label: 'Sent', icon: Send },
  { id: 'scheduled', label: 'Scheduled', icon: Clock },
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
  const [customFolders, setCustomFolders] = useState<MailFolder[]>([]);
  const [templates, setTemplates] = useState<MailTemplate[]>([]);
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
  const [bodyHtml, setBodyHtml] = useState('');
  const [accountId, setAccountId] = useState('');
  const [attachments, setAttachments] = useState<MailAttachment[]>([]);
  const [scheduledAt, setScheduledAt] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [workspacePickerOpen, setWorkspacePickerOpen] = useState(false);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('https://');
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [templateSaveOpen, setTemplateSaveOpen] = useState(false);
  const [composeNotice, setComposeNotice] = useState('');
  const [composeError, setComposeError] = useState('');

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [smtpEmail, setSmtpEmail] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [signature, setSignature] = useState('');
  const [editingSigAccountId, setEditingSigAccountId] = useState<string | null>(null);
  const [editingSigValue, setEditingSigValue] = useState('');

  const autosaveTimerRef = useRef<number | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const inlineImageInputRef = useRef<HTMLInputElement>(null);

  const loadMail = async () => {
    const res = await apiFetch<{
      providerStatus: ProviderStatus;
      accounts: MailAccount[];
      folders: MailFolder[];
      templates: MailTemplate[];
      messages: MailMessage[];
    }>('/api/mail');
    setProviderStatus(res.providerStatus);
    setAccounts(res.accounts || []);
    setCustomFolders(res.folders || []);
    setTemplates(res.templates || []);
    setMessages(res.messages || []);
    if (res.accounts?.[0] && !accountId) setAccountId(res.accounts[0].id);
  };

  useEffect(() => {
    loadMail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync compose editor content whenever compose opens
  useEffect(() => {
    if (composeOpen && editorRef.current) {
      if (editorRef.current.innerHTML !== bodyHtml) {
        editorRef.current.innerHTML = bodyHtml;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composeOpen]);

  // Draft autosave while compose modal is open
  useEffect(() => {
    if (!composeOpen) return;
    if (!toField.trim() && !subject.trim() && !stripHtmlToText(bodyHtml).trim()) return;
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
            body_html: bodyHtml,
            attachments,
            scheduled_at: scheduledAt,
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
  }, [composeOpen, toField, ccField, bccField, subject, bodyHtml, attachments, scheduledAt, draftId]);

  const openNewCompose = (prefill?: {
    to?: string;
    subject?: string;
    body?: string;
    draftId?: string;
  }) => {
    setDraftId(prefill?.draftId);
    setToField(prefill?.to || '');
    setCcField('');
    setBccField('');
    setSubject(prefill?.subject || '');
    const sig = accounts.find((a) => a.id === accountId)?.signature_html;
    const baseBody = prefill?.body || (sig ? `<p><br/></p><p>--<br/>${sanitizeEmailHtml(sig)}</p>` : '');
    setBodyHtml(baseBody);
    setAttachments([]);
    setScheduledAt('');
    setScheduleOpen(false);
    setComposeError('');
    setComposeNotice('');
    setComposeOpen(true);
    setTimeout(() => {
      if (editorRef.current) editorRef.current.innerHTML = baseBody;
    }, 20);
  };

  const applyFormat = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    if (editorRef.current) {
      setBodyHtml(editorRef.current.innerHTML);
    }
  };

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
          stripHtmlToText(m.body_html).toLowerCase().includes(q)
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
        body_html: bodyHtml,
        attachments,
        scheduled_at: scheduledAt,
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
          body_html: bodyHtml,
          attachments,
          scheduled_at: scheduledAt || undefined,
        }),
      });
      setComposeOpen(false);
      setDraftId(undefined);
      setAttachments([]);
      setScheduledAt('');
      loadMail();
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : 'Unable to send email.');
      loadMail();
    }
  };

  const handleAttachLocalFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((file) => {
      if (file.size > 4 * 1024 * 1024) {
        setComposeError(`"${file.name}" exceeds 4 MB direct mail attachment limit. Use SOUL Drive link instead.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setAttachments((prev) => [
          ...prev,
          { name: file.name, size: file.size, type: file.type, dataUrl: String(reader.result || '') },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleInsertInlineImage = (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      applyFormat('insertImage', String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleWorkspacePick = (item: SharedFileItem) => {
    if (item.app === 'drive') {
      setAttachments((prev) => [...prev, { name: item.title, size: item.size_bytes, type: item.mime_type, driveId: item.id }]);
    } else if (item.content_preview) {
      const snippet = `<p><strong>Shared from SOUL ${item.app}: ${item.title}</strong></p><blockquote>${item.content_preview}</blockquote>`;
      const next = `${bodyHtml}${snippet}`;
      setBodyHtml(next);
      if (editorRef.current) editorRef.current.innerHTML = next;
    } else {
      setAttachments((prev) => [...prev, { name: `${item.title} (${item.app})` }]);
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
    setSmtpEmail('');
    setSmtpHost('');
    setSmtpUser('');
    setSmtpPass('');
    setSignature('');
    loadMail();
  };

  const handleSaveSignature = async (accId: string) => {
    await apiFetch(`/api/mail/accounts/${accId}`, {
      method: 'PATCH',
      body: JSON.stringify({ signature_html: editingSigValue }),
    });
    setEditingSigAccountId(null);
    loadMail();
  };

  const handleDeleteAccount = async (accId: string) => {
    await apiFetch(`/api/mail/accounts/${accId}`, { method: 'DELETE' });
    if (accountId === accId) setAccountId('');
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
      'Content-Type: text/html; charset=utf-8',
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
    URL.revokeObjectURL(a.href);
  };

  const handleDeletePermanent = async (id: string) => {
    await apiFetch(`/api/mail/${id}`, { method: 'DELETE' });
    if (selectedId === id) setSelectedId('');
    loadMail();
  };

  const handleEmptyTrash = async () => {
    await apiFetch('/api/mail/empty-trash', { method: 'POST' });
    setSelectedId('');
    loadMail();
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

  const handleAddCustomFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    await apiFetch('/api/mail/folders', {
      method: 'POST',
      body: JSON.stringify({ name: clean }),
    });
    setNewFolderName('');
    setNewFolderOpen(false);
    loadMail();
  };

  const handleDeleteCustomFolder = async (id: string, name: string) => {
    await apiFetch(`/api/mail/folders/${id}`, { method: 'DELETE' });
    if (folder === name) setFolder('inbox');
    loadMail();
  };

  const handleSaveTemplate = async () => {
    if (!templateNameInput.trim()) return;
    await apiFetch('/api/mail/templates', {
      method: 'POST',
      body: JSON.stringify({
        name: templateNameInput.trim(),
        subject,
        body_html: bodyHtml,
      }),
    });
    setTemplateNameInput('');
    setTemplateSaveOpen(false);
    setComposeNotice('Template saved.');
    loadMail();
  };

  const handleDeleteTemplate = async (id: string) => {
    await apiFetch(`/api/mail/templates/${id}`, { method: 'DELETE' });
    loadMail();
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
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openNewCompose()}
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
          {folder === 'trash' && filtered.length > 0 && (
            <button
              type="button"
              onClick={handleEmptyTrash}
              className="px-2.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-medium flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Empty Trash
            </button>
          )}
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
        <aside className="w-full md:w-56 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-col gap-3 overflow-y-auto shrink-0 print:hidden">
          <nav className="space-y-0.5">
            {SYSTEM_FOLDERS.map((f) => {
              const Icon = f.icon;
              const isInbox = f.id === 'inbox';
              const folderCount = messages.filter((m) => m.folder === f.id).length;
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
                  {isInbox && unreadInboxCount > 0 ? (
                    <span className="text-[11px] font-bold tabular-nums">{unreadInboxCount}</span>
                  ) : f.id === 'scheduled' && folderCount > 0 ? (
                    <span className="text-[11px] text-slate-400 tabular-nums">{folderCount}</span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Custom Folders (DB-Persisted) */}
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
              <div key={cf.id} className="flex items-center group">
                <button
                  type="button"
                  onClick={() => { setFolder(cf.name); setActiveLabelFilter(''); setPage(0); setSelectedId(''); }}
                  className={`flex-1 flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium min-w-0 ${
                    folder === cf.name ? 'bg-[#EFF6FC] text-[#0078D4] dark:bg-blue-500/15 dark:text-blue-300' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Folder className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{cf.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete folder ${cf.name}`}
                  onClick={() => handleDeleteCustomFolder(cf.id, cf.name)}
                  className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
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
        <section className="w-full md:w-84 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col shrink-0 print:hidden">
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
                  <div className="text-xs font-medium truncate mt-0.5 flex items-center gap-1.5">
                    <span className="truncate">{m.subject || '(No subject)'}</span>
                    {(m.attachments || []).length > 0 && <Paperclip className="w-3 h-3 text-slate-400 shrink-0" />}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="text-[11px] text-slate-500 truncate">
                      {m.delivery_status === 'provider_not_configured'
                        ? 'Draft (SMTP not configured)'
                        : m.scheduled_at
                        ? `Scheduled: ${new Date(m.scheduled_at).toLocaleString()}`
                        : m.delivery_status}
                    </span>
                    {(m.labels || []).length > 0 && (
                      <span className="text-[10px] font-medium text-[#0078D4] dark:text-blue-400 truncate">
                        {(m.labels || []).join(' · ')}
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>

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
                  <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                    {selected.folder === 'drafts' && (
                      <button
                        type="button"
                        onClick={() =>
                          openNewCompose({
                            to: selected.to_addresses.join(', '),
                            subject: selected.subject,
                            body: selected.body_html,
                            draftId: selected.id,
                          })
                        }
                        className="px-2.5 py-1.5 rounded bg-[#0078D4] text-white text-xs font-medium flex items-center gap-1"
                      >
                        <FileEdit className="w-3.5 h-3.5" /> Resume Draft
                      </button>
                    )}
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
                      aria-label="Print email"
                      title="Print"
                      onClick={() => window.print()}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      <Printer className="w-3.5 h-3.5" />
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
                      onClick={() =>
                        openNewCompose({
                          to: selected.from_address,
                          subject: `Re: ${selected.subject}`,
                          body: `<p><br/></p><blockquote><strong>On ${new Date(selected.created_at).toLocaleString()}, ${selected.from_address} wrote:</strong><br/>${sanitizeEmailHtml(selected.body_html)}</blockquote>`,
                        })
                      }
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                    >
                      <Reply className="w-3.5 h-3.5" /> Reply
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openNewCompose({
                          to: [...selected.to_addresses, selected.from_address].join(', '),
                          subject: `Re: ${selected.subject}`,
                          body: `<p><br/></p><blockquote>${sanitizeEmailHtml(selected.body_html)}</blockquote>`,
                        })
                      }
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1"
                    >
                      <ReplyAll className="w-3.5 h-3.5" /> All
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openNewCompose({
                          subject: `Fwd: ${selected.subject}`,
                          body: `<p>---------- Forwarded message ---------</p>${sanitizeEmailHtml(selected.body_html)}`,
                        })
                      }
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
                        <option key={cf.id} value={cf.name}>{cf.name}</option>
                      ))}
                    </select>
                    {selected.folder === 'trash' && (
                      <button
                        type="button"
                        onClick={() => handleDeletePermanent(selected.id)}
                        className="px-2.5 py-1.5 rounded bg-red-600 text-white text-xs font-medium"
                      >
                        Delete Forever
                      </button>
                    )}
                  </div>
                </div>

                {/* Label Assignment Strip */}
                <div className="flex flex-wrap items-center gap-1.5 text-xs print:hidden">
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

                {/* Conversation Thread Messages (Sanitized Rich HTML) */}
                <div className="space-y-4">
                  {(threadMode ? threadMessages : [selected]).map((item) => (
                    <div key={item.id} className="p-4 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0D1017]/50 space-y-2.5">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{item.from_address}</span>
                        <span className="tabular-nums">{new Date(item.created_at).toLocaleString()}</span>
                      </div>
                      <div
                        className="text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:text-slate-500"
                        dangerouslySetInnerHTML={{ __html: sanitizeEmailHtml(item.body_html) }}
                      />
                      {(item.attachments || []).length > 0 && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap gap-2">
                          {(item.attachments || []).map((att, idx) => (
                            <span key={`${att.name}-${idx}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821] text-xs">
                              <Paperclip className="w-3 h-3 text-[#0078D4]" />
                              <span>{att.name}</span>
                              {att.driveId && (
                                <a href={`/api/drive/download/${att.driveId}`} className="text-[#0078D4] hover:underline font-medium">Download</a>
                              )}
                              {att.dataUrl && (
                                <a href={att.dataUrl} download={att.name} className="text-[#0078D4] hover:underline font-medium">Save</a>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Rich Compose Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <form onSubmit={handleSendMail} className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 shadow-2xl">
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

            {/* Templates Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-400">Templates:</span>
                {templates.map((tpl) => (
                  <span key={tpl.id} className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        if (tpl.subject && !subject.trim()) setSubject(tpl.subject);
                        const next = `${tpl.body_html}${bodyHtml}`;
                        setBodyHtml(next);
                        if (editorRef.current) editorRef.current.innerHTML = next;
                      }}
                      className="px-2 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {tpl.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete template ${tpl.name}`}
                      onClick={() => handleDeleteTemplate(tpl.id)}
                      className="px-1 py-0.5 text-slate-400 hover:text-red-500 border-l border-slate-200 dark:border-slate-700"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
                {[
                  { label: 'Acknowledge', text: '<p>Thank you for reaching out. I have received this update and will review it shortly.</p>' },
                  { label: 'Schedule Sync', text: '<p>Are you available for a 20-minute sync tomorrow afternoon to finalize next steps?</p>' },
                ].map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      const next = `${tpl.text}${bodyHtml}`;
                      setBodyHtml(next);
                      if (editorRef.current) editorRef.current.innerHTML = next;
                    }}
                    className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setTemplateSaveOpen((v) => !v)}
                className="text-[#0078D4] dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <FileText className="w-3 h-3" /> Save as Template
              </button>
            </div>

            {templateSaveOpen && (
              <div className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs">
                <input
                  type="text"
                  value={templateNameInput}
                  onChange={(e) => setTemplateNameInput(e.target.value)}
                  placeholder="Template name..."
                  className="flex-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821]"
                />
                <button type="button" onClick={handleSaveTemplate} className="px-3 py-1 rounded bg-[#0078D4] text-white font-medium">
                  Save
                </button>
              </div>
            )}

            {/* Rich Formatting Toolbar */}
            <div className="flex flex-wrap items-center gap-1 p-1.5 rounded-t-lg border border-b-0 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#10141D]">
              <button type="button" onClick={() => applyFormat('bold')} title="Bold" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"><Bold className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => applyFormat('italic')} title="Italic" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"><Italic className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => applyFormat('underline')} title="Underline" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"><Underline className="w-3.5 h-3.5" /></button>
              <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" />
              <button type="button" onClick={() => applyFormat('insertUnorderedList')} title="Bullet List" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"><List className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => applyFormat('insertOrderedList')} title="Numbered List" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"><ListOrdered className="w-3.5 h-3.5" /></button>
              <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-0.5" />
              <button type="button" onClick={() => setLinkPopoverOpen((v) => !v)} title="Insert Link" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"><Link2 className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => inlineImageInputRef.current?.click()} title="Insert Inline Image" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"><ImageIcon className="w-3.5 h-3.5" /></button>
              <input ref={inlineImageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleInsertInlineImage(e.target.files)} />
            </div>

            {linkPopoverOpen && (
              <div className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs">
                <input type="url" value={linkUrlInput} onChange={(e) => setLinkUrlInput(e.target.value)} placeholder="https://example.com" className="flex-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821]" />
                <button
                  type="button"
                  onClick={() => {
                    if (linkUrlInput.trim()) applyFormat('createLink', linkUrlInput.trim());
                    setLinkPopoverOpen(false);
                  }}
                  className="px-2.5 py-1 rounded bg-[#0078D4] text-white"
                >
                  Apply Link
                </button>
              </div>
            )}

            <div
              ref={editorRef}
              contentEditable
              onInput={(e) => setBodyHtml(e.currentTarget.innerHTML)}
              aria-label="Email message body"
              className="min-h-[170px] max-h-64 overflow-y-auto px-3 py-2.5 rounded-b-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017] text-sm focus:outline-none focus:ring-2 focus:ring-[#0078D4] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-[#0078D4] [&_a]:underline [&_img]:max-h-48"
            />

            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-xs">
                {attachments.map((att, idx) => (
                  <span key={`${att.name}-${idx}`} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 flex items-center gap-1.5">
                    <Paperclip className="w-3 h-3 text-[#0078D4]" /> {att.name}
                    <button type="button" onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}

            {scheduleOpen && (
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] flex flex-wrap items-center gap-2 text-xs">
                <Clock className="w-4 h-4 text-[#0078D4]" />
                <span>Send later at:</span>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821]"
                />
                {scheduledAt && (
                  <button type="button" onClick={() => setScheduledAt('')} className="text-slate-500 hover:underline">Clear</button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={handleSaveDraft} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">
                  Save Draft
                </button>
                <button type="button" onClick={() => attachInputRef.current?.click()} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1">
                  <Paperclip className="w-3.5 h-3.5" /> Attach File
                </button>
                <input ref={attachInputRef} type="file" multiple className="hidden" onChange={(e) => handleAttachLocalFiles(e.target.files)} />
                <button type="button" onClick={() => setWorkspacePickerOpen(true)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1">
                  <Folder className="w-3.5 h-3.5 text-[#0078D4]" /> Workspace File
                </button>
                <button type="button" onClick={() => setScheduleOpen((v) => !v)} className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1 ${scheduledAt ? 'border-[#0078D4] text-[#0078D4]' : 'border-slate-300 dark:border-slate-700'}`}>
                  <Clock className="w-3.5 h-3.5" /> Schedule
                </button>
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" /> {scheduledAt ? 'Schedule Send' : 'Send Email'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mail Account Architecture & SMTP Configuration Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">SOUL Mail Accounts & Signatures</h3>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Close mail settings"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-xs space-y-1.5">
              <div><strong>SOUL ID Auth Email:</strong> {providerStatus?.soulIdEmail}</div>
              <div><strong>Reserved SOUL Address:</strong> {providerStatus?.reservedSoulAddress}</div>
              <div><strong>Connected Mailboxes:</strong> {accounts.length} configured</div>
            </div>

            {accounts.length > 0 && (
              <div className="space-y-2">
                {accounts.map((acc) => (
                  <div key={acc.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold">{acc.email_address}</div>
                        <div className="text-slate-500">{acc.smtp_host}:{acc.smtp_port}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => { setEditingSigAccountId(acc.id); setEditingSigValue(acc.signature_html || ''); }}
                          className="text-[#0078D4] hover:underline"
                        >
                          Edit Signature
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAccount(acc.id)}
                          className="text-red-500 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    {editingSigAccountId === acc.id && (
                      <div className="space-y-1.5 pt-1">
                        <textarea
                          rows={2}
                          value={editingSigValue}
                          onChange={(e) => setEditingSigValue(e.target.value)}
                          placeholder="HTML or plain text signature..."
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                        />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setEditingSigAccountId(null)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
                          <button type="button" onClick={() => handleSaveSignature(acc.id)} className="px-3 py-1 rounded bg-[#0078D4] text-white">Save Signature</button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddAccount} className="space-y-3 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="font-semibold">Add External SMTP Account</div>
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

      <SharedFilePickerModal
        open={workspacePickerOpen}
        onClose={() => setWorkspacePickerOpen(false)}
        onPick={handleWorkspacePick}
        title="Attach or Insert from SOUL Workspace"
      />
    </div>
  );
}
