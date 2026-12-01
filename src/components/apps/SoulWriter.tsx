import React, { useEffect, useState, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import { jsPDF } from 'jspdf';
import {
  Plus,
  Trash2,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Table as TableIcon,
  Link as LinkIcon,
  Image as ImageIcon,
  Undo2,
  Redo2,
  Printer,
  Download,
  Upload,
  Search,
  Star,
  FileText,
  Quote,
  Code,
  Minus,
  Sun,
  Moon,
  X,
  Home,
  Sparkles,
  ListTree,
  CalendarClock,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { SoulAppLogo } from '../common/SoulAppLogo';

interface WriterDoc {
  id: string;
  title: string;
  content_html: string;
  header_text: string;
  footer_text: string;
  page_size: string;
  word_count: number;
  starred: number;
  updated_at: string;
}

type TemplateCategory = 'Recommended' | 'Reports' | 'CVs' | 'Invoices' | 'Meeting Notes' | 'Letters';

interface WriterTemplateDef {
  key: string;
  title: string;
  subtitle: string;
  category: Exclude<TemplateCategory, 'Recommended'>;
  accent: string;
  previewVariant: 'report' | 'cv' | 'invoice' | 'meeting' | 'letter' | 'proposal';
  html: string;
}

const WRITER_TEMPLATES: WriterTemplateDef[] = [
  {
    key: 'proposal',
    title: 'Project Proposal',
    subtitle: 'Executive milestone & scope plan',
    category: 'Reports',
    accent: '#185ABD',
    previewVariant: 'proposal',
    html: '<h1>Project Proposal</h1><h2>1. Executive Summary</h2><p>Outline strategic objectives, timeline, and measurable business outcomes.</p><h2>2. Delivery Milestones</h2><table><tr><th>Phase</th><th>Deliverable</th><th>Target</th></tr><tr><td>Phase 1</td><td>Architecture & Core Engine</td><td>Week 2</td></tr><tr><td>Phase 2</td><td>Production Rollout</td><td>Week 4</td></tr></table>',
  },
  {
    key: 'meeting',
    title: 'Meeting Notes',
    subtitle: 'Agenda, attendees & action owners',
    category: 'Meeting Notes',
    accent: '#0078D4',
    previewVariant: 'meeting',
    html: '<h1>Team Sync Notes</h1><p><strong>Date:</strong> Today · <strong>Facilitator:</strong> Workspace Lead</p><h2>Agenda</h2><ul><li>Quarterly roadmap review</li><li>Engineering & launch readiness</li><li>Action items & owners</li></ul><h2>Key Decisions</h2><p>Record agreed outcomes and next owners below.</p>',
  },
  {
    key: 'cv',
    title: 'Modern Resume / CV',
    subtitle: 'Clean two-section career profile',
    category: 'CVs',
    accent: '#0F766E',
    previewVariant: 'cv',
    html: '<h1>Alex Rivera</h1><p><strong>Senior Systems Architect</strong> · San Francisco, CA · alex@soul.example</p><h2>Experience</h2><p><strong>Lead Platform Engineer</strong> — Built distributed cloud workflows serving 400k+ daily users.</p><h2>Education & Core Skills</h2><ul><li>Distributed Systems, TypeScript, PostgreSQL, React</li><li>B.S. Computer Science</li></ul>',
  },
  {
    key: 'invoice',
    title: 'Consulting Invoice',
    subtitle: 'Itemized services & billing table',
    category: 'Invoices',
    accent: '#1D4ED8',
    previewVariant: 'invoice',
    html: '<h1>Service Invoice #2026-04</h1><p><strong>Bill To:</strong> Horizon Enterprise Group · <strong>Due Date:</strong> Net 30</p><table><tr><th>Description</th><th>Hours</th><th>Amount</th></tr><tr><td>Workspace Architecture Review</td><td>16</td><td>$3,200.00</td></tr><tr><td>Cloud Deployment Setup</td><td>10</td><td>$2,000.00</td></tr><tr><td><strong>Total Due</strong></td><td><strong>26</strong></td><td><strong>$5,200.00</strong></td></tr></table>',
  },
  {
    key: 'brief',
    title: 'Quarterly Report',
    subtitle: 'Executive metrics & highlights',
    category: 'Reports',
    accent: '#4338CA',
    previewVariant: 'report',
    html: '<h1>Quarterly Operations Report</h1><p>Prepared in SOUL Writer.</p><blockquote>Highlight the single most important strategic insight from this quarter here.</blockquote><h2>Metrics Summary</h2><ul><li>Adoption velocity & workspace engagement</li><li>Infrastructure & cost efficiency</li></ul>',
  },
  {
    key: 'letter',
    title: 'Formal Business Letter',
    subtitle: 'Executive letterhead correspondence',
    category: 'Letters',
    accent: '#334155',
    previewVariant: 'letter',
    html: '<p><strong>Soumadip Orbit Universal Labs</strong><br/>Workspace Executive Office</p><p>Dear Partner,</p><p>Thank you for collaborating with our engineering team on this milestone. Below is a summary of our shared deliverables and next schedule checkpoints.</p><p>Sincerely,<br/>Workspace Leadership</p>',
  },
];

const TEMPLATES: Record<string, { title: string; html: string }> = {
  blank: { title: 'Untitled Document', html: '<p>Start writing...</p>' },
  ...Object.fromEntries(WRITER_TEMPLATES.map((t) => [t.key, { title: t.title, html: t.html }])),
};

type RibbonTab = 'home' | 'insert' | 'layout' | 'export';
type MarginPreset = 'normal' | 'narrow' | 'wide';

function MiniDocPreview({ variant, accent }: { variant: WriterTemplateDef['previewVariant']; accent: string }) {
  return (
    <div className="w-full h-36 rounded-lg bg-white border border-slate-200 p-3 flex flex-col justify-between overflow-hidden shadow-xs select-none">
      <div>
        <div className="h-2 w-16 rounded-sm mb-2" style={{ backgroundColor: accent }} />
        <div className="h-2.5 w-3/4 bg-slate-800 rounded-sm mb-1.5" />
        <div className="h-1.5 w-1/2 bg-slate-300 rounded-sm mb-3" />
        {variant === 'invoice' || variant === 'proposal' ? (
          <div className="space-y-1">
            <div className="grid grid-cols-3 gap-1">
              <div className="h-2 rounded-xs col-span-2" style={{ backgroundColor: `${accent}33` }} />
              <div className="h-2 rounded-xs" style={{ backgroundColor: `${accent}55` }} />
            </div>
            <div className="grid grid-cols-3 gap-1">
              <div className="h-1.5 bg-slate-200 rounded-xs col-span-2" />
              <div className="h-1.5 bg-slate-200 rounded-xs" />
            </div>
            <div className="grid grid-cols-3 gap-1">
              <div className="h-1.5 bg-slate-200 rounded-xs col-span-2" />
              <div className="h-1.5 bg-slate-200 rounded-xs" />
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="h-1.5 w-full bg-slate-200 rounded-xs" />
            <div className="h-1.5 w-5/6 bg-slate-200 rounded-xs" />
            <div className="h-1.5 w-4/6 bg-slate-200 rounded-xs" />
            {variant === 'cv' && (
              <div className="pt-1 flex gap-1.5">
                <div className="h-5 w-1/3 rounded-xs bg-slate-100" />
                <div className="h-5 w-2/3 rounded-xs bg-slate-100" />
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex justify-between items-center pt-1 border-t border-slate-100">
        <div className="h-1 w-10 bg-slate-200 rounded" />
        <div className="h-1 w-4 bg-slate-200 rounded" />
      </div>
    </div>
  );
}

export function SoulWriter({ initialDocId }: { initialDocId?: string }) {
  const [docs, setDocs] = useState<WriterDoc[]>([]);
  const [showPortal, setShowPortal] = useState<boolean>(!initialDocId);
  const [templateFilter, setTemplateFilter] = useState<TemplateCategory>('Recommended');
  const [activeId, setActiveId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [pageSize, setPageSize] = useState<'letter' | 'a4'>('letter');
  const [margins, setMargins] = useState<MarginPreset>('normal');
  const [zoom, setZoom] = useState<number>(100);
  const [whitePaper, setWhitePaper] = useState(true);
  const [fontFamily, setFontFamily] = useState('DM Sans');
  const [fontSize, setFontSize] = useState('15px');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [docSearch, setDocSearch] = useState('');

  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [linkPopover, setLinkPopover] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [imagePopover, setImagePopover] = useState(false);
  const [imageUrl, setImageUrl] = useState('');

  const [findTerm, setFindTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [showOutline, setShowOutline] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgFileRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: false,
        underline: false,
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Link.configure({ openOnClick: false }),
      Image,
    ],
    content: '<p></p>',
    onUpdate: ({ editor: ed }) => {
      if (!activeId) return;
      scheduleAutosave({ content_html: ed.getHTML() });
    },
  });

  const loadDocs = async (selectId?: string) => {
    const res = await apiFetch<{ documents: WriterDoc[] }>('/api/docs');
    setDocs(res.documents);
    const target =
      (selectId && res.documents.find((d) => d.id === selectId)) ||
      (initialDocId && res.documents.find((d) => d.id === initialDocId)) ||
      res.documents[0];
    if (target) {
      selectDoc(target);
    }
  };

  useEffect(() => {
    loadDocs(initialDocId);
    if (initialDocId) setShowPortal(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDocId]);

  const selectDoc = (doc: WriterDoc, openEditor = false) => {
    setActiveId(doc.id);
    setTitle(doc.title);
    setHeaderText(doc.header_text || '');
    setFooterText(doc.footer_text || '');
    setPageSize((doc.page_size as 'letter' | 'a4') || 'letter');
    editor?.commands.setContent(doc.content_html || '<p></p>');
    if (openEditor) setShowPortal(false);
  };

  const scheduleAutosave = (patch: Partial<WriterDoc>) => {
    if (!activeId) return;
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ document: WriterDoc }>(`/api/docs/${activeId}`, {
          method: 'PUT',
          body: JSON.stringify(patch),
        });
        setDocs((prev) => prev.map((d) => (d.id === activeId ? res.document : d)));
      } finally {
        setSaveState('saved');
      }
    }, 450);
  };

  const handleCreate = async (tplKey = 'blank') => {
    const tpl = TEMPLATES[tplKey] || TEMPLATES.blank;
    const res = await apiFetch<{ document: WriterDoc }>('/api/docs', {
      method: 'POST',
      body: JSON.stringify({ title: tpl.title, content_html: tpl.html }),
    });
    setDocs((prev) => [res.document, ...prev]);
    selectDoc(res.document, true);
  };

  const handleToggleStar = async () => {
    if (!activeDoc) return;
    const nextStar = activeDoc.starred ? 0 : 1;
    const res = await apiFetch<{ document: WriterDoc }>(`/api/docs/${activeDoc.id}`, {
      method: 'PUT',
      body: JSON.stringify({ starred: nextStar }),
    });
    setDocs((prev) => prev.map((d) => (d.id === activeDoc.id ? res.document : d)));
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/docs/${id}`, { method: 'DELETE' });
    const next = docs.filter((d) => d.id !== id);
    setDocs(next);
    if (activeId === id) {
      if (next[0]) selectDoc(next[0]);
      else {
        setActiveId('');
        setTitle('');
        editor?.commands.setContent('');
      }
    }
  };

  const handleReplaceAll = () => {
    if (!editor || !findTerm) return;
    const html = editor.getHTML();
    const escaped = findTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const updated = html.replace(new RegExp(escaped, 'g'), replaceTerm);
    editor.commands.setContent(updated);
    scheduleAutosave({ content_html: updated });
  };

  const handleExportTxt = () => {
    if (!editor) return;
    const blob = new Blob([editor.getText()], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title || 'document'}.txt`;
    a.click();
  };

  const handleExportHtml = () => {
    if (!editor) return;
    const full = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${editor.getHTML()}</body></html>`;
    const blob = new Blob([full], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title || 'document'}.html`;
    a.click();
  };

  const handleExportDocx = () => {
    if (!editor) return;
    const wordHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${title}</title></head><body>${editor.getHTML()}</body></html>`;
    const blob = new Blob([wordHtml], { type: 'application/msword' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title || 'document'}.doc`;
    a.click();
  };

  const handleExportPdf = () => {
    if (!editor) return;
    const pdf = new jsPDF({ unit: 'pt', format: pageSize });
    const text = editor.getText();
    const lines = pdf.splitTextToSize(text, 500);
    pdf.setFontSize(16);
    pdf.text(title || 'Untitled Document', 48, 56);
    pdf.setFontSize(11);
    pdf.text(lines, 48, 86);
    pdf.save(`${title || 'document'}.pdf`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const html = file.name.endsWith('.html')
      ? raw
      : `<p>${raw.replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br/>')}</p>`;
    const res = await apiFetch<{ document: WriterDoc }>('/api/docs', {
      method: 'POST',
      body: JSON.stringify({ title: file.name.replace(/\.[^.]+$/, ''), content_html: html }),
    });
    setDocs((prev) => [res.document, ...prev]);
    selectDoc(res.document, true);
  };

  const applyLink = (e: React.FormEvent) => {
    e.preventDefault();
    const url = linkUrl.trim();
    if (url && (url.startsWith('https://') || url.startsWith('http://'))) {
      editor?.chain().focus().setLink({ href: url }).run();
    }
    setLinkPopover(false);
    setLinkUrl('https://');
  };

  const applyImageUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const url = imageUrl.trim();
    if (url && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/') || url.startsWith('data:image/'))) {
      editor?.chain().focus().setImage({ src: url }).run();
    }
    setImagePopover(false);
    setImageUrl('');
  };

  const handleInsertLocalImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editor?.chain().focus().setImage({ src: reader.result }).run();
      }
      setImagePopover(false);
    };
    reader.readAsDataURL(file);
  };

  const activeDoc = docs.find((d) => d.id === activeId);
  const filteredDocs = docs.filter((d) =>
    !docSearch.trim() ? true : d.title.toLowerCase().includes(docSearch.toLowerCase())
  );

  const plainText = editor?.getText() || '';
  const liveWordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const liveCharCount = plainText.length;
  const readingMinutes = Math.max(1, Math.ceil(liveWordCount / 220));

  const headings = (() => {
    const html = editor?.getHTML() || '';
    const matches: Array<{ level: number; text: string }> = [];
    const regex = /<h([1-3])[^>]*>(.*?)<\/h\1>/gi;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(html)) !== null) {
      const clean = m[2].replace(/<[^>]+>/g, '').trim();
      if (clean) matches.push({ level: Number(m[1]), text: clean });
    }
    return matches;
  })();

  const paddingClass =
    margins === 'narrow' ? 'px-6 sm:px-8 py-7' : margins === 'wide' ? 'px-12 sm:px-20 py-14' : 'px-8 sm:px-14 py-10';

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Left Document Explorer */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col no-print shrink-0">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowPortal(true)}
              className="flex items-center gap-2 text-left hover:opacity-85"
              title="SOUL Writer Welcome & Templates"
            >
              <SoulAppLogo id="writer" size={20} />
              <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Documents
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleCreate('blank')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#185ABD] hover:bg-[#144CA0] text-white text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Blank</span>
            </button>
          </div>

          <input
            type="search"
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
            placeholder="Filter documents..."
            className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs focus:outline-none focus:ring-2 focus:ring-[#185ABD]"
          />

          <div className="grid grid-cols-2 gap-1 text-[11px]">
            <button
              type="button"
              onClick={() => setShowPortal((v) => !v)}
              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1 truncate"
            >
              <Home className="w-3 h-3 text-[#185ABD]" /> {showPortal ? 'Editor' : 'Templates'}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
            >
              <Upload className="w-3 h-3" /> Import
            </button>
            <input ref={fileInputRef} type="file" accept=".txt,.md,.html" className="hidden" onChange={handleImportFile} />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredDocs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">No matching documents.</div>
          ) : (
            filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className={`px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                  activeId === doc.id && !showPortal
                    ? 'bg-[#EFF6FC] dark:bg-blue-950/30 ring-1 ring-inset ring-blue-500/25'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectDoc(doc, true)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                >
                  <FileText className="w-4 h-4 text-[#185ABD] dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate flex items-center gap-1">
                      <span className="truncate">{doc.title}</span>
                      {doc.starred ? <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" /> : null}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {doc.word_count} words
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${doc.title}`}
                  onClick={() => handleDelete(doc.id)}
                  className="p-1 text-slate-400 hover:text-red-500 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Word Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {showPortal ? (
          <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-[#F8F9FA] dark:bg-[#141414]">
            <div className="max-w-5xl mx-auto space-y-8">
              {/* Video-matched Word Start Header */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <SoulAppLogo id="writer" size={34} />
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight">Welcome to SOUL Writer</h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Create blank pages, import documents, or start from structured templates.
                    </p>
                  </div>
                </div>
                {activeId && (
                  <button
                    type="button"
                    onClick={() => setShowPortal(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1F1F1F] hover:border-[#185ABD] text-xs font-medium"
                  >
                    Open Active Editor ({title})
                  </button>
                )}
              </div>

              {/* Primary Start Strip + Try SOUL AI Prompts */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
                <button
                  type="button"
                  onClick={() => handleCreate('blank')}
                  className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#185ABD] hover:shadow-md transition-all text-left flex flex-col justify-between gap-4"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#EFF6FC] dark:bg-blue-950/60 text-[#185ABD] dark:text-blue-400 flex items-center justify-center">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold group-hover:text-[#185ABD]">Create blank document</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Fresh letter or A4 page</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#185ABD] hover:shadow-md transition-all text-left flex flex-col justify-between gap-4"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Upload a file</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Import .txt, .md, or .html</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleCreate('meeting')}
                  className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#185ABD] hover:shadow-md transition-all text-left flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#185ABD] dark:text-blue-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Quick Starter</span>
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Draft Team Sync Notes</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Structured agenda & action owners</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleCreate('proposal')}
                  className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#185ABD] hover:shadow-md transition-all text-left flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#185ABD] dark:text-blue-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Quick Starter</span>
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Create Project Proposal</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Includes phase milestone table</div>
                  </div>
                </button>
              </div>

              {/* Jump Back In */}
              {docs.length > 0 && (
                <section className="space-y-3">
                  <h2 className="font-display text-sm font-semibold text-slate-700 dark:text-slate-200">Jump back in</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {docs.slice(0, 3).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => selectDoc(d, true)}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#185ABD] text-left flex items-center gap-3 transition-all"
                      >
                        <SoulAppLogo id="writer" size={32} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{d.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {d.word_count} words · {new Date(d.updated_at).toLocaleDateString()}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Create With Templates Gallery */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-semibold">Create with templates</h2>
                  <div className="flex flex-wrap items-center gap-1 text-xs">
                    {(['Recommended', 'Reports', 'CVs', 'Invoices', 'Meeting Notes', 'Letters'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setTemplateFilter(cat)}
                        className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                          templateFilter === cat
                            ? 'bg-[#185ABD] text-white'
                            : 'bg-white dark:bg-[#1F1F1F] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#185ABD]/60'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {WRITER_TEMPLATES.filter(
                    (tpl) => templateFilter === 'Recommended' || tpl.category === templateFilter
                  ).map((tpl) => (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => handleCreate(tpl.key)}
                      className="group p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#185ABD] hover:shadow-md transition-all text-left space-y-3"
                    >
                      <MiniDocPreview variant={tpl.previewVariant} accent={tpl.accent} />
                      <div>
                        <div className="text-sm font-semibold group-hover:text-[#185ABD] dark:group-hover:text-blue-400">
                          {tpl.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {tpl.category} · {tpl.subtitle}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ) : !activeId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <SoulAppLogo id="writer" size={48} />
            <h2 className="font-display text-lg font-bold mt-3">SOUL Writer</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Create a new document or choose from templates.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleCreate('blank')}
                className="px-4 py-2 rounded-lg bg-[#185ABD] hover:bg-[#144CA0] text-white text-xs font-medium"
              >
                Create Blank Document
              </button>
              <button
                type="button"
                onClick={() => setShowPortal(true)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161A24] text-xs font-medium"
              >
                Browse Templates
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Microsoft Word Title & Quick Access Bar */}
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <button
                  type="button"
                  onClick={() => setShowPortal(true)}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1"
                >
                  <Home className="w-3.5 h-3.5 text-[#185ABD]" />
                  <span className="hidden sm:inline">Templates</span>
                </button>
                <input
                  type="text"
                  aria-label="Document title"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    scheduleAutosave({ title: e.target.value });
                  }}
                  className="font-display font-semibold text-sm bg-transparent border-b border-transparent focus:border-[#185ABD] focus:outline-none px-1 py-0.5 w-full max-w-sm"
                />
                <button
                  type="button"
                  aria-label="Star document"
                  onClick={handleToggleStar}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Star className={`w-3.5 h-3.5 ${activeDoc?.starred ? 'text-amber-500 fill-amber-500' : 'text-slate-400'}`} />
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                  {saveState === 'saving' ? 'Saving...' : 'Saved'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  aria-label="Undo"
                  onClick={() => editor?.chain().focus().undo().run()}
                  className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Redo"
                  onClick={() => editor?.chain().focus().redo().run()}
                  className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setWhitePaper((v) => !v)}
                  title="Toggle crisp white document sheet"
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                >
                  {whitePaper ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-blue-400" />}
                  <span>{whitePaper ? 'White Page' : 'Dark Page'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowOutline((v) => !v)}
                  className={`px-2.5 py-1 rounded border flex items-center gap-1 whitespace-nowrap ${
                    showOutline
                      ? 'border-[#185ABD] bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <ListTree className="w-3.5 h-3.5" /> Outline
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </div>
            </div>

            {/* Microsoft Word Tabbed Ribbon */}
            <div className="border-b border-slate-200 dark:border-slate-800 bg-[#F8F9FA] dark:bg-[#171C26] no-print">
              {/* Ribbon Tabs */}
              <div className="px-4 pt-1 flex items-center gap-1 border-b border-slate-200/80 dark:border-slate-800 text-xs">
                {(
                  [
                    { id: 'home', label: 'Home' },
                    { id: 'insert', label: 'Insert' },
                    { id: 'layout', label: 'Layout' },
                    { id: 'export', label: 'Review & Export' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRibbonTab(tab.id)}
                    className={`px-3 py-1.5 font-medium rounded-t-md border-b-2 transition-colors whitespace-nowrap ${
                      ribbonTab === tab.id
                        ? 'bg-white dark:bg-[#1E2432] border-[#185ABD] text-[#185ABD] dark:text-blue-400'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Active Ribbon Panel */}
              <div className="px-4 py-2 bg-white dark:bg-[#1E2432] flex flex-wrap items-center gap-1.5 text-xs relative">
                {ribbonTab === 'home' && (
                  <div className="flex flex-wrap items-center gap-1.5 w-full">
                    {/* Group: Font */}
                    <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200 dark:border-slate-700/80">
                      <select
                        aria-label="Font family"
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value)}
                        className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620] text-xs"
                      >
                        <option value="DM Sans">DM Sans</option>
                        <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                        <option value="Georgia">Georgia Serif</option>
                        <option value="JetBrains Mono">JetBrains Mono</option>
                      </select>
                      <select
                        aria-label="Font size"
                        value={fontSize}
                        onChange={(e) => setFontSize(e.target.value)}
                        className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620] text-xs"
                      >
                        <option value="13px">13px</option>
                        <option value="15px">15px</option>
                        <option value="17px">17px</option>
                        <option value="20px">20px</option>
                      </select>
                      <button type="button" aria-label="Bold" onClick={() => editor?.chain().focus().toggleBold().run()} className={`p-1.5 rounded ${editor?.isActive('bold') ? 'bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Bold className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label="Italic" onClick={() => editor?.chain().focus().toggleItalic().run()} className={`p-1.5 rounded ${editor?.isActive('italic') ? 'bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Italic className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label="Underline" onClick={() => editor?.chain().focus().toggleUnderline().run()} className={`p-1.5 rounded ${editor?.isActive('underline') ? 'bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><UnderlineIcon className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label="Strikethrough" onClick={() => editor?.chain().focus().toggleStrike().run()} className={`p-1.5 rounded ${editor?.isActive('strike') ? 'bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Strikethrough className="w-3.5 h-3.5" /></button>
                      <label className="flex items-center gap-0.5 px-1 text-[11px] text-slate-500">
                        <span>Text</span>
                        <input
                          type="color"
                          aria-label="Text color"
                          onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()}
                          className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent"
                        />
                      </label>
                      <label className="flex items-center gap-0.5 px-1 text-[11px] text-slate-500">
                        <span>Mark</span>
                        <input
                          type="color"
                          aria-label="Highlight color"
                          defaultValue="#fef08a"
                          onChange={(e) => editor?.chain().focus().toggleHighlight({ color: e.target.value }).run()}
                          className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent"
                        />
                      </label>
                    </div>

                    {/* Group: Paragraph */}
                    <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200 dark:border-slate-700/80">
                      <button type="button" aria-label="Align Left" onClick={() => editor?.chain().focus().setTextAlign('left').run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><AlignLeft className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label="Align Center" onClick={() => editor?.chain().focus().setTextAlign('center').run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><AlignCenter className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label="Align Right" onClick={() => editor?.chain().focus().setTextAlign('right').run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><AlignRight className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label="Justify" onClick={() => editor?.chain().focus().setTextAlign('justify').run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><AlignJustify className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label="Bulleted List" onClick={() => editor?.chain().focus().toggleBulletList().run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><List className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label="Numbered List" onClick={() => editor?.chain().focus().toggleOrderedList().run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><ListOrdered className="w-3.5 h-3.5" /></button>
                    </div>

                    {/* Visual Styles Gallery Cards matching video 01:28 */}
                    <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200 dark:border-slate-700/80">
                      <button
                        type="button"
                        onClick={() => editor?.chain().focus().setParagraph().run()}
                        className={`px-2.5 py-1 rounded border text-left transition-colors ${
                          editor?.isActive('paragraph')
                            ? 'border-[#185ABD] bg-[#EFF6FC] dark:bg-blue-950/60'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-[11px] leading-tight">AaBbCc</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Normal</div>
                      </button>
                      <button
                        type="button"
                        aria-label="Heading 1"
                        onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
                        className={`px-2.5 py-1 rounded border text-left transition-colors ${
                          editor?.isActive('heading', { level: 1 })
                            ? 'border-[#185ABD] bg-[#EFF6FC] dark:bg-blue-950/60'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#185ABD] dark:text-blue-400 leading-tight">AaBbCc</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Heading 1</div>
                      </button>
                      <button
                        type="button"
                        aria-label="Heading 2"
                        onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
                        className={`px-2.5 py-1 rounded border text-left transition-colors ${
                          editor?.isActive('heading', { level: 2 })
                            ? 'border-[#185ABD] bg-[#EFF6FC] dark:bg-blue-950/60'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-semibold text-[#2B7CD3] dark:text-blue-300 leading-tight">AaBbCc</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Heading 2</div>
                      </button>
                      <button
                        type="button"
                        aria-label="Heading 3"
                        onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
                        className={`px-2 py-1 rounded border text-left transition-colors ${
                          editor?.isActive('heading', { level: 3 })
                            ? 'border-[#185ABD] bg-[#EFF6FC] dark:bg-blue-950/60'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">H3</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Sub</div>
                      </button>
                    </div>

                    {/* Quote & Code */}
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label="Blockquote"
                        onClick={() => editor?.chain().focus().toggleBlockquote().run()}
                        className={`p-1.5 rounded ${editor?.isActive('blockquote') ? 'bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                      >
                        <Quote className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Code block"
                        onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
                        className={`p-1.5 rounded ${editor?.isActive('codeBlock') ? 'bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                      >
                        <Code className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {ribbonTab === 'insert' && (
                  <>
                    <button
                      type="button"
                      onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <TableIcon className="w-3.5 h-3.5 text-[#185ABD]" /> Insert 3x3 Table
                    </button>
                    {editor?.isActive('table') && (
                      <>
                        <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Row</button>
                        <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">- Row</button>
                        <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Col</button>
                        <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">- Col</button>
                        <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="px-2 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50">Delete Table</button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLinkPopover((v) => !v);
                        setImagePopover(false);
                      }}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <LinkIcon className="w-3.5 h-3.5 text-[#185ABD]" /> Hyperlink
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImagePopover((v) => !v);
                        setLinkPopover(false);
                      }}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#185ABD]" /> Picture
                    </button>
                    <button
                      type="button"
                      onClick={() => editor?.chain().focus().setHorizontalRule().run()}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <Minus className="w-3.5 h-3.5" /> Divider
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .insertContent(`<blockquote><strong>Key Note:</strong> Summarize critical guidance or decision owner here.</blockquote>`)
                          .run()
                      }
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <Quote className="w-3.5 h-3.5 text-[#185ABD]" /> Callout
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .insertContent(`${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} `)
                          .run()
                      }
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <CalendarClock className="w-3.5 h-3.5 text-[#185ABD]" /> Date Stamp
                    </button>
                  </>
                )}

                {ribbonTab === 'layout' && (
                  <>
                    <label className="flex items-center gap-1.5">
                      <span className="text-slate-500">Page Size:</span>
                      <select
                        value={pageSize}
                        onChange={(e) => {
                          const val = e.target.value as 'letter' | 'a4';
                          setPageSize(val);
                          scheduleAutosave({ page_size: val });
                        }}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                      >
                        <option value="letter">US Letter</option>
                        <option value="a4">A4</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span className="text-slate-500">Margins:</span>
                      <select
                        value={margins}
                        onChange={(e) => setMargins(e.target.value as MarginPreset)}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                      >
                        <option value="normal">Normal</option>
                        <option value="narrow">Narrow</option>
                        <option value="wide">Wide</option>
                      </select>
                    </label>
                    <input
                      type="text"
                      placeholder="Running header text..."
                      value={headerText}
                      onChange={(e) => {
                        setHeaderText(e.target.value);
                        scheduleAutosave({ header_text: e.target.value });
                      }}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                    />
                    <input
                      type="text"
                      placeholder="Running footer text..."
                      value={footerText}
                      onChange={(e) => {
                        setFooterText(e.target.value);
                        scheduleAutosave({ footer_text: e.target.value });
                      }}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                    />
                  </>
                )}

                {ribbonTab === 'export' && (
                  <div className="w-full flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Find text..."
                        value={findTerm}
                        onChange={(e) => setFindTerm(e.target.value)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                      />
                      <input
                        type="text"
                        placeholder="Replace with..."
                        value={replaceTerm}
                        onChange={(e) => setReplaceTerm(e.target.value)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                      />
                      <button
                        type="button"
                        onClick={handleReplaceAll}
                        className="px-3 py-1 rounded bg-[#185ABD] text-white font-medium"
                      >
                        Replace All
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={handleExportDocx} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1">
                        <Download className="w-3.5 h-3.5" /> Word (.doc)
                      </button>
                      <button type="button" onClick={handleExportPdf} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                        PDF
                      </button>
                      <button type="button" onClick={handleExportHtml} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                        HTML
                      </button>
                      <button type="button" onClick={handleExportTxt} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                        TXT
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Link Popover */}
                {linkPopover && (
                  <form onSubmit={applyLink} className="absolute left-4 top-full mt-1 z-30 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-xl flex items-center gap-2">
                    <input
                      type="url"
                      required
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://example.com"
                      className="w-56 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
                    />
                    <button type="submit" className="px-2.5 py-1.5 rounded bg-[#185ABD] text-white font-medium">Apply</button>
                    <button type="button" onClick={() => { editor?.chain().focus().unsetLink().run(); setLinkPopover(false); }} className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700">Unlink</button>
                    <button type="button" onClick={() => setLinkPopover(false)} className="p-1 text-slate-400"><X className="w-3.5 h-3.5" /></button>
                  </form>
                )}

                {/* Inline Image Popover */}
                {imagePopover && (
                  <form onSubmit={applyImageUrl} className="absolute left-28 top-full mt-1 z-30 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-xl space-y-2 w-80">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Insert Picture</span>
                      <button type="button" onClick={() => setImagePopover(false)}><X className="w-3.5 h-3.5" /></button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="https://... or /src/assets/..."
                        className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
                      />
                      <button type="submit" className="px-3 py-1.5 rounded bg-[#185ABD] text-white font-medium">Insert</button>
                    </div>
                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">Or upload from computer:</span>
                      <button type="button" onClick={() => imgFileRef.current?.click()} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                        Choose Image
                      </button>
                      <input ref={imgFileRef} type="file" accept="image/*" className="hidden" onChange={handleInsertLocalImage} />
                    </div>
                  </form>
                )}
              </div>
            </div>

            {/* Word Document Paper Canvas + Optional Heading Outline */}
            <div className="flex-1 flex min-h-0">
              {showOutline && (
                <aside className="w-56 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 overflow-y-auto no-print shrink-0 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <span>Document Outline</span>
                    <button type="button" onClick={() => setShowOutline(false)} aria-label="Close outline"><X className="w-3.5 h-3.5" /></button>
                  </div>
                  {headings.length === 0 ? (
                    <p className="text-xs text-slate-500">Add H1, H2, or H3 headings to navigate sections.</p>
                  ) : (
                    <div className="space-y-1 text-xs">
                      {headings.map((h, i) => (
                        <div
                          key={i}
                          className={`truncate py-1 rounded px-1.5 text-slate-700 dark:text-slate-300 ${
                            h.level === 1 ? 'font-semibold' : h.level === 2 ? 'pl-3' : 'pl-5 text-slate-500'
                          }`}
                        >
                          {h.text}
                        </div>
                      ))}
                    </div>
                  )}
                </aside>
              )}
              <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-[#ECEEF2] dark:bg-[#0B0E14]">
                <div
                  style={{
                    fontFamily,
                    fontSize,
                    transform: `scale(${zoom / 100})`,
                    transformOrigin: 'top center',
                  }}
                  className={`mx-auto rounded-md shadow-md border flex flex-col justify-between min-h-[820px] transition-colors ${paddingClass} ${
                    pageSize === 'a4' ? 'max-w-[794px]' : 'max-w-[816px]'
                  } ${
                    whitePaper
                      ? 'bg-white text-slate-900 border-slate-200'
                      : 'bg-[#161A24] text-slate-100 border-slate-800'
                  }`}
                >
                  {headerText && (
                    <div className="pb-4 mb-4 border-b border-slate-200/70 dark:border-slate-800 text-xs opacity-60">
                      {headerText}
                    </div>
                  )}
                  <div className="flex-1">
                    <EditorContent editor={editor} />
                  </div>
                  <div className="pt-4 mt-8 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs opacity-60">
                    <span>{footerText || 'SOUL Writer'}</span>
                    <span className="tabular-nums">Page 1</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Word Status Bar */}
            <footer className="h-7 px-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 no-print">
              <div className="flex items-center gap-4 tabular-nums">
                <span>Page 1 of 1</span>
                <span>{liveWordCount} words</span>
                <span>{liveCharCount} characters</span>
                <span>~{readingMinutes} min read</span>
                <span>{pageSize.toUpperCase()} · {margins} margins</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  aria-label="Document zoom"
                  min={75}
                  max={135}
                  step={5}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-20 accent-[#185ABD]"
                />
                <span className="tabular-nums font-semibold w-9 text-right">{zoom}%</span>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
