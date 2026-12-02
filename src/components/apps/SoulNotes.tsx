import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Highlight from '@tiptap/extension-highlight';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import { jsPDF } from 'jspdf';
import {
  Plus,
  Star,
  Trash2,
  Search,
  CheckSquare,
  NotebookPen,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Highlighter,
  List,
  ListOrdered,
  Table as TableIcon,
  Image as ImageIcon,
  Link as LinkIcon,
  Paperclip,
  BookOpen,
  Tag,
  Download,
  FileText,
  CornerDownRight,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { SharedFilePickerModal, type SharedFileItem } from '../common/SharedFilePickerModal';
import type { AppId } from '../../types/workspace';

interface NoteAttachment {
  id?: string;
  app: AppId;
  title: string;
}

interface NotePage {
  id: string;
  notebook: string;
  section: string;
  title: string;
  content_html: string;
  checklist: Array<{ id: string; text: string; done: boolean }>;
  tags: string[];
  parent_id: string;
  attachments: NoteAttachment[];
  favorite: boolean;
  updated_at: string;
}

const NOTE_TINTS = [
  { id: 'default', label: 'Default', cls: 'bg-white dark:bg-[#141821]' },
  { id: 'violet', label: 'Lavender', cls: 'bg-purple-50/70 dark:bg-purple-950/20' },
  { id: 'amber', label: 'Warm Cream', cls: 'bg-amber-50/70 dark:bg-amber-950/20' },
  { id: 'sky', label: 'Sky Blue', cls: 'bg-sky-50/70 dark:bg-sky-950/20' },
];

const NOTE_TEMPLATES: Record<string, { title: string; html: string; tags: string[] }> = {
  cornell: {
    title: 'Cornell Study & Research Notes',
    tags: ['Idea'],
    html: '<h2>Topic & Objectives</h2><p>Outline key concepts and core questions.</p><table><tr><th>Cues / Questions</th><th>Detailed Notes</th></tr><tr><td>Key Concept 1</td><td>Summary explanation and evidence.</td></tr><tr><td>Open Question</td><td>Follow-up actions and references.</td></tr></table><h3>Summary</h3><p>Concise synthesis of takeaways.</p>',
  },
  retro: {
    title: 'Sprint Retrospective',
    tags: ['Action'],
    html: '<h2>Sprint Review</h2><ul><li><strong>Went Well:</strong> Fast delivery and zero regressions.</li><li><strong>To Improve:</strong> Tighter test coverage on edge flows.</li><li><strong>Action Items:</strong> Assign owners in SOUL Tasks.</li></ul>',
  },
  spec: {
    title: 'Technical Architecture Brief',
    tags: ['Important'],
    html: '<h2>1. Context & Problem Statement</h2><p>Describe system goals and constraints.</p><h2>2. Proposed Design</h2><ul><li>Data model & persistence schema</li><li>API endpoints & security boundaries</li><li>Rollout & observability plan</li></ul>',
  },
  meeting: {
    title: 'Meeting Brief',
    tags: ['Action'],
    html: '<h2>Attendees & Agenda</h2><p>List participants and key discussion topics.</p><h2>Decisions Made</h2><ul><li>Approved timeline for Q2 launch.</li></ul>',
  },
};

export function SoulNotes() {
  const [notes, setNotes] = useState<NotePage[]>([]);
  const [activeId, setActiveId] = useState('');
  const [selectedNotebook, setSelectedNotebook] = useState<string>('ALL');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [newNotebookName, setNewNotebookName] = useState('');
  const [showNewNb, setShowNewNb] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [showNewSec, setShowNewSec] = useState(false);

  const [newCheckItem, setNewCheckItem] = useState('');
  const [customTag, setCustomTag] = useState('');
  const [pageTint, setPageTint] = useState('default');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const saveTimer = useRef<number | null>(null);
  const activeIdRef = useRef('');
  const imageInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: false, underline: false }),
      Underline,
      Highlight,
      Link.configure({ openOnClick: false }),
      Image,
      Table.configure({ resizable: true }),
      TableRow,
      TableCell,
      TableHeader,
    ],
    content: '<p></p>',
    onUpdate: ({ editor: ed }) => {
      const id = activeIdRef.current;
      if (!id) return;
      persistNote(id, { content_html: ed.getHTML() });
    },
  });

  useEffect(() => {
    apiFetch<{ notes: NotePage[] }>('/api/notes').then((res) => {
      setNotes(res.notes);
      if (res.notes[0]) {
        selectPage(res.notes[0]);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectPage = (note: NotePage) => {
    activeIdRef.current = note.id;
    setActiveId(note.id);
    editor?.commands.setContent(note.content_html || '<p></p>');
  };

  const activeNote = notes.find((n) => n.id === activeId);

  const persistNote = (id: string, patch: Partial<NotePage>) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      await apiFetch(`/api/notes/${id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    }, 300);
  };

  const handleCreateNote = async (opts?: { notebook?: string; section?: string; parent_id?: string; title?: string; content_html?: string; tags?: string[] }) => {
    const res = await apiFetch<{ note: NotePage }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify({
        notebook: opts?.notebook || (selectedNotebook !== 'ALL' ? selectedNotebook : activeNote?.notebook || 'Personal'),
        section: opts?.section || (selectedSection !== 'ALL' ? selectedSection : activeNote?.section || 'General'),
        parent_id: opts?.parent_id || '',
        title: opts?.title || (opts?.parent_id ? 'Sub-page' : 'Untitled Page'),
        content_html: opts?.content_html || '<p>Capture your thoughts here...</p>',
        checklist: [],
        tags: opts?.tags || [],
      }),
    });
    setNotes((prev) => [res.note, ...prev]);
    selectPage(res.note);
  };

  const handleCreateNotebook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNotebookName.trim()) return;
    const nb = newNotebookName.trim();
    setNewNotebookName('');
    setShowNewNb(false);
    setSelectedNotebook(nb);
    setSelectedSection('General');
    await handleCreateNote({ notebook: nb, section: 'General', title: `${nb} Overview` });
  };

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectionName.trim()) return;
    const sec = newSectionName.trim();
    const nb = selectedNotebook !== 'ALL' ? selectedNotebook : activeNote?.notebook || 'Personal';
    setNewSectionName('');
    setShowNewSec(false);
    setSelectedNotebook(nb);
    setSelectedSection(sec);
    await handleCreateNote({ notebook: nb, section: sec, title: `${sec} Notes` });
  };

  const handleDeleteNote = async (id: string) => {
    await apiFetch(`/api/notes/${id}`, { method: 'DELETE' });
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    if (activeId === id) {
      if (next[0]) selectPage(next[0]);
      else {
        activeIdRef.current = '';
        setActiveId('');
        editor?.commands.setContent('');
      }
    }
  };

  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editor.chain().focus().setImage({ src: reader.result }).run();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleApplyTemplate = (key: keyof typeof NOTE_TEMPLATES) => {
    if (!activeNote || !editor) return;
    const tpl = NOTE_TEMPLATES[key];
    editor.commands.setContent(tpl.html);
    persistNote(activeNote.id, {
      title: tpl.title,
      content_html: tpl.html,
      tags: Array.from(new Set([...(activeNote.tags || []), ...tpl.tags])),
    });
  };

  const handleExportPdf = () => {
    if (!activeNote) return;
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    doc.setFontSize(18);
    doc.text(activeNote.title || 'SOUL Note', 44, 52);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`${activeNote.notebook} / ${activeNote.section}`, 44, 70);
    doc.setTextColor(20);
    doc.setFontSize(11);
    const plain = (activeNote.content_html || '')
      .replace(/<\/(p|h1|h2|h3|li|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    const lines = doc.splitTextToSize(plain || '(Empty page)', 520);
    doc.text(lines, 44, 96);
    doc.save(`${(activeNote.title || 'note').replace(/[^a-z0-9-_]+/gi, '_')}.pdf`);
  };

  const handleExportHtml = () => {
    if (!activeNote) return;
    const docHtml = `<!doctype html><html><head><meta charset="utf-8"><title>${activeNote.title}</title></head><body><h1>${activeNote.title}</h1>${activeNote.content_html}</body></html>`;
    const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeNote.title || 'note'}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const notebooks = useMemo(() => Array.from(new Set(notes.map((n) => n.notebook || 'Personal'))), [notes]);
  const sections = useMemo(() => {
    const scope = selectedNotebook === 'ALL' ? notes : notes.filter((n) => n.notebook === selectedNotebook);
    return Array.from(new Set(scope.map((n) => n.section || 'General')));
  }, [notes, selectedNotebook]);
  const allTags = useMemo(
    () => Array.from(new Set(notes.flatMap((n) => n.tags || []))),
    [notes]
  );

  const filtered = notes.filter((n) => {
    if (selectedNotebook !== 'ALL' && n.notebook !== selectedNotebook) return false;
    if (selectedSection !== 'ALL' && n.section !== selectedSection) return false;
    if (tagFilter !== 'ALL' && !(n.tags || []).includes(tagFilter)) return false;
    if (favoritesOnly && !n.favorite) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      n.title.toLowerCase().includes(q) ||
      n.notebook.toLowerCase().includes(q) ||
      n.content_html.toLowerCase().includes(q)
    );
  });

  // Order top-level pages with nested child sub-pages beneath their parent
  const orderedPages = useMemo(() => {
    const idSet = new Set(filtered.map((n) => n.id));
    const top = filtered.filter((n) => !n.parent_id || !idSet.has(n.parent_id));
    const result: Array<{ note: NotePage; isChild: boolean }> = [];
    for (const p of top) {
      result.push({ note: p, isChild: false });
      const children = filtered.filter((c) => c.parent_id === p.id);
      for (const ch of children) {
        result.push({ note: ch, isChild: true });
      }
    }
    return result;
  }, [filtered]);

  const toggleTag = (tag: string) => {
    if (!activeNote) return;
    const curr = activeNote.tags || [];
    const next = curr.includes(tag) ? curr.filter((t) => t !== tag) : [...curr, tag];
    persistNote(activeNote.id, { tags: next });
  };

  const handleAddCustomTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNote || !customTag.trim()) return;
    const curr = activeNote.tags || [];
    if (!curr.includes(customTag.trim())) {
      persistNote(activeNote.id, { tags: [...curr, customTag.trim()] });
    }
    setCustomTag('');
  };

  const handleAttachWorkspaceFile = (item: SharedFileItem) => {
    if (!activeNote) return;
    const curr = activeNote.attachments || [];
    persistNote(activeNote.id, {
      attachments: [...curr, { id: item.id, app: item.app, title: item.title }],
    });
  };

  const tintCls = NOTE_TINTS.find((t) => t.id === pageTint)?.cls || NOTE_TINTS[0].cls;

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Column 1: Notebooks & Sections */}
      <aside className="w-full lg:w-56 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 space-y-4 shrink-0 overflow-y-auto">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded bg-[#7719AA] text-white flex items-center justify-center">
              <NotebookPen className="w-3 h-3" />
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Notebooks
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowNewNb((v) => !v)}
            className="text-[11px] text-[#7719AA] dark:text-purple-300 hover:underline"
          >
            + Notebook
          </button>
        </div>

        {showNewNb && (
          <form onSubmit={handleCreateNotebook} className="flex gap-1">
            <input
              type="text"
              placeholder="Notebook name..."
              value={newNotebookName}
              onChange={(e) => setNewNotebookName(e.target.value)}
              className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
            />
            <button type="submit" className="px-2 py-1 rounded bg-[#7719AA] text-white text-xs">Add</button>
          </form>
        )}

        <div className="space-y-0.5 text-xs">
          <button
            type="button"
            onClick={() => { setSelectedNotebook('ALL'); setSelectedSection('ALL'); setFavoritesOnly(false); }}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md font-medium ${selectedNotebook === 'ALL' && !favoritesOnly ? 'bg-purple-50 text-[#7719AA] dark:bg-purple-950/40 dark:text-purple-300 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            <BookOpen className="w-3.5 h-3.5" /> All Notebooks
          </button>
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md font-medium ${favoritesOnly ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            <Star className="w-3.5 h-3.5" /> Favorites
          </button>
          {notebooks.map((nb) => (
            <button
              key={nb}
              type="button"
              onClick={() => { setSelectedNotebook(nb); setSelectedSection('ALL'); }}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md font-medium truncate ${selectedNotebook === nb ? 'bg-purple-50 text-[#7719AA] dark:bg-purple-950/40 dark:text-purple-300 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              <span className="w-2 h-2 rounded-full bg-[#7719AA] shrink-0" />
              <span className="truncate">{nb}</span>
            </button>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
          <div className="flex items-center justify-between px-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Sections</span>
            <button type="button" onClick={() => setShowNewSec((v) => !v)} className="text-[11px] text-[#7719AA] dark:text-purple-300 hover:underline">
              + Section
            </button>
          </div>
          {showNewSec && (
            <form onSubmit={handleCreateSection} className="flex gap-1 px-1">
              <input
                type="text"
                placeholder="Section name..."
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
              />
              <button type="submit" className="px-2 py-1 rounded bg-[#7719AA] text-white text-xs">Add</button>
            </form>
          )}
          <button
            type="button"
            onClick={() => setSelectedSection('ALL')}
            className={`w-full text-left px-2.5 py-1 rounded-md ${selectedSection === 'ALL' ? 'bg-slate-100 dark:bg-slate-800 font-semibold' : 'text-slate-500'}`}
          >
            All Sections
          </button>
          {sections.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSelectedSection(sec)}
              className={`w-full text-left px-2.5 py-1 rounded-md truncate ${selectedSection === sec ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-[#7719AA] dark:text-purple-300' : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}
            >
              {sec}
            </button>
          ))}
        </div>

        {allTags.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Filter by Tag</div>
            <div className="flex flex-wrap gap-1 px-1">
              <button
                type="button"
                onClick={() => setTagFilter('ALL')}
                className={`px-2 py-0.5 rounded border text-[11px] ${tagFilter === 'ALL' ? 'bg-[#7719AA] text-white border-[#7719AA]' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
              >
                All
              </button>
              {allTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTagFilter((p) => (p === t ? 'ALL' : t))}
                  className={`px-2 py-0.5 rounded border text-[11px] ${tagFilter === t ? 'bg-[#7719AA] text-white border-[#7719AA]' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Column 2: Section Pages & Sub-pages */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col shrink-0">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-500">Pages</span>
            <div className="flex items-center gap-1">
              {activeNote && (
                <button
                  type="button"
                  title="Create nested sub-page under current note"
                  onClick={() => handleCreateNote({ parent_id: activeNote.parent_id || activeNote.id, notebook: activeNote.notebook, section: activeNote.section, title: `${activeNote.title} — Sub-page` })}
                  className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-0.5"
                >
                  <CornerDownRight className="w-3 h-3" /> Sub
                </button>
              )}
              <button type="button" onClick={() => handleCreateNote()} className="px-2.5 py-1 rounded-md bg-[#7719AA] hover:bg-[#5E1387] text-white text-xs font-medium flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Page
              </button>
            </div>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes..." className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {orderedPages.map(({ note: n, isChild }) => (
            <div
              key={n.id}
              className={`${isChild ? 'pl-7 pr-3.5' : 'px-3.5'} py-2.5 flex items-center justify-between gap-2 ${
                activeId === n.id ? 'bg-purple-50/90 dark:bg-purple-950/35 ring-1 ring-inset ring-purple-500/25' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <button type="button" onClick={() => selectPage(n)} className="flex-1 text-left min-w-0">
                <div className="text-xs font-semibold truncate flex items-center gap-1">
                  {isChild && <CornerDownRight className="w-3 h-3 text-slate-400 shrink-0" />}
                  <span className="truncate">{n.title}</span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {n.notebook} · {n.section}
                  {(n.tags || []).length > 0 ? ` · ${n.tags.join(', ')}` : ''}
                </div>
              </button>
              <button type="button" aria-label={`Delete ${n.title}`} onClick={() => handleDeleteNote(n.id)} className="text-slate-400 hover:text-red-500">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </aside>

      {/* Column 3: Rich Tiptap Canvas */}
      <div className="flex-1 p-6 lg:p-8 overflow-y-auto min-w-0">
        {!activeNote ? (
          <div className="h-full flex items-center justify-center text-sm text-slate-500">
            Select or create a note page.
          </div>
        ) : (
          <div className={`max-w-3xl mx-auto rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xs transition-colors ${tintCls}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <input
                  type="text"
                  aria-label="Notebook name"
                  value={activeNote.notebook}
                  onChange={(e) => persistNote(activeNote.id, { notebook: e.target.value })}
                  className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0D1017]"
                />
                <span>/</span>
                <input
                  type="text"
                  aria-label="Section name"
                  value={activeNote.section}
                  onChange={(e) => persistNote(activeNote.id, { section: e.target.value })}
                  className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0D1017]"
                />
                <select
                  aria-label="Parent page"
                  value={activeNote.parent_id || ''}
                  onChange={(e) => persistNote(activeNote.id, { parent_id: e.target.value })}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0D1017] text-[11px]"
                >
                  <option value="">Top-level page</option>
                  {notes
                    .filter((p) => p.id !== activeNote.id && !p.parent_id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>Sub-page of: {p.title}</option>
                    ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {NOTE_TINTS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={`${t.label} paper`}
                    onClick={() => setPageTint(t.id)}
                    className={`w-4 h-4 rounded-full border ${pageTint === t.id ? 'ring-2 ring-[#7719AA]' : 'border-slate-300'} ${t.cls}`}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const plain = activeNote.content_html.replace(/<[^>]+>/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
                    const checklistMd = activeNote.checklist.map((c) => `- [${c.done ? 'x' : ' '}] ${c.text}`).join('\n');
                    const md = `# ${activeNote.title}\n\n${plain}${checklistMd ? `\n\n## Checklist\n${checklistMd}` : ''}`;
                    const blob = new Blob([md], { type: 'text/markdown' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = `${activeNote.title || 'note'}.md`;
                    a.click();
                    URL.revokeObjectURL(a.href);
                  }}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-[#7719AA] text-[11px] font-medium flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> .md
                </button>
                <button type="button" onClick={handleExportHtml} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-[#7719AA] text-[11px] font-medium">
                  HTML
                </button>
                <button type="button" onClick={handleExportPdf} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-[#7719AA] text-[11px] font-medium">
                  PDF
                </button>
                <button
                  type="button"
                  title="Send copy to SOUL Writer"
                  onClick={async () => {
                    await apiFetch('/api/docs', {
                      method: 'POST',
                      body: JSON.stringify({
                        title: activeNote.title || 'Note Export',
                        content_html: activeNote.content_html || '<p></p>',
                      }),
                    });
                    setStatusNotice('Copied to SOUL Writer');
                    setTimeout(() => setStatusNotice(''), 2000);
                  }}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-[#185ABD] text-[11px] font-medium flex items-center gap-1"
                >
                  <FileText className="w-3 h-3 text-[#185ABD]" /> To Doc
                </button>
                <button
                  type="button"
                  aria-label="Favorite note"
                  onClick={() => persistNote(activeNote.id, { favorite: !activeNote.favorite })}
                  className={`p-1.5 rounded border border-slate-200 dark:border-slate-700 ${activeNote.favorite ? 'text-amber-500' : 'text-slate-400'}`}
                >
                  <Star className="w-4 h-4" />
                </button>
              </div>
            </div>

            {statusNotice && (
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{statusNotice}</div>
            )}

            <input
              type="text"
              aria-label="Note title"
              value={activeNote.title}
              onChange={(e) => persistNote(activeNote.id, { title: e.target.value })}
              className="w-full font-display text-2xl font-bold bg-transparent outline-none"
            />

            {/* Formatting, Insert, Templates & Tag Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-y border-slate-200/70 dark:border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" aria-label="Bold" onClick={() => editor?.chain().focus().toggleBold().run()} className={`p-1.5 rounded ${editor?.isActive('bold') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Bold className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Italic" onClick={() => editor?.chain().focus().toggleItalic().run()} className={`p-1.5 rounded ${editor?.isActive('italic') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Italic className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Underline" onClick={() => editor?.chain().focus().toggleUnderline().run()} className={`p-1.5 rounded ${editor?.isActive('underline') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><UnderlineIcon className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Highlight" onClick={() => editor?.chain().focus().toggleHighlight().run()} className={`p-1.5 rounded ${editor?.isActive('highlight') ? 'bg-amber-100 text-amber-800' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Highlighter className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Bullets" onClick={() => editor?.chain().focus().toggleBulletList().run()} className={`p-1.5 rounded ${editor?.isActive('bulletList') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><List className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Numbered list" onClick={() => editor?.chain().focus().toggleOrderedList().run()} className={`p-1.5 rounded ${editor?.isActive('orderedList') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><ListOrdered className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Insert Table" onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><TableIcon className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Insert Image" onClick={() => imageInputRef.current?.click()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><ImageIcon className="w-3.5 h-3.5" /></button>
                <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleInsertImage} />
                <button type="button" aria-label="Insert Link" onClick={() => setShowLinkInput((v) => !v)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><LinkIcon className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Attach Workspace File" onClick={() => setPickerOpen(true)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><Paperclip className="w-3.5 h-3.5" /></button>
                <select
                  aria-label="Apply note template"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handleApplyTemplate(e.target.value as keyof typeof NOTE_TEMPLATES);
                    e.target.value = '';
                  }}
                  className="ml-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0D1017] text-[11px]"
                >
                  <option value="">Templates...</option>
                  <option value="cornell">Cornell Notes</option>
                  <option value="retro">Sprint Retro</option>
                  <option value="spec">Technical Spec</option>
                  <option value="meeting">Meeting Brief</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Tag className="w-3 h-3 text-slate-400" />
                {['Important', 'Idea', 'Action', 'Review'].map((tg) => {
                  const active = (activeNote.tags || []).includes(tg);
                  return (
                    <button
                      key={tg}
                      type="button"
                      onClick={() => toggleTag(tg)}
                      className={`px-2 py-0.5 rounded border text-[11px] ${active ? 'bg-[#7719AA] text-white border-[#7719AA]' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}
                    >
                      {tg}
                    </button>
                  );
                })}
                {(activeNote.tags || [])
                  .filter((tg) => !['Important', 'Idea', 'Action', 'Review'].includes(tg))
                  .map((tg) => (
                    <button
                      key={tg}
                      type="button"
                      onClick={() => toggleTag(tg)}
                      className="px-2 py-0.5 rounded border bg-[#7719AA] text-white border-[#7719AA] text-[11px]"
                    >
                      {tg} ×
                    </button>
                  ))}
                <form onSubmit={handleAddCustomTag} className="inline-flex">
                  <input
                    type="text"
                    value={customTag}
                    onChange={(e) => setCustomTag(e.target.value)}
                    placeholder="+ Tag"
                    className="w-16 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-[11px]"
                  />
                </form>
              </div>
            </div>

            {showLinkInput && (
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="flex-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (linkUrl.trim()) editor?.chain().focus().setLink({ href: linkUrl.trim() }).run();
                    setLinkUrl('');
                    setShowLinkInput(false);
                  }}
                  className="px-3 py-1 rounded bg-[#7719AA] text-white"
                >
                  Apply Link
                </button>
              </div>
            )}

            <div className="min-h-[220px] prose-sm">
              <EditorContent editor={editor} />
            </div>

            {(activeNote.attachments || []).length > 0 && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="font-semibold text-slate-500">Linked Workspace Files</div>
                <div className="flex flex-wrap gap-2">
                  {activeNote.attachments.map((att, idx) => (
                    <div key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                      <Paperclip className="w-3 h-3 text-[#7719AA]" />
                      <span>{att.title} ({att.app})</span>
                      <button
                        type="button"
                        aria-label={`Remove ${att.title}`}
                        onClick={() =>
                          persistNote(activeNote.id, {
                            attachments: activeNote.attachments.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-slate-400 hover:text-red-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-2">
                  <CheckSquare className="w-3.5 h-3.5 text-[#7719AA]" />
                  <span>Action Checklist</span>
                </span>
                {activeNote.checklist.length > 0 && (
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {activeNote.checklist.filter((c) => c.done).length}/{activeNote.checklist.length} done
                  </span>
                )}
              </div>
              {activeNote.checklist.map((item) => (
                <label key={item.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={(e) =>
                      persistNote(activeNote.id, {
                        checklist: activeNote.checklist.map((c) =>
                          c.id === item.id ? { ...c, done: e.target.checked } : c
                        ),
                      })
                    }
                  />
                  <span className={item.done ? 'line-through text-slate-400' : ''}>{item.text}</span>
                </label>
              ))}
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newCheckItem}
                  onChange={(e) => setNewCheckItem(e.target.value)}
                  placeholder="Add checklist item..."
                  className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-[#0D1017] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCheckItem.trim()) return;
                    persistNote(activeNote.id, {
                      checklist: [...activeNote.checklist, { id: crypto.randomUUID(), text: newCheckItem.trim(), done: false }],
                    });
                    setNewCheckItem('');
                  }}
                  className="px-3 py-1.5 rounded bg-[#7719AA] text-white text-xs font-medium"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <SharedFilePickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={handleAttachWorkspaceFile}
        title="Attach Workspace File to Note"
      />
    </div>
  );
}
