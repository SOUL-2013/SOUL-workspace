import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Download,
  Upload,
  Mail,
  Phone,
  Building2,
  Edit3,
  Copy,
  Check,
  UserPlus,
  X,
  Star,
  MapPin,
  GitMerge,
  Camera,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface Contact {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  company: string;
  role_title: string;
  group_name: string;
  notes: string;
  avatar_url?: string;
  secondary_email?: string;
  secondary_phone?: string;
  address?: string;
  favorite?: boolean;
}

function resizeAvatarToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(String(reader.result));
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function SoulContacts() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [letterFilter, setLetterFilter] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  // Create form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [secondaryEmail, setSecondaryEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [address, setAddress] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [company, setCompany] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [groupName, setGroupName] = useState('General');
  const [notes, setNotes] = useState('');

  // Edit state
  const [editDraft, setEditDraft] = useState<Contact | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const vcardImportRef = useRef<HTMLInputElement>(null);
  const createAvatarRef = useRef<HTMLInputElement>(null);
  const editAvatarRef = useRef<HTMLInputElement>(null);

  const loadContacts = async () => {
    const res = await apiFetch<{ contacts: Contact[] }>('/api/contacts');
    setContacts(res.contacts);
    if (!selectedId && res.contacts[0]) {
      setSelectedId(res.contacts[0].id);
    }
  };

  useEffect(() => {
    loadContacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedContact = contacts.find((c) => c.id === selectedId) || null;

  const duplicateGroups = useMemo(() => {
    const byKey = new Map<string, Contact[]>();
    for (const c of contacts) {
      const key = (c.email || c.full_name).trim().toLowerCase();
      if (!key) continue;
      const arr = byKey.get(key) || [];
      arr.push(c);
      byKey.set(key, arr);
    }
    return Array.from(byKey.values()).filter((g) => g.length > 1);
  }, [contacts]);

  const handleMergeDuplicates = async (group: Contact[]) => {
    const [primary, ...dups] = group;
    if (!primary || dups.length === 0) return;
    const res = await apiFetch<{ contact: Contact }>('/api/contacts/merge', {
      method: 'POST',
      body: JSON.stringify({ keepId: primary.id, mergeIds: dups.map((d) => d.id) }),
    });
    await loadContacts();
    setSelectedId(res.contact.id);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const res = await apiFetch<{ contact: Contact }>('/api/contacts', {
      method: 'POST',
      body: JSON.stringify({
        full_name: fullName,
        email,
        secondary_email: secondaryEmail,
        phone,
        secondary_phone: secondaryPhone,
        address,
        avatar_url: avatarUrl,
        company,
        role_title: roleTitle,
        group_name: groupName,
        notes,
      }),
    });
    setFullName('');
    setEmail('');
    setSecondaryEmail('');
    setPhone('');
    setSecondaryPhone('');
    setAddress('');
    setAvatarUrl('');
    setCompany('');
    setRoleTitle('');
    setNotes('');
    setShowCreate(false);
    await loadContacts();
    setSelectedId(res.contact.id);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft) return;
    const res = await apiFetch<{ contact: Contact }>(`/api/contacts/${editDraft.id}`, {
      method: 'PUT',
      body: JSON.stringify(editDraft),
    });
    setContacts((prev) => prev.map((c) => (c.id === res.contact.id ? res.contact : c)));
    setEditing(false);
    setEditDraft(null);
  };

  const handleToggleFavorite = async (c: Contact) => {
    const res = await apiFetch<{ contact: Contact }>(`/api/contacts/${c.id}`, {
      method: 'PUT',
      body: JSON.stringify({ favorite: !c.favorite }),
    });
    setContacts((prev) => prev.map((item) => (item.id === c.id ? res.contact : item)));
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/contacts/${id}`, { method: 'DELETE' });
    const next = contacts.filter((c) => c.id !== id);
    setContacts(next);
    if (selectedId === id) setSelectedId(next[0]?.id || '');
    setEditing(false);
  };

  const exportCsv = () => {
    const headers = ['full_name', 'email', 'secondary_email', 'phone', 'secondary_phone', 'company', 'role_title', 'group_name', 'address', 'notes'];
    const csv = [
      headers.join(','),
      ...contacts.map((c) => headers.map((h) => JSON.stringify(c[h as keyof Contact] || '')).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'soul-contacts.csv';
    a.click();
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return;
    const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim().toLowerCase());
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((v) => v.replace(/^"|"$/g, '').trim());
      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = cols[idx] || '';
      });
      const name = row.full_name || row.name;
      if (name) {
        await apiFetch('/api/contacts', {
          method: 'POST',
          body: JSON.stringify({
            full_name: name,
            email: row.email || '',
            secondary_email: row.secondary_email || '',
            phone: row.phone || '',
            secondary_phone: row.secondary_phone || '',
            company: row.company || '',
            role_title: row.role_title || row.title || '',
            group_name: row.group_name || 'Imported',
            address: row.address || '',
            notes: row.notes || '',
          }),
        });
      }
    }
    e.target.value = '';
    loadContacts();
  };

  const handleImportVcard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const cards = text.split(/END:VCARD/i).filter((c) => /BEGIN:VCARD/i.test(c));
    for (const card of cards) {
      const getField = (prefix: RegExp) => {
        const line = card.split(/\r?\n/).find((l) => prefix.test(l));
        return line ? line.split(':').slice(1).join(':').trim() : '';
      };
      const fn = getField(/^FN[:;]/i) || getField(/^N[:;]/i).replace(/;/g, ' ').trim();
      if (!fn) continue;
      await apiFetch('/api/contacts', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fn,
          email: getField(/^EMAIL/i),
          phone: getField(/^TEL/i),
          company: getField(/^ORG/i),
          role_title: getField(/^TITLE/i),
          address: getField(/^ADR/i).replace(/;/g, ' ').trim(),
          notes: getField(/^NOTE/i).replace(/\\n/g, '\n'),
          group_name: 'vCard Import',
        }),
      });
    }
    e.target.value = '';
    loadContacts();
  };

  const copyText = (val: string, field: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 1400);
  };

  const exportVcard = (c: Contact) => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${c.full_name}`,
      c.company ? `ORG:${c.company}` : '',
      c.role_title ? `TITLE:${c.role_title}` : '',
      c.email ? `EMAIL;TYPE=INTERNET:${c.email}` : '',
      c.secondary_email ? `EMAIL;TYPE=HOME:${c.secondary_email}` : '',
      c.phone ? `TEL;TYPE=WORK:${c.phone}` : '',
      c.secondary_phone ? `TEL;TYPE=CELL:${c.secondary_phone}` : '',
      c.address ? `ADR:;;${c.address}` : '',
      c.notes ? `NOTE:${c.notes.replace(/\n/g, '\\n')}` : '',
      'END:VCARD',
    ]
      .filter(Boolean)
      .join('\r\n');
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${c.full_name.replace(/[^a-z0-9-_]+/gi, '_')}.vcf`;
    a.click();
  };

  const groups = Array.from(new Set(contacts.map((c) => c.group_name)));
  const availableLetters = Array.from(
    new Set(contacts.map((c) => c.full_name.trim()[0]?.toUpperCase()).filter((ch) => ch && /[A-Z]/.test(ch)))
  ).sort();

  const filtered = contacts.filter((c) => {
    if (favoritesOnly && !c.favorite) return false;
    if (groupFilter !== 'all' && c.group_name !== groupFilter) return false;
    if (letterFilter !== 'all' && !c.full_name.trim().toUpperCase().startsWith(letterFilter)) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.secondary_email || '').toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q)
    );
  });

  const initials = (name: string) =>
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0].toUpperCase())
      .join('') || 'C';

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Command Bar */}
      <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="px-3.5 py-1.5 rounded-md bg-[#0078D4] hover:bg-[#106EBE] text-white font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" /> New Contact
          </button>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people..."
              className="pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
            />
          </div>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="Filter by group"
            className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017]"
          >
            <option value="all">All Lists ({contacts.length})</option>
            {groups.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`px-2.5 py-1.5 rounded-md border flex items-center gap-1 whitespace-nowrap ${
              favoritesOnly ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-600' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <Star className="w-3.5 h-3.5" /> Favorites
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => vcardImportRef.current?.click()}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" /> Import .vcf
          </button>
          <input ref={vcardImportRef} type="file" accept=".vcf,text/vcard" className="hidden" onChange={handleImportVcard} />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" /> Import CSV
          </button>
          <input ref={importRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCsv} />
          <button
            type="button"
            onClick={exportCsv}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* Duplicate Detection Banner */}
      {duplicateGroups.length > 0 && (
        <div className="px-6 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
          <span className="flex items-center gap-1.5 font-medium">
            <GitMerge className="w-4 h-4" />
            {duplicateGroups.length} potential duplicate contact group{duplicateGroups.length > 1 ? 's' : ''} detected ({duplicateGroups[0][0].full_name}).
          </span>
          <button
            type="button"
            onClick={() => handleMergeDuplicates(duplicateGroups[0])}
            className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-medium"
          >
            Merge &ldquo;{duplicateGroups[0][0].full_name}&rdquo; ({duplicateGroups[0].length})
          </button>
        </div>
      )}

      {/* Master-Detail Split View */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Contact Directory List */}
        <div className="w-full lg:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col">
          {availableLetters.length > 0 && (
            <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => setLetterFilter('all')}
                className={`px-1.5 py-0.5 rounded font-medium ${letterFilter === 'all' ? 'bg-[#0078D4] text-white' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >
                All
              </button>
              {availableLetters.map((ltr) => (
                <button
                  key={ltr}
                  type="button"
                  onClick={() => setLetterFilter((prev) => (prev === ltr ? 'all' : ltr))}
                  className={`px-1.5 py-0.5 rounded font-medium ${letterFilter === ltr ? 'bg-[#0078D4] text-white' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  {ltr}
                </button>
              ))}
            </div>
          )}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No contacts match your filter. Click &ldquo;New Contact&rdquo; to add one.
              </div>
            ) : (
              filtered.map((c) => (
                <div
                  key={c.id}
                  className={`w-full px-4 py-3 flex items-center gap-3 transition ${
                    selectedId === c.id
                      ? 'bg-[#EFF6FC] dark:bg-[#0078D4]/15 ring-1 ring-inset ring-blue-500/25'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      setEditing(false);
                      setEditDraft(null);
                    }}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    {c.avatar_url ? (
                      <img src={c.avatar_url} alt={c.full_name} className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#0078D4]/15 text-[#0078D4] dark:text-blue-300 font-display font-bold text-xs flex items-center justify-center shrink-0">
                        {initials(c.full_name)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{c.full_name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {c.role_title ? `${c.role_title} · ` : ''}
                        {c.company || c.email || c.group_name}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Favorite ${c.full_name}`}
                    onClick={() => handleToggleFavorite(c)}
                    className={c.favorite ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500'}
                  >
                    <Star className="w-3.5 h-3.5" fill={c.favorite ? 'currentColor' : 'none'} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Contact Inspector */}
        <div className="flex-1 p-6 overflow-y-auto">
          {selectedContact ? (
            editing && editDraft ? (
              <form
                onSubmit={handleSaveEdit}
                className="max-w-2xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="font-display text-base font-bold">Edit Contact</h2>
                  <button type="button" onClick={() => setEditing(false)} className="text-slate-400 hover:text-slate-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  {editDraft.avatar_url ? (
                    <img src={editDraft.avatar_url} alt={editDraft.full_name} className="w-14 h-14 rounded-full object-cover border border-slate-200" />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-[#0078D4] text-white font-display font-bold text-lg flex items-center justify-center">
                      {initials(editDraft.full_name)}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => editAvatarRef.current?.click()}
                    className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"
                  >
                    <Camera className="w-3.5 h-3.5" /> Change Photo
                  </button>
                  <input
                    ref={editAvatarRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setEditDraft({ ...editDraft, avatar_url: await resizeAvatarToDataUrl(f) });
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Full Name</label>
                    <input type="text" required value={editDraft.full_name} onChange={(e) => setEditDraft({ ...editDraft, full_name: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Primary Email</label>
                    <input type="email" value={editDraft.email} onChange={(e) => setEditDraft({ ...editDraft, email: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Secondary Email</label>
                    <input type="email" value={editDraft.secondary_email || ''} onChange={(e) => setEditDraft({ ...editDraft, secondary_email: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Primary Phone</label>
                    <input type="text" value={editDraft.phone} onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Secondary Phone</label>
                    <input type="text" value={editDraft.secondary_phone || ''} onChange={(e) => setEditDraft({ ...editDraft, secondary_phone: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Company</label>
                    <input type="text" value={editDraft.company} onChange={(e) => setEditDraft({ ...editDraft, company: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Job Title</label>
                    <input type="text" value={editDraft.role_title} onChange={(e) => setEditDraft({ ...editDraft, role_title: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Contact List / Group</label>
                    <input type="text" value={editDraft.group_name} onChange={(e) => setEditDraft({ ...editDraft, group_name: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-500 mb-1">Physical Address</label>
                  <input type="text" value={editDraft.address || ''} onChange={(e) => setEditDraft({ ...editDraft, address: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                </div>

                <div>
                  <label className="block font-medium text-slate-500 mb-1">Notes</label>
                  <textarea rows={3} value={editDraft.notes} onChange={(e) => setEditDraft({ ...editDraft, notes: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                </div>

                <div className="flex items-center gap-2">
                  <button type="submit" className="px-4 py-2 rounded-md bg-[#0078D4] text-white font-medium">Save Changes</button>
                  <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-md border border-slate-300 dark:border-slate-700">Cancel</button>
                </div>
              </form>
            ) : (
              <div className="max-w-2xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {selectedContact.avatar_url ? (
                      <img src={selectedContact.avatar_url} alt={selectedContact.full_name} className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-slate-700" />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-[#0078D4] text-white font-display font-bold text-lg flex items-center justify-center">
                        {initials(selectedContact.full_name)}
                      </div>
                    )}
                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>{selectedContact.full_name}</span>
                        <button
                          type="button"
                          aria-label="Toggle favorite contact"
                          onClick={() => handleToggleFavorite(selectedContact)}
                          className={selectedContact.favorite ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500'}
                        >
                          <Star className="w-4 h-4" fill={selectedContact.favorite ? 'currentColor' : 'none'} />
                        </button>
                      </h2>
                      <p className="text-xs text-slate-500">
                        {selectedContact.role_title || 'Workspace Contact'}
                        {selectedContact.company ? ` at ${selectedContact.company}` : ''}
                        {` · ${selectedContact.group_name}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => exportVcard(selectedContact)}
                      className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> vCard
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditDraft({ ...selectedContact });
                        setEditing(true);
                      }}
                      className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${selectedContact.full_name}`}
                      onClick={() => handleDelete(selectedContact.id)}
                      className="px-3 py-1.5 rounded-md border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0D1017] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-slate-400 flex items-center gap-1"><Mail className="w-3 h-3" /> Primary Email</div>
                      <div className="font-medium truncate mt-0.5">{selectedContact.email || 'Not provided'}</div>
                      {selectedContact.secondary_email && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">Alt: {selectedContact.secondary_email}</div>
                      )}
                    </div>
                    {selectedContact.email && (
                      <button
                        type="button"
                        aria-label="Copy email"
                        onClick={() => copyText(selectedContact.email, 'email')}
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
                      >
                        {copiedField === 'email' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>

                  <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0D1017] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-slate-400 flex items-center gap-1"><Phone className="w-3 h-3" /> Primary Phone</div>
                      <div className="font-medium truncate mt-0.5">{selectedContact.phone || 'Not provided'}</div>
                      {selectedContact.secondary_phone && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">Alt: {selectedContact.secondary_phone}</div>
                      )}
                    </div>
                    {selectedContact.phone && (
                      <button
                        type="button"
                        aria-label="Copy phone"
                        onClick={() => copyText(selectedContact.phone, 'phone')}
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
                      >
                        {copiedField === 'phone' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>

                  <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0D1017]">
                    <div className="text-slate-400 flex items-center gap-1"><Building2 className="w-3 h-3" /> Organization</div>
                    <div className="font-medium mt-0.5">{selectedContact.company || 'Not specified'}</div>
                  </div>

                  <div className="p-3 rounded-md bg-slate-50 dark:bg-[#0D1017]">
                    <div className="text-slate-400 flex items-center gap-1"><MapPin className="w-3 h-3" /> Address</div>
                    <div className="font-medium mt-0.5">{selectedContact.address || 'Not provided'}</div>
                  </div>
                </div>

                {selectedContact.notes && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div className="font-semibold text-slate-500 mb-1">Notes</div>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">{selectedContact.notes}</p>
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 text-xs">
              Select a contact from the directory or click &ldquo;New Contact&rdquo; to create one.
            </div>
          )}
        </div>
      </div>

      {/* Create Contact Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-bold">New Contact</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-3">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar preview" className="w-12 h-12 rounded-full object-cover border" />
              ) : (
                <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                  <Camera className="w-5 h-5" />
                </div>
              )}
              <button
                type="button"
                onClick={() => createAvatarRef.current?.click()}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700"
              >
                Upload Photo
              </button>
              <input
                ref={createAvatarRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setAvatarUrl(await resizeAvatarToDataUrl(f));
                }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="text" required placeholder="Full name *" value={fullName} onChange={(e) => setFullName(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="email" placeholder="Primary email" value={email} onChange={(e) => setEmail(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="email" placeholder="Secondary email" value={secondaryEmail} onChange={(e) => setSecondaryEmail(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Primary phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Secondary phone" value={secondaryPhone} onChange={(e) => setSecondaryPhone(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Job Title" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Group (e.g. Partners)" value={groupName} onChange={(e) => setGroupName(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
            </div>
            <input type="text" placeholder="Physical address" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
            <textarea rows={3} placeholder="Notes..." value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-md border border-slate-300 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-[#0078D4] text-white font-medium flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Save Contact
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
