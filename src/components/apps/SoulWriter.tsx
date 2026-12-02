import React, { useEffect, useState, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Superscript from '@tiptap/extension-superscript';
import Subscript from '@tiptap/extension-subscript';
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
import mammoth from 'mammoth';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import {
  Plus,
  Trash2,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Superscript as SupIcon,
  Subscript as SubIcon,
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
  Paintbrush,
  MessageSquarePlus,
  Check,
  History,
  GitCompare,
  Maximize2,
  BookOpen,
  Ruler,
  BarChart2,
  Omega,
  Columns,
  Indent,
  Outdent,
  FilePlus2,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { SoulAppLogo } from '../common/SoulAppLogo';
import { SharedFilePickerModal } from '../common/SharedFilePickerModal';

interface DocComment {
  id: string;
  author: string;
  quote: string;
  text: string;
  resolved: boolean;
  created_at: string;
}

interface DocSuggestion {
  id: string;
  author: string;
  type: 'insert' | 'delete';
  text: string;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
}

interface DocVersion {
  id: string;
  title: string;
  content_html: string;
  word_count: number;
  created_at: string;
}

interface WriterDoc {
  id: string;
  title: string;
  content_html: string;
  header_text: string;
  footer_text: string;
  page_size: string;
  orientation?: 'portrait' | 'landscape';
  columns_count?: number;
  page_border?: number;
  comments?: DocComment[];
  suggestions?: DocSuggestion[];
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

const SYMBOLS_EQUATIONS = [
  { label: 'Sum (∑)', val: '∑ ' },
  { label: 'Integral (∫)', val: '∫ ' },
  { label: 'Pi (π)', val: 'π' },
  { label: 'Alpha (α)', val: 'α' },
  { label: 'Beta (β)', val: 'β' },
  { label: 'Delta (Δ)', val: 'Δ' },
  { label: 'Plus/Minus (±)', val: '±' },
  { label: 'Approx (≈)', val: '≈' },
  { label: 'Not Equal (≠)', val: '≠' },
  { label: 'Less/Eq (≤)', val: '≤' },
  { label: 'Greater/Eq (≥)', val: '≥' },
  { label: 'Infinity (∞)', val: '∞' },
  { label: 'Arrow (→)', val: '→ ' },
  { label: 'Copyright (©)', val: '© ' },
  { label: 'Trademark (™)', val: '™' },
  { label: 'E = mc²', val: 'E = mc²' },
  { label: 'Quadratic', val: 'x = (-b ± √(b² - 4ac)) / 2a' },
];

type RibbonTab = 'home' | 'insert' | 'layout' | 'review' | 'view';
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

function buildChartSvgDataUrl(titleText: string, labels: string[], values: number[]): string {
  const maxVal = Math.max(...values, 1);
  const w = 520;
  const h = 210;
  const barW = Math.max(24, Math.min(64, Math.floor(380 / Math.max(1, labels.length))));
  const gap = 18;
  const bars = labels
    .map((lbl, idx) => {
      const val = values[idx] ?? 0;
      const barH = Math.max(8, Math.round((Math.abs(val) / maxVal) * 120));
      const x = 40 + idx * (barW + gap);
      const y = 165 - barH;
      const safeLbl = lbl.replace(/[<>&"]/g, '');
      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="4" fill="#185ABD" />
        <text x="${x + barW / 2}" y="${y - 6}" font-size="11" font-family="sans-serif" fill="#1e293b" text-anchor="middle">${val}</text>
        <text x="${x + barW / 2}" y="185" font-size="11" font-family="sans-serif" fill="#475569" text-anchor="middle">${safeLbl.slice(0, 10)}</text>
      `;
    })
    .join('');
  const safeTitle = titleText.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" rx="8" fill="#f8fafc" stroke="#cbd5e1" />
    <text x="20" y="26" font-size="14" font-weight="bold" font-family="sans-serif" fill="#0f172a">${safeTitle}</text>
    <line x1="25" y1="165" x2="${w - 20}" y2="165" stroke="#94a3b8" stroke-width="1" />
    ${bars}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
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
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [columnsCount, setColumnsCount] = useState<1 | 2 | 3>(1);
  const [pageBorder, setPageBorder] = useState(false);
  const [margins, setMargins] = useState<MarginPreset>('normal');
  const [zoom, setZoom] = useState<number>(100);
  const [whitePaper, setWhitePaper] = useState(true);
  const [fontFamily, setFontFamily] = useState('DM Sans');
  const [fontSize, setFontSize] = useState('15px');
  const [lineHeight, setLineHeight] = useState('1.65');
  const [docIndentLevel, setDocIndentLevel] = useState(0);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [docSearch, setDocSearch] = useState('');

  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [linkPopover, setLinkPopover] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [imagePopover, setImagePopover] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [symbolPopover, setSymbolPopover] = useState(false);
  const [chartPopover, setChartPopover] = useState(false);
  const [chartTitle, setChartTitle] = useState('Quarterly Revenue ($K)');
  const [chartLabels, setChartLabels] = useState('Q1, Q2, Q3, Q4');
  const [chartValues, setChartValues] = useState('42, 58, 74, 96');

  const [findTerm, setFindTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [showOutline, setShowOutline] = useState(false);
  const [showRuler, setShowRuler] = useState(true);
  const [readingMode, setReadingMode] = useState(false);
  const [spellCheckOn, setSpellCheckOn] = useState(true);

  const [copiedFormat, setCopiedFormat] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    color?: string;
    highlight?: string;
    align?: 'left' | 'center' | 'right' | 'justify';
  } | null>(null);

  const [comments, setComments] = useState<DocComment[]>([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');

  const [trackChanges, setTrackChanges] = useState(false);
  const [suggestions, setSuggestions] = useState<DocSuggestion[]>([]);
  const [suggestionText, setSuggestionText] = useState('');

  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<DocVersion[]>([]);

  const [compareOpen, setCompareOpen] = useState(false);
  const [compareDocId, setCompareDocId] = useState('');

  const [sharedPickerOpen, setSharedPickerOpen] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgFileRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: false,
        underline: false,
      }),
      Underline,
      Superscript,
      Subscript,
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
    setOrientation(doc.orientation === 'landscape' ? 'landscape' : 'portrait');
    setColumnsCount(doc.columns_count === 2 ? 2 : doc.columns_count === 3 ? 3 : 1);
    setPageBorder(Boolean(doc.page_border));
    setComments(Array.isArray(doc.comments) ? doc.comments : []);
    setSuggestions(Array.isArray(doc.suggestions) ? doc.suggestions : []);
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

  const handleCopyFormat = () => {
    if (!editor) return;
    if (copiedFormat) {
      const chain = editor.chain().focus();
      if (copiedFormat.bold) chain.setBold(); else chain.unsetBold();
      if (copiedFormat.italic) chain.setItalic(); else chain.unsetItalic();
      if (copiedFormat.underline) chain.setUnderline(); else chain.unsetUnderline();
      if (copiedFormat.strike) chain.setStrike(); else chain.unsetStrike();
      if (copiedFormat.color) chain.setColor(copiedFormat.color);
      if (copiedFormat.align) chain.setTextAlign(copiedFormat.align);
      chain.run();
      setCopiedFormat(null);
      return;
    }
    const align: 'left' | 'center' | 'right' | 'justify' = editor.isActive({ textAlign: 'center' })
      ? 'center'
      : editor.isActive({ textAlign: 'right' })
      ? 'right'
      : editor.isActive({ textAlign: 'justify' })
      ? 'justify'
      : 'left';
    setCopiedFormat({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      strike: editor.isActive('strike'),
      color: editor.getAttributes('textStyle')?.color,
      align,
    });
  };

  const handleInsertToc = () => {
    if (!editor || headings.length === 0) return;
    const listHtml = headings
      .map((h) => `<li style="margin-left:${(h.level - 1) * 16}px">${h.text}</li>`)
      .join('');
    editor
      .chain()
      .focus()
      .insertContent(`<blockquote><strong>Table of Contents</strong><ul>${listHtml}</ul></blockquote>`)
      .run();
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    const sel = editor?.state.selection;
    const quote = sel && editor ? editor.state.doc.textBetween(sel.from, sel.to, ' ') : '';
    const item: DocComment = {
      id: crypto.randomUUID(),
      author: 'Workspace Author',
      quote: quote.slice(0, 80),
      text: newCommentText.trim(),
      resolved: false,
      created_at: new Date().toISOString(),
    };
    const next = [item, ...comments];
    setComments(next);
    setNewCommentText('');
    scheduleAutosave({ comments: next });
  };

  const handleAddSuggestion = (type: 'insert' | 'delete') => {
    if (!suggestionText.trim()) return;
    const item: DocSuggestion = {
      id: crypto.randomUUID(),
      author: 'Reviewer',
      type,
      text: suggestionText.trim(),
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    const next = [item, ...suggestions];
    setSuggestions(next);
    setSuggestionText('');
    scheduleAutosave({ suggestions: next });
  };

  const handleResolveSuggestion = (id: string, decision: 'accepted' | 'rejected') => {
    const target = suggestions.find((s) => s.id === id);
    if (decision === 'accepted' && target && editor) {
      if (target.type === 'insert') {
        editor.chain().focus().insertContent(` ${target.text} `).run();
      } else {
        const html = editor.getHTML();
        const updated = html.replace(target.text, '');
        editor.commands.setContent(updated);
        scheduleAutosave({ content_html: updated });
      }
    }
    const next = suggestions.map((s) => (s.id === id ? { ...s, status: decision } : s));
    setSuggestions(next);
    scheduleAutosave({ suggestions: next });
  };

  const loadVersions = async () => {
    if (!activeId) return;
    const res = await apiFetch<{ versions: DocVersion[] }>(`/api/docs/${activeId}/versions`);
    setVersions(res.versions);
    setVersionsOpen(true);
  };

  const saveVersionSnapshot = async () => {
    if (!activeId) return;
    const res = await apiFetch<{ version: DocVersion }>(`/api/docs/${activeId}/versions`, {
      method: 'POST',
    });
    setVersions((prev) => [res.version, ...prev]);
  };

  const restoreVersion = async (versionId: string) => {
    if (!activeId) return;
    const res = await apiFetch<{ document: WriterDoc }>(`/api/docs/${activeId}/versions/${versionId}/restore`, {
      method: 'POST',
    });
    setDocs((prev) => prev.map((d) => (d.id === activeId ? res.document : d)));
    selectDoc(res.document);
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

  const handleExportDocx = async () => {
    if (!editor) return;
    const text = editor.getText();
    const paragraphs = text.split('\n').map(
      (line, idx) =>
        new Paragraph({
          heading: idx === 0 && line.trim() ? HeadingLevel.HEADING_1 : undefined,
          children: [new TextRun(line)],
        })
    );
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              heading: HeadingLevel.TITLE,
              children: [new TextRun(title || 'Untitled Document')],
            }),
            ...paragraphs,
          ],
        },
      ],
    });
    const blob = await Packer.toBlob(doc);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title || 'document'}.docx`;
    a.click();
  };

  const handleExportPdf = () => {
    if (!editor) return;
    const pdf = new jsPDF({
      unit: 'pt',
      format: pageSize,
      orientation,
    });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const lines = pdf.splitTextToSize(editor.getText(), pageW - 96);
    pdf.setFontSize(16);
    pdf.text(title || 'Untitled Document', 48, 54);
    pdf.setFontSize(11);
    let y = 84;
    let pageNum = 1;
    for (const line of lines) {
      if (y > pageH - 54) {
        pdf.setFontSize(9);
        pdf.text(`${footerText || 'SOUL Writer'} · Page ${pageNum}`, 48, pageH - 24);
        pdf.addPage();
        pageNum++;
        y = 54;
        pdf.setFontSize(11);
      }
      pdf.text(line, 48, y);
      y += 16;
    }
    pdf.setFontSize(9);
    pdf.text(`${footerText || 'SOUL Writer'} · Page ${pageNum}`, 48, pageH - 24);
    pdf.save(`${title || 'document'}.pdf`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    let html = '';
    if (file.name.toLowerCase().endsWith('.docx')) {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer });
      html = result.value || '<p></p>';
    } else {
      const raw = await file.text();
      html = file.name.endsWith('.html')
        ? raw
        : `<p>${raw.replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br/>')}</p>`;
    }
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
  const estimatedPages = Math.max(1, Math.ceil(liveWordCount / 380));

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

  const compareTarget = docs.find((d) => d.id === compareDocId) || docs.find((d) => d.id !== activeId);

  return (
    <div ref={containerRef} className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Left Document Explorer */}
      {!readingMode && (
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
                <Upload className="w-3 h-3" /> Import DOCX
              </button>
              <input ref={fileInputRef} type="file" accept=".docx,.txt,.md,.html" className="hidden" onChange={handleImportFile} />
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
      )}

      {/* Main Word Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {showPortal ? (
          <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-[#F8F9FA] dark:bg-[#141414]">
            <div className="max-w-5xl mx-auto space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <SoulAppLogo id="writer" size={34} />
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight">Welcome to SOUL Writer</h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Create blank pages, import .docx / .html documents, or start from structured templates.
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
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Import .docx, .txt, .md, or .html</div>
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
            {/* Reading mode exit bar */}
            {readingMode && (
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex items-center justify-between text-xs no-print">
                <span className="font-display font-semibold">{title} · Reading Mode</span>
                <button
                  type="button"
                  onClick={() => setReadingMode(false)}
                  className="px-3 py-1 rounded bg-[#185ABD] text-white font-medium"
                >
                  Exit Reading Mode
                </button>
              </div>
            )}

            {/* Microsoft Word Title & Export Bar */}
            {!readingMode && (
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-2 no-print">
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
                    className="font-display font-semibold text-sm bg-transparent border-b border-transparent focus:border-[#185ABD] focus:outline-none px-1 py-0.5 w-full max-w-xs"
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

                <div className="flex flex-wrap items-center gap-1 text-xs">
                  <button type="button" aria-label="Undo" onClick={() => editor?.chain().focus().undo().run()} className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"><Undo2 className="w-3.5 h-3.5" /></button>
                  <button type="button" aria-label="Redo" onClick={() => editor?.chain().focus().redo().run()} className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"><Redo2 className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={loadVersions} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap">
                    <History className="w-3.5 h-3.5" /> History
                  </button>
                  <button type="button" onClick={handleExportDocx} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap">
                    <Download className="w-3.5 h-3.5 text-[#185ABD]" /> .DOCX
                  </button>
                  <button type="button" onClick={handleExportPdf} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">
                    PDF
                  </button>
                  <button type="button" onClick={handleExportHtml} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">
                    HTML
                  </button>
                  <button type="button" onClick={handleExportTxt} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">
                    TXT
                  </button>
                  <button type="button" onClick={() => window.print()} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap">
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                </div>
              </div>
            )}

            {/* Microsoft Word 5-Tab Ribbon */}
            {!readingMode && (
              <div className="border-b border-slate-200 dark:border-slate-800 bg-[#F8F9FA] dark:bg-[#171C26] no-print">
                <div className="px-4 pt-1 flex items-center gap-1 border-b border-slate-200/80 dark:border-slate-800 text-xs">
                  {(
                    [
                      { id: 'home', label: 'Home' },
                      { id: 'insert', label: 'Insert' },
                      { id: 'layout', label: 'Layout' },
                      { id: 'review', label: 'Review' },
                      { id: 'view', label: 'View' },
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

                <div className="px-4 py-2 bg-white dark:bg-[#1E2432] flex flex-wrap items-center gap-1.5 text-xs relative">
                  {ribbonTab === 'home' && (
                    <div className="flex flex-wrap items-center gap-1.5 w-full">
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
                        <button type="button" aria-label="Superscript" onClick={() => editor?.chain().focus().toggleSuperscript().run()} className={`p-1.5 rounded ${editor?.isActive('superscript') ? 'bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><SupIcon className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Subscript" onClick={() => editor?.chain().focus().toggleSubscript().run()} className={`p-1.5 rounded ${editor?.isActive('subscript') ? 'bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><SubIcon className="w-3.5 h-3.5" /></button>
                        <label className="flex items-center gap-0.5 px-1 text-[11px] text-slate-500">
                          <span>Text</span>
                          <input type="color" aria-label="Text color" onChange={(e) => editor?.chain().focus().setColor(e.target.value).run()} className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent" />
                        </label>
                        <label className="flex items-center gap-0.5 px-1 text-[11px] text-slate-500">
                          <span>Mark</span>
                          <input type="color" aria-label="Highlight color" defaultValue="#fef08a" onChange={(e) => editor?.chain().focus().toggleHighlight({ color: e.target.value }).run()} className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent" />
                        </label>
                        <button
                          type="button"
                          onClick={handleCopyFormat}
                          title={copiedFormat ? 'Click after selecting target text to paste format' : 'Copy formatting from selection'}
                          className={`px-2 py-1 rounded border flex items-center gap-1 whitespace-nowrap ${
                            copiedFormat
                              ? 'border-[#185ABD] bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Paintbrush className="w-3 h-3" />
                          <span>{copiedFormat ? 'Apply Format' : 'Format Painter'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200 dark:border-slate-700/80">
                        <button type="button" aria-label="Align Left" onClick={() => editor?.chain().focus().setTextAlign('left').run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><AlignLeft className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Align Center" onClick={() => editor?.chain().focus().setTextAlign('center').run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><AlignCenter className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Align Right" onClick={() => editor?.chain().focus().setTextAlign('right').run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><AlignRight className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Justify" onClick={() => editor?.chain().focus().setTextAlign('justify').run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><AlignJustify className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Outdent" onClick={() => setDocIndentLevel((v) => Math.max(0, v - 1))} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><Outdent className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Indent" onClick={() => setDocIndentLevel((v) => Math.min(4, v + 1))} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><Indent className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Bulleted List" onClick={() => editor?.chain().focus().toggleBulletList().run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><List className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Numbered List" onClick={() => editor?.chain().focus().toggleOrderedList().run()} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><ListOrdered className="w-3.5 h-3.5" /></button>
                        <select
                          aria-label="Line spacing"
                          value={lineHeight}
                          onChange={(e) => setLineHeight(e.target.value)}
                          className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620] text-[11px]"
                        >
                          <option value="1.2">1.2x</option>
                          <option value="1.5">1.5x</option>
                          <option value="1.65">1.65x</option>
                          <option value="2.0">2.0x</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200 dark:border-slate-700/80">
                        <button type="button" onClick={() => editor?.chain().focus().setParagraph().run()} className={`px-2 py-1 rounded border text-left ${editor?.isActive('paragraph') ? 'border-[#185ABD] bg-[#EFF6FC] dark:bg-blue-950/60' : 'border-slate-200 dark:border-slate-700'}`}>Normal</button>
                        <button type="button" onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()} className={`px-2 py-1 rounded border font-bold text-[#185ABD] ${editor?.isActive('heading', { level: 1 }) ? 'border-[#185ABD] bg-[#EFF6FC] dark:bg-blue-950/60' : 'border-slate-200 dark:border-slate-700'}`}>H1</button>
                        <button type="button" onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} className={`px-2 py-1 rounded border font-semibold ${editor?.isActive('heading', { level: 2 }) ? 'border-[#185ABD] bg-[#EFF6FC] dark:bg-blue-950/60' : 'border-slate-200 dark:border-slate-700'}`}>H2</button>
                        <button type="button" onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()} className={`px-2 py-1 rounded border font-semibold ${editor?.isActive('heading', { level: 3 }) ? 'border-[#185ABD] bg-[#EFF6FC] dark:bg-blue-950/60' : 'border-slate-200 dark:border-slate-700'}`}>H3</button>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button type="button" aria-label="Bordered Quote" onClick={() => editor?.chain().focus().toggleBlockquote().run()} className={`p-1.5 rounded ${editor?.isActive('blockquote') ? 'bg-[#EFF6FC] text-[#185ABD]' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Quote className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Code block" onClick={() => editor?.chain().focus().toggleCodeBlock().run()} className={`p-1.5 rounded ${editor?.isActive('codeBlock') ? 'bg-[#EFF6FC] text-[#185ABD]' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Code className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  )}

                  {ribbonTab === 'insert' && (
                    <>
                      <button type="button" onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><TableIcon className="w-3.5 h-3.5 text-[#185ABD]" /> Table</button>
                      {editor?.isActive('table') && (
                        <>
                          <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700">+ Row</button>
                          <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700">- Row</button>
                          <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700">+ Col</button>
                          <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="px-2 py-1 rounded border border-red-200 text-red-600">Del Table</button>
                        </>
                      )}
                      <button type="button" onClick={() => { setLinkPopover((v) => !v); setImagePopover(false); setSymbolPopover(false); setChartPopover(false); }} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><LinkIcon className="w-3.5 h-3.5 text-[#185ABD]" /> Hyperlink</button>
                      <button type="button" onClick={() => { setImagePopover((v) => !v); setLinkPopover(false); setSymbolPopover(false); setChartPopover(false); }} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5 text-[#185ABD]" /> Picture</button>
                      <button type="button" onClick={() => setSharedPickerOpen(true)} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5">From Workspace</button>
                      <button type="button" onClick={() => editor?.chain().focus().setHorizontalRule().run()} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><Minus className="w-3.5 h-3.5" /> Page Break</button>
                      <button type="button" onClick={() => editor?.chain().focus().insertContent(`<blockquote><strong>Callout Text Box:</strong> Key takeaway, milestone update, or policy highlight.</blockquote>`).run()} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><Quote className="w-3.5 h-3.5 text-[#185ABD]" /> Text Box / Callout</button>
                      <button type="button" onClick={() => { setSymbolPopover((v) => !v); setChartPopover(false); }} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><Omega className="w-3.5 h-3.5 text-[#185ABD]" /> Equations & Symbols</button>
                      <button type="button" onClick={() => { setChartPopover((v) => !v); setSymbolPopover(false); }} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><BarChart2 className="w-3.5 h-3.5 text-[#185ABD]" /> Chart</button>
                      <button type="button" onClick={handleInsertToc} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><ListTree className="w-3.5 h-3.5 text-[#185ABD]" /> Table of Contents</button>
                      <button type="button" onClick={() => editor?.chain().focus().insertContent(`${new Date().toLocaleDateString()} `).run()} className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><CalendarClock className="w-3.5 h-3.5 text-[#185ABD]" /> Date</button>
                    </>
                  )}

                  {ribbonTab === 'layout' && (
                    <>
                      <label className="flex items-center gap-1.5">
                        <span className="text-slate-500">Size:</span>
                        <select value={pageSize} onChange={(e) => { const val = e.target.value as 'letter' | 'a4'; setPageSize(val); scheduleAutosave({ page_size: val }); }} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]">
                          <option value="letter">US Letter</option>
                          <option value="a4">A4</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5">
                        <span className="text-slate-500">Orientation:</span>
                        <select value={orientation} onChange={(e) => { const val = e.target.value as 'portrait' | 'landscape'; setOrientation(val); scheduleAutosave({ orientation: val }); }} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]">
                          <option value="portrait">Portrait</option>
                          <option value="landscape">Landscape</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5">
                        <span className="text-slate-500">Margins:</span>
                        <select value={margins} onChange={(e) => setMargins(e.target.value as MarginPreset)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]">
                          <option value="normal">Normal</option>
                          <option value="narrow">Narrow</option>
                          <option value="wide">Wide</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5">
                        <Columns className="w-3.5 h-3.5 text-[#185ABD]" />
                        <select value={columnsCount} onChange={(e) => { const val = Number(e.target.value) as 1 | 2 | 3; setColumnsCount(val); scheduleAutosave({ columns_count: val }); }} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]">
                          <option value={1}>1 Column</option>
                          <option value={2}>2 Columns</option>
                          <option value={3}>3 Columns</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !pageBorder;
                          setPageBorder(next);
                          scheduleAutosave({ page_border: next ? 1 : 0 });
                        }}
                        className={`px-2.5 py-1 rounded border ${pageBorder ? 'bg-[#185ABD] text-white border-[#185ABD]' : 'border-slate-200 dark:border-slate-700'}`}
                      >
                        Page Borders
                      </button>
                      <button
                        type="button"
                        onClick={() => editor?.chain().focus().insertContent('<hr /><p><em>--- Section Break ---</em></p>').run()}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" /> Section Break
                      </button>
                      <input type="text" placeholder="Running header..." value={headerText} onChange={(e) => { setHeaderText(e.target.value); scheduleAutosave({ header_text: e.target.value }); }} className="w-36 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]" />
                      <input type="text" placeholder="Running footer..." value={footerText} onChange={(e) => { setFooterText(e.target.value); scheduleAutosave({ footer_text: e.target.value }); }} className="w-36 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]" />
                    </>
                  )}

                  {ribbonTab === 'review' && (
                    <div className="w-full flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button type="button" onClick={() => setCommentsOpen((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${commentsOpen ? 'bg-[#185ABD] text-white border-[#185ABD]' : 'border-slate-200 dark:border-slate-700'}`}>
                          <MessageSquarePlus className="w-3.5 h-3.5" /> Comments ({comments.filter((c) => !c.resolved).length})
                        </button>
                        <button type="button" onClick={() => setTrackChanges((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${trackChanges ? 'bg-amber-600 text-white border-amber-600' : 'border-slate-200 dark:border-slate-700'}`}>
                          <ShieldCheck className="w-3.5 h-3.5" /> Track Changes ({suggestions.filter((s) => s.status === 'pending').length})
                        </button>
                        <button type="button" onClick={() => setSpellCheckOn((v) => !v)} className={`px-2.5 py-1 rounded border ${spellCheckOn ? 'border-[#185ABD] bg-[#EFF6FC] text-[#185ABD] dark:bg-blue-950 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700'}`}>
                          Spelling Assist: {spellCheckOn ? 'On' : 'Off'}
                        </button>
                        <button type="button" onClick={() => setCompareOpen(true)} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1">
                          <GitCompare className="w-3.5 h-3.5" /> Compare Docs
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Search className="w-3.5 h-3.5 text-slate-400" />
                        <input type="text" placeholder="Find..." value={findTerm} onChange={(e) => setFindTerm(e.target.value)} className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]" />
                        <input type="text" placeholder="Replace..." value={replaceTerm} onChange={(e) => setReplaceTerm(e.target.value)} className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]" />
                        <button type="button" onClick={handleReplaceAll} className="px-2.5 py-1 rounded bg-[#185ABD] text-white font-medium">Replace All</button>
                      </div>
                    </div>
                  )}

                  {ribbonTab === 'view' && (
                    <>
                      <button type="button" onClick={() => setReadingMode(true)} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><BookOpen className="w-3.5 h-3.5 text-[#185ABD]" /> Reading Mode</button>
                      <button type="button" onClick={() => setShowOutline((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${showOutline ? 'bg-[#185ABD] text-white border-[#185ABD]' : 'border-slate-200 dark:border-slate-700'}`}><ListTree className="w-3.5 h-3.5" /> Navigation Pane</button>
                      <button type="button" onClick={() => setShowRuler((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${showRuler ? 'bg-[#185ABD] text-white border-[#185ABD]' : 'border-slate-200 dark:border-slate-700'}`}><Ruler className="w-3.5 h-3.5" /> Ruler</button>
                      <button type="button" onClick={() => setWhitePaper((v) => !v)} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center gap-1">{whitePaper ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-blue-400" />} {whitePaper ? 'White Page' : 'Dark Page'}</button>
                      <button type="button" onClick={() => { containerRef.current?.requestFullscreen?.().catch(() => {}); }} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><Maximize2 className="w-3.5 h-3.5" /> Fullscreen</button>
                    </>
                  )}

                  {/* Popovers */}
                  {linkPopover && (
                    <form onSubmit={applyLink} className="absolute left-4 top-full mt-1 z-30 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-xl flex items-center gap-2">
                      <input type="url" required value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://example.com" className="w-56 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
                      <button type="submit" className="px-2.5 py-1.5 rounded bg-[#185ABD] text-white font-medium">Apply</button>
                      <button type="button" onClick={() => { editor?.chain().focus().unsetLink().run(); setLinkPopover(false); }} className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700">Unlink</button>
                      <button type="button" onClick={() => setLinkPopover(false)} className="p-1 text-slate-400"><X className="w-3.5 h-3.5" /></button>
                    </form>
                  )}

                  {imagePopover && (
                    <form onSubmit={applyImageUrl} className="absolute left-28 top-full mt-1 z-30 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-xl space-y-2 w-80">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Insert Picture</span>
                        <button type="button" onClick={() => setImagePopover(false)}><X className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="flex gap-1.5">
                        <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://... or /src/assets/..." className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
                        <button type="submit" className="px-3 py-1.5 rounded bg-[#185ABD] text-white font-medium">Insert</button>
                      </div>
                      <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <span className="text-[11px] text-slate-500">Or upload from computer:</span>
                        <button type="button" onClick={() => imgFileRef.current?.click()} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700">Choose Image</button>
                        <input ref={imgFileRef} type="file" accept="image/*" className="hidden" onChange={handleInsertLocalImage} />
                      </div>
                    </form>
                  )}

                  {symbolPopover && (
                    <div className="absolute left-40 top-full mt-1 z-30 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-xl w-80 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Equations & Symbols</span>
                        <button type="button" onClick={() => setSymbolPopover(false)}><X className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {SYMBOLS_EQUATIONS.map((sym) => (
                          <button
                            key={sym.label}
                            type="button"
                            onClick={() => {
                              editor?.chain().focus().insertContent(sym.val).run();
                              setSymbolPopover(false);
                            }}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-[#185ABD] text-[11px] text-left truncate"
                          >
                            {sym.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {chartPopover && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const lbls = chartLabels.split(',').map((s) => s.trim()).filter(Boolean);
                        const vals = chartValues.split(',').map((s) => Number(s.trim()) || 0);
                        const url = buildChartSvgDataUrl(chartTitle, lbls, vals);
                        editor?.chain().focus().setImage({ src: url }).run();
                        setChartPopover(false);
                      }}
                      className="absolute right-8 top-full mt-1 z-30 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#181C26] shadow-xl w-80 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>Insert Embedded Chart</span>
                        <button type="button" onClick={() => setChartPopover(false)}><X className="w-3.5 h-3.5" /></button>
                      </div>
                      <input type="text" value={chartTitle} onChange={(e) => setChartTitle(e.target.value)} placeholder="Chart Title" className="w-full px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
                      <input type="text" value={chartLabels} onChange={(e) => setChartLabels(e.target.value)} placeholder="Labels (comma separated)" className="w-full px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
                      <input type="text" value={chartValues} onChange={(e) => setChartValues(e.target.value)} placeholder="Values (comma separated)" className="w-full px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
                      <button type="submit" className="w-full py-1.5 rounded bg-[#185ABD] text-white text-xs font-medium">Embed Chart Graphic</button>
                    </form>
                  )}
                </div>
              </div>
            )}

            {/* Main Paper + Navigation Pane + Review / History Sidebars */}
            <div className="flex-1 flex min-h-0">
              {showOutline && !readingMode && (
                <aside className="w-56 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 overflow-y-auto no-print shrink-0 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <span>Navigation Pane</span>
                    <button type="button" onClick={() => setShowOutline(false)} aria-label="Close outline"><X className="w-3.5 h-3.5" /></button>
                  </div>
                  {headings.length === 0 ? (
                    <p className="text-xs text-slate-500">Add H1, H2, or H3 headings to navigate sections.</p>
                  ) : (
                    <div className="space-y-1 text-xs">
                      {headings.map((h, i) => (
                        <div key={i} className={`truncate py-1 rounded px-1.5 text-slate-700 dark:text-slate-300 ${h.level === 1 ? 'font-semibold' : h.level === 2 ? 'pl-3' : 'pl-5 text-slate-500'}`}>
                          {h.text}
                        </div>
                      ))}
                    </div>
                  )}
                </aside>
              )}

              <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-[#ECEEF2] dark:bg-[#0B0E14] flex flex-col items-center">
                {/* Horizontal Ruler */}
                {showRuler && !readingMode && (
                  <div
                    className={`w-full mb-3 h-5 bg-white dark:bg-[#181C26] border border-slate-300 dark:border-slate-700 rounded-sm flex items-center justify-between px-4 text-[9px] font-mono text-slate-400 select-none no-print ${
                      orientation === 'landscape' ? 'max-w-[1040px]' : pageSize === 'a4' ? 'max-w-[794px]' : 'max-w-[816px]'
                    }`}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((inch) => (
                      <span key={inch} className="flex items-center gap-1">
                        <span className="w-px h-2 bg-slate-300 dark:bg-slate-600" />
                        {inch}&quot;
                      </span>
                    ))}
                  </div>
                )}

                <div
                  spellCheck={spellCheckOn}
                  style={{
                    fontFamily,
                    fontSize,
                    lineHeight,
                    transform: `scale(${zoom / 100})`,
                    transformOrigin: 'top center',
                  }}
                  className={`w-full mx-auto rounded-md shadow-md border flex flex-col justify-between min-h-[820px] transition-colors ${paddingClass} ${
                    orientation === 'landscape' ? 'max-w-[1040px]' : pageSize === 'a4' ? 'max-w-[794px]' : 'max-w-[816px]'
                  } ${
                    pageBorder ? 'ring-2 ring-slate-700 dark:ring-slate-300 ring-offset-4' : ''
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
                  <div
                    style={{
                      paddingLeft: `${docIndentLevel * 20}px`,
                      columnCount: columnsCount,
                      columnGap: columnsCount > 1 ? '28px' : undefined,
                    }}
                    className="flex-1"
                  >
                    <EditorContent editor={editor} />
                  </div>
                  <div className="pt-4 mt-8 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs opacity-60">
                    <span>{footerText || 'SOUL Writer'}</span>
                    <span className="tabular-nums">Page 1 of {estimatedPages}</span>
                  </div>
                </div>
              </div>

              {/* Comments & Track Changes Panel */}
              {(commentsOpen || trackChanges) && !readingMode && (
                <aside className="w-72 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3.5 overflow-y-auto no-print shrink-0 space-y-5 text-xs">
                  {commentsOpen && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between font-semibold">
                        <span>Document Comments</span>
                        <button type="button" onClick={() => setCommentsOpen(false)}><X className="w-3.5 h-3.5" /></button>
                      </div>
                      <form onSubmit={handleAddComment} className="space-y-1.5">
                        <textarea
                          rows={2}
                          value={newCommentText}
                          onChange={(e) => setNewCommentText(e.target.value)}
                          placeholder="Add review note or feedback..."
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                        />
                        <button type="submit" className="w-full py-1.5 rounded bg-[#185ABD] text-white font-medium">
                          Post Comment
                        </button>
                      </form>
                      <div className="space-y-2">
                        {comments.map((c) => (
                          <div key={c.id} className={`p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1 ${c.resolved ? 'opacity-60' : ''}`}>
                            {c.quote && <div className="text-[11px] italic text-slate-500 truncate">&ldquo;{c.quote}&rdquo;</div>}
                            <div className="text-slate-800 dark:text-slate-200">{c.text}</div>
                            <div className="flex items-center justify-between pt-1 text-[11px]">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = comments.map((item) => item.id === c.id ? { ...item, resolved: !item.resolved } : item);
                                  setComments(next);
                                  scheduleAutosave({ comments: next });
                                }}
                                className="text-[#185ABD] hover:underline flex items-center gap-1"
                              >
                                <Check className="w-3 h-3" /> {c.resolved ? 'Reopen' : 'Resolve'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = comments.filter((item) => item.id !== c.id);
                                  setComments(next);
                                  scheduleAutosave({ comments: next });
                                }}
                                className="text-red-500 hover:underline"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {trackChanges && (
                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between font-semibold">
                        <span>Track Changes & Suggestions</span>
                        <button type="button" onClick={() => setTrackChanges(false)}><X className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={suggestionText}
                          onChange={(e) => setSuggestionText(e.target.value)}
                          placeholder="Propose text insertion or deletion..."
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <button type="button" onClick={() => handleAddSuggestion('insert')} className="py-1 rounded bg-emerald-600 text-white font-medium">+ Suggest Insert</button>
                          <button type="button" onClick={() => handleAddSuggestion('delete')} className="py-1 rounded bg-rose-600 text-white font-medium">- Suggest Delete</button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {suggestions.map((s) => (
                          <div key={s.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className={`font-semibold uppercase ${s.type === 'insert' ? 'text-emerald-600' : 'text-rose-600'}`}>{s.type}</span>
                              <span className="text-slate-400 capitalize">{s.status}</span>
                            </div>
                            <div className={s.type === 'delete' ? 'line-through text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}>
                              {s.text}
                            </div>
                            {s.status === 'pending' && (
                              <div className="flex gap-1.5 pt-1">
                                <button type="button" onClick={() => handleResolveSuggestion(s.id, 'accepted')} className="flex-1 py-1 rounded bg-[#185ABD] text-white font-medium">Accept</button>
                                <button type="button" onClick={() => handleResolveSuggestion(s.id, 'rejected')} className="flex-1 py-1 rounded border border-slate-300 dark:border-slate-700">Reject</button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </aside>
              )}

              {/* Version History Sidebar */}
              {versionsOpen && !readingMode && (
                <aside className="w-72 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3.5 overflow-y-auto no-print shrink-0 space-y-3 text-xs">
                  <div className="flex items-center justify-between font-semibold">
                    <span>Version History</span>
                    <button type="button" onClick={() => setVersionsOpen(false)}><X className="w-3.5 h-3.5" /></button>
                  </div>
                  <button type="button" onClick={saveVersionSnapshot} className="w-full py-1.5 rounded bg-[#185ABD] text-white font-medium">
                    Save Version Snapshot Now
                  </button>
                  <div className="space-y-2">
                    {versions.length === 0 ? (
                      <p className="text-slate-500">No snapshots yet. Click above to capture a restore point.</p>
                    ) : (
                      versions.map((v) => (
                        <div key={v.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                          <div className="font-semibold truncate">{v.title}</div>
                          <div className="text-[11px] text-slate-500">{v.word_count} words · {new Date(v.created_at).toLocaleString()}</div>
                          <button type="button" onClick={() => restoreVersion(v.id)} className="text-[#185ABD] hover:underline font-medium">
                            Restore This Version
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </aside>
              )}
            </div>

            {/* Word Status Bar */}
            {!readingMode && (
              <footer className="h-7 px-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 no-print">
                <div className="flex items-center gap-4 tabular-nums">
                  <span>{estimatedPages} {estimatedPages === 1 ? 'page' : 'pages'}</span>
                  <span>{liveWordCount} words</span>
                  <span>{liveCharCount} characters</span>
                  <span>~{readingMinutes} min read</span>
                  <span>{pageSize.toUpperCase()} · {orientation} · {columnsCount} col</span>
                </div>
                <div className="flex items-center gap-2">
                  <input type="range" aria-label="Document zoom" min={75} max={150} step={5} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-20 accent-[#185ABD]" />
                  <span className="tabular-nums font-semibold w-9 text-right">{zoom}%</span>
                </div>
              </footer>
            )}
          </>
        )}
      </div>

      {/* Document Comparison Modal */}
      {compareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#185ABD]" />
                <h3 className="font-display text-sm font-bold">Compare Documents</h3>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={compareTarget?.id || ''}
                  onChange={(e) => setCompareDocId(e.target.value)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
                >
                  {docs.filter((d) => d.id !== activeId).map((d) => (
                    <option key={d.id} value={d.id}>{d.title}</option>
                  ))}
                </select>
                <button type="button" onClick={() => setCompareOpen(false)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#11151F] space-y-2">
                <div className="font-semibold text-[#185ABD]">Current: {title} ({liveWordCount} words)</div>
                <div className="whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300">{plainText || '(Empty)'}</div>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#11151F] space-y-2">
                <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Compared: {compareTarget ? `${compareTarget.title} (${compareTarget.word_count} words)` : 'No other document available'}
                </div>
                <div className="whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300">
                  {compareTarget ? compareTarget.content_html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : 'Create another document to compare side by side.'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <SharedFilePickerModal
        open={sharedPickerOpen}
        onClose={() => setSharedPickerOpen(false)}
        title="Insert Content or Asset from Workspace"
        onPick={(item) => {
          if (item.app === 'drive' && item.mime_type?.startsWith('image/')) {
            editor?.chain().focus().setImage({ src: `/api/drive/${item.id}/download` }).run();
          } else {
            editor
              ?.chain()
              .focus()
              .insertContent(`<blockquote><strong>${item.title}</strong> (${item.subtitle})<br/>${item.content_preview || ''}</blockquote>`)
              .run();
          }
        }}
      />
    </div>
  );
}
