import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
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
  List,
  ListOrdered,
  BookOpen,
  Tag,
  Download,
  FileText,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface NotePage {
  id: string;
  notebook: string;
  section: string;
  title: string;
  content_html: string;
  checklist: Array<{ id: string; text: string; done: boolean }>;
  favorite: boolean;
  updated_at: string;
}

const NOTE_TINTS = [
  { id: 'default', label: 'Default', cls: 'bg-white dark:bg-[#141821]' },
  { id: 'violet', label: 'Lavender', cls: 'bg-purple-50/70 dark:bg-purple-950/20' },
  { id: 'amber', label: 'Warm Cream', cls: 'bg-amber-50/70 dark:bg-amber-950/20' },
  { id: 'sky', label: 'Sky Blue', cls: 'bg-sky-50/70 dark:bg-sky-950/20' },
];

export function SoulNotes() {
  const [notes, setNotes] = useState<NotePage[]>([]);
  const [activeId, setActiveId] = useState('');
  const [selectedNotebook, setSelectedNotebook] = useState<string>('ALL');
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [newCheckItem, setNewCheckItem] = useState('');
  const [pageTint, setPageTint] = useState('default');
  const [pageTags, setPageTags] = useState<Record<string, string[]>>({});
  const saveTimer = useRef<number | null>(null);
  const activeIdRef = useRef('');

  const editor = useEditor({
    extensions: [StarterKit.configure({ underline: false }), Underline],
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
    }, 350);
  };

  const handleCreateNote = async () => {
    const res = await apiFetch<{ note: NotePage }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify({
        notebook: selectedNotebook !== 'ALL' ? selectedNotebook : activeNote?.notebook || 'Personal',
        section: selectedSection !== 'ALL' ? selectedSection : activeNote?.section || 'General',
        title: 'Untitled Page',
        content_html: '<p>Capture your thoughts here...</p>',
        checklist: [],
      }),
    });
    setNotes((prev) => [res.note, ...prev]);
    selectPage(res.note);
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

  const notebooks = useMemo(() => Array.from(new Set(notes.map((n) => n.notebook || 'Personal'))), [notes]);
  const sections = useMemo(() => {
    const scope = selectedNotebook === 'ALL' ? notes : notes.filter((n) => n.notebook === selectedNotebook);
    return Array.from(new Set(scope.map((n) => n.section || 'General')));
  }, [notes, selectedNotebook]);

  const filtered = notes.filter((n) => {
    if (selectedNotebook !== 'ALL' && n.notebook !== selectedNotebook) return false;
    if (selectedSection !== 'ALL' && n.section !== selectedSection) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      n.title.toLowerCase().includes(q) ||
      n.notebook.toLowerCase().includes(q) ||
      n.content_html.toLowerCase().includes(q)
    );
  });

  const toggleTag = (tag: string) => {
    if (!activeNote) return;
    setPageTags((prev) => {
      const curr = prev[activeNote.id] || [];
      return {
        ...prev,
        [activeNote.id]: curr.includes(tag) ? curr.filter((t) => t !== tag) : [...curr, tag],
      };
    });
  };

  const tintCls = NOTE_TINTS.find((t) => t.id === pageTint)?.cls || NOTE_TINTS[0].cls;

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Column 1: OneNote Notebooks & Sections */}
      <aside className="w-full lg:w-52 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 space-y-4 shrink-0">
        <div className="flex items-center gap-2 px-1">
          <span className="w-5 h-5 rounded bg-[#7719AA] text-white flex items-center justify-center">
            <NotebookPen className="w-3 h-3" />
          </span>
          <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Notebooks
          </span>
        </div>

        <div className="space-y-0.5 text-xs">
          <button
            type="button"
            onClick={() => { setSelectedNotebook('ALL'); setSelectedSection('ALL'); }}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md font-medium ${selectedNotebook === 'ALL' ? 'bg-purple-50 text-[#7719AA] dark:bg-purple-950/40 dark:text-purple-300 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            <BookOpen className="w-3.5 h-3.5" /> All Notebooks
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

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-0.5 text-xs">
          <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">Sections</div>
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
      </aside>

      {/* Column 2: Section Pages */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col shrink-0">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-500">Pages</span>
            <button type="button" onClick={handleCreateNote} className="px-2.5 py-1 rounded-md bg-[#7719AA] hover:bg-[#5E1387] text-white text-xs font-medium flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Page
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes..." className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((n) => (
            <div key={n.id} className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${activeId === n.id ? 'bg-purple-50/90 dark:bg-purple-950/35 ring-1 ring-inset ring-purple-500/25' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
              <button type="button" onClick={() => selectPage(n)} className="flex-1 text-left min-w-0">
                <div className="text-xs font-semibold truncate">{n.title}</div>
                <div className="text-[11px] text-slate-500 truncate">{n.notebook} · {n.section}</div>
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
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <input
                  type="text"
                  aria-label="Notebook name"
                  value={activeNote.notebook}
                  onChange={(e) => persistNote(activeNote.id, { notebook: e.target.value })}
                  className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0D1017]"
                />
                <span>/</span>
                <input
                  type="text"
                  aria-label="Section name"
                  value={activeNote.section}
                  onChange={(e) => persistNote(activeNote.id, { section: e.target.value })}
                  className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0D1017]"
                />
              </div>
              <div className="flex items-center gap-1.5">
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
                  title="Export Markdown"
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

            <input
              type="text"
              aria-label="Note title"
              value={activeNote.title}
              onChange={(e) => persistNote(activeNote.id, { title: e.target.value })}
              className="w-full font-display text-2xl font-bold bg-transparent outline-none"
            />

            {/* Formatting & Tag Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-y border-slate-200/70 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Bold" onClick={() => editor?.chain().focus().toggleBold().run()} className={`p-1.5 rounded ${editor?.isActive('bold') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Bold className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Italic" onClick={() => editor?.chain().focus().toggleItalic().run()} className={`p-1.5 rounded ${editor?.isActive('italic') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Italic className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Underline" onClick={() => editor?.chain().focus().toggleUnderline().run()} className={`p-1.5 rounded ${editor?.isActive('underline') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><UnderlineIcon className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Bullets" onClick={() => editor?.chain().focus().toggleBulletList().run()} className={`p-1.5 rounded ${editor?.isActive('bulletList') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><List className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Numbered list" onClick={() => editor?.chain().focus().toggleOrderedList().run()} className={`p-1.5 rounded ${editor?.isActive('orderedList') ? 'bg-purple-100 text-[#7719AA] dark:bg-purple-950 dark:text-purple-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><ListOrdered className="w-3.5 h-3.5" /></button>
              </div>
              <div className="flex items-center gap-1">
                <Tag className="w-3 h-3 text-slate-400" />
                {['Important', 'Idea', 'Action'].map((tg) => {
                  const active = (pageTags[activeNote.id] || []).includes(tg);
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
              </div>
            </div>

            <div className="min-h-[220px] prose-sm">
              <EditorContent editor={editor} />
            </div>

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
    </div>
  );
}
