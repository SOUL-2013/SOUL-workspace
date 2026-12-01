import React, { useEffect, useRef, useState } from 'react';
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
}

export function SoulContacts() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [letterFilter, setLetterFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  // Create form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [groupName, setGroupName] = useState('General');
  const [notes, setNotes] = useState('');

  // Edit state
  const [editDraft, setEditDraft] = useState<Contact | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const res = await apiFetch<{ contact: Contact }>('/api/contacts', {
      method: 'POST',
      body: JSON.stringify({
        full_name: fullName,
        email,
        phone,
        company,
        role_title: roleTitle,
        group_name: groupName,
        notes,
      }),
    });
    setFullName('');
    setEmail('');
    setPhone('');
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

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/contacts/${id}`, { method: 'DELETE' });
    const next = contacts.filter((c) => c.id !== id);
    setContacts(next);
    if (selectedId === id) setSelectedId(next[0]?.id || '');
    setEditing(false);
  };

  const exportCsv = () => {
    const headers = ['full_name', 'email', 'phone', 'company', 'role_title', 'group_name', 'notes'];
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
            phone: row.phone || '',
            company: row.company || '',
            role_title: row.role_title || row.title || '',
            group_name: row.group_name || 'Imported',
            notes: row.notes || '',
          }),
        });
      }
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
      c.phone ? `TEL;TYPE=WORK:${c.phone}` : '',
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
    if (groupFilter !== 'all' && c.group_name !== groupFilter) return false;
    if (letterFilter !== 'all' && !c.full_name.trim().toUpperCase().startsWith(letterFilter)) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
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
        </div>

        <div className="flex items-center gap-2 text-xs">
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
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedId(c.id);
                  setEditing(false);
                  setEditDraft(null);
                }}
                className={`w-full text-left px-4 py-3 flex items-center gap-3 transition ${
                  selectedId === c.id
                    ? 'bg-[#EFF6FC] dark:bg-[#0078D4]/15 ring-1 ring-inset ring-blue-500/25'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-[#0078D4]/15 text-[#0078D4] dark:text-blue-300 font-display font-bold text-xs flex items-center justify-center shrink-0">
                  {initials(c.full_name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{c.full_name}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {c.role_title ? `${c.role_title} · ` : ''}
                    {c.company || c.email || c.group_name}
                  </div>
                </div>
              </button>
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Full Name</label>
                    <input type="text" required value={editDraft.full_name} onChange={(e) => setEditDraft({ ...editDraft, full_name: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Email</label>
                    <input type="email" value={editDraft.email} onChange={(e) => setEditDraft({ ...editDraft, email: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-500 mb-1">Phone</label>
                    <input type="text" value={editDraft.phone} onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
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
                    <div className="w-14 h-14 rounded-full bg-[#0078D4] text-white font-display font-bold text-lg flex items-center justify-center">
                      {initials(selectedContact.full_name)}
                    </div>
                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{selectedContact.full_name}</h2>
                      <p className="text-xs text-slate-500">
                        {selectedContact.role_title || 'Workspace Contact'}
                        {selectedContact.company ? ` at ${selectedContact.company}` : ''}
                      </p>
                      <span className="inline-block mt-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {selectedContact.group_name}
                      </span>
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
                      <div className="text-slate-400 flex items-center gap-1"><Mail className="w-3 h-3" /> Email</div>
                      <div className="font-medium truncate mt-0.5">{selectedContact.email || 'Not provided'}</div>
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
                      <div className="text-slate-400 flex items-center gap-1"><Phone className="w-3 h-3" /> Phone</div>
                      <div className="font-medium truncate mt-0.5">{selectedContact.phone || 'Not provided'}</div>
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
            className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-bold">New Contact</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="text" required placeholder="Full name *" value={fullName} onChange={(e) => setFullName(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Job Title" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              <input type="text" placeholder="Group (e.g. Partners)" value={groupName} onChange={(e) => setGroupName(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
            </div>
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
