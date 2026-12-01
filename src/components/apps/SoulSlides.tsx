import React, { useEffect, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Plus,
  Copy,
  Trash2,
  Play,
  Square,
  Type,
  Image as ImageIcon,
  Download,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Presentation,
  X,
  Bold,
  Layers,
  StickyNote,
  LayoutGrid,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface SlideElement {
  id: string;
  type: 'text' | 'shape' | 'image';
  shape?: 'rect' | 'circle';
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  fontSize?: number;
  color?: string;
  fill?: string;
  bold?: boolean;
  src?: string;
}

interface Slide {
  id: string;
  layout: 'title' | 'content' | 'two_column' | 'blank';
  background: string;
  transition: 'none' | 'fade' | 'slide';
  notes: string;
  elements: SlideElement[];
}

interface Deck {
  id: string;
  title: string;
  theme: string;
  slides: Slide[];
}

const THEME_BACKGROUNDS: Record<string, string> = {
  cobalt: '#0f172a',
  slate: '#1e293b',
  ocean: '#0c4a6e',
  light: '#ffffff',
  carbon: '#18181b',
};

type RibbonTab = 'home' | 'insert' | 'design' | 'present';

export function SoulSlides({ initialDeckId }: { initialDeckId?: string }) {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [activeId, setActiveId] = useState('');
  const [title, setTitle] = useState('');
  const [theme, setTheme] = useState('cobalt');
  const [slides, setSlides] = useState<Slide[]>([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [presenting, setPresenting] = useState(false);
  const [showPresenterNotes, setShowPresenterNotes] = useState(true);
  const [transitionTick, setTransitionTick] = useState(0);
  const [gridOverview, setGridOverview] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    apiFetch<{ presentations: Deck[] }>('/api/slides').then((res) => {
      setDecks(res.presentations);
      const target =
        (initialDeckId && res.presentations.find((d) => d.id === initialDeckId)) ||
        res.presentations[0];
      if (target) openDeck(target);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDeckId]);

  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
        setTransitionTick((t) => t + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideIdx((i) => Math.max(0, i - 1));
        setTransitionTick((t) => t + 1);
      } else if (e.key === 'Escape') {
        setPresenting(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, slides.length]);

  const openDeck = (deck: Deck) => {
    setActiveId(deck.id);
    setTitle(deck.title);
    setTheme(deck.theme || 'cobalt');
    setSlides(deck.slides || []);
    setSlideIdx(0);
    setSelectedElId(null);
  };

  const persist = async (nextTitle: string, nextTheme: string, nextSlides: Slide[]) => {
    if (!activeId) return;
    const res = await apiFetch<{ presentation: Deck }>(`/api/slides/${activeId}`, {
      method: 'PUT',
      body: JSON.stringify({ title: nextTitle, theme: nextTheme, slides: nextSlides }),
    });
    setDecks((prev) => prev.map((d) => (d.id === activeId ? res.presentation : d)));
  };

  const updateSlides = (nextSlides: Slide[], saveNow = true) => {
    setSlides(nextSlides);
    if (saveNow) persist(title, theme, nextSlides);
  };

  const handleCreateDeck = async (preset?: 'blank' | 'pitch' | 'review') => {
    const presetSlides: Slide[] | undefined =
      preset === 'pitch'
        ? [
            {
              id: crypto.randomUUID(),
              layout: 'title',
              background: '#0f172a',
              transition: 'fade',
              notes: 'Introduce the vision and target market.',
              elements: [
                { id: crypto.randomUUID(), type: 'text', x: 80, y: 150, w: 800, h: 80, text: 'Product Strategy Pitch', fontSize: 40, color: '#ffffff', bold: true },
                { id: crypto.randomUUID(), type: 'text', x: 80, y: 245, w: 680, h: 48, text: 'Vision, Traction & Execution Plan', fontSize: 20, color: '#93c5fd' },
              ],
            },
            {
              id: crypto.randomUUID(),
              layout: 'two_column',
              background: '#0f172a',
              transition: 'slide',
              notes: 'Highlight key customer pain points and solution.',
              elements: [
                { id: crypto.randomUUID(), type: 'text', x: 70, y: 55, w: 820, h: 56, text: 'Problem & Opportunity', fontSize: 30, color: '#ffffff', bold: true },
                { id: crypto.randomUUID(), type: 'text', x: 70, y: 135, w: 390, h: 260, text: 'Challenge\n• Fragmented tools\n• Manual reporting overhead', fontSize: 18, color: '#cbd5e1' },
                { id: crypto.randomUUID(), type: 'text', x: 500, y: 135, w: 390, h: 260, text: 'Solution\n• Unified SOUL Workspace\n• Integrated AI & automation', fontSize: 18, color: '#cbd5e1' },
              ],
            },
          ]
        : preset === 'review'
        ? [
            {
              id: crypto.randomUUID(),
              layout: 'content',
              background: '#0c4a6e',
              transition: 'fade',
              notes: 'Walk through quarterly metrics.',
              elements: [
                { id: crypto.randomUUID(), type: 'text', x: 70, y: 55, w: 820, h: 56, text: 'Quarterly Operations Review', fontSize: 32, color: '#ffffff', bold: true },
                { id: crypto.randomUUID(), type: 'shape', shape: 'rect', x: 70, y: 145, w: 240, h: 130, fill: '#0284c7', text: '+38% Velocity', color: '#ffffff', fontSize: 22, bold: true },
                { id: crypto.randomUUID(), type: 'shape', shape: 'rect', x: 350, y: 145, w: 240, h: 130, fill: '#059669', text: '99.95% Uptime', color: '#ffffff', fontSize: 22, bold: true },
                { id: crypto.randomUUID(), type: 'shape', shape: 'rect', x: 630, y: 145, w: 240, h: 130, fill: '#4f46e5', text: '14 Launches', color: '#ffffff', fontSize: 22, bold: true },
              ],
            },
          ]
        : undefined;

    const titleMap = { blank: 'Untitled Presentation', pitch: 'Strategy Pitch Deck', review: 'Quarterly Review' };
    const res = await apiFetch<{ presentation: Deck }>('/api/slides', {
      method: 'POST',
      body: JSON.stringify({
        title: titleMap[preset || 'blank'],
        slides: presetSlides,
      }),
    });
    setDecks((prev) => [res.presentation, ...prev]);
    openDeck(res.presentation);
  };

  const handleDeleteDeck = async (id: string) => {
    await apiFetch(`/api/slides/${id}`, { method: 'DELETE' });
    const next = decks.filter((d) => d.id !== id);
    setDecks(next);
    if (activeId === id) {
      if (next[0]) openDeck(next[0]);
      else {
        setActiveId('');
        setSlides([]);
      }
    }
  };

  const currentSlide = slides[slideIdx];
  const selectedEl = currentSlide?.elements.find((e) => e.id === selectedElId);

  const addSlide = (layout: Slide['layout'] = 'content') => {
    const bg = THEME_BACKGROUNDS[theme] || '#0f172a';
    const isLight = bg === '#ffffff';
    const textColor = isLight ? '#0f172a' : '#ffffff';
    const subColor = isLight ? '#475569' : '#cbd5e1';

    let elements: SlideElement[] = [];
    if (layout === 'title') {
      elements = [
        { id: crypto.randomUUID(), type: 'text', x: 80, y: 170, w: 800, h: 80, text: 'Presentation Title', fontSize: 40, color: textColor, bold: true },
        { id: crypto.randomUUID(), type: 'text', x: 80, y: 260, w: 680, h: 48, text: 'Subtitle or speaker name', fontSize: 20, color: subColor },
      ];
    } else if (layout === 'content') {
      elements = [
        { id: crypto.randomUUID(), type: 'text', x: 70, y: 55, w: 820, h: 56, text: 'Slide Title', fontSize: 30, color: textColor, bold: true },
        { id: crypto.randomUUID(), type: 'text', x: 70, y: 135, w: 820, h: 260, text: '• Key objective or strategic milestone\n• Quantified performance highlight\n• Next execution step', fontSize: 18, color: subColor },
      ];
    } else if (layout === 'two_column') {
      elements = [
        { id: crypto.randomUUID(), type: 'text', x: 70, y: 55, w: 820, h: 56, text: 'Comparison Overview', fontSize: 30, color: textColor, bold: true },
        { id: crypto.randomUUID(), type: 'text', x: 70, y: 135, w: 390, h: 280, text: 'Column A\n• Current baseline metrics\n• Operational constraints', fontSize: 17, color: subColor },
        { id: crypto.randomUUID(), type: 'text', x: 500, y: 135, w: 390, h: 280, text: 'Column B\n• Target future architecture\n• Projected efficiency gain', fontSize: 17, color: subColor },
      ];
    }

    const newSlide: Slide = {
      id: crypto.randomUUID(),
      layout,
      background: bg,
      transition: 'fade',
      notes: '',
      elements,
    };
    const next = [...slides, newSlide];
    updateSlides(next);
    setSlideIdx(next.length - 1);
  };

  const duplicateSlide = () => {
    if (!currentSlide) return;
    const copy: Slide = {
      ...currentSlide,
      id: crypto.randomUUID(),
      elements: currentSlide.elements.map((el) => ({ ...el, id: crypto.randomUUID() })),
    };
    const next = [...slides];
    next.splice(slideIdx + 1, 0, copy);
    updateSlides(next);
    setSlideIdx(slideIdx + 1);
  };

  const deleteSlide = () => {
    if (slides.length <= 1) return;
    const next = slides.filter((_, i) => i !== slideIdx);
    updateSlides(next);
    setSlideIdx(Math.max(0, slideIdx - 1));
  };

  const moveSlide = (dir: -1 | 1) => {
    const target = slideIdx + dir;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    const [removed] = next.splice(slideIdx, 1);
    next.splice(target, 0, removed);
    updateSlides(next);
    setSlideIdx(target);
  };

  const addElement = (type: SlideElement['type'], shape: 'rect' | 'circle' = 'rect') => {
    if (!currentSlide) return;
    const isLight = currentSlide.background === '#ffffff';
    const el: SlideElement =
      type === 'text'
        ? { id: crypto.randomUUID(), type: 'text', x: 100, y: 120, w: 380, h: 64, text: 'Editable Text Block', fontSize: 20, color: isLight ? '#0f172a' : '#ffffff' }
        : type === 'shape'
        ? { id: crypto.randomUUID(), type: 'shape', shape, x: 180, y: 160, w: shape === 'circle' ? 140 : 220, h: shape === 'circle' ? 140 : 120, fill: '#0078D4', text: shape === 'circle' ? '' : 'Callout', color: '#ffffff', fontSize: 16, bold: true }
        : { id: crypto.randomUUID(), type: 'image', x: 180, y: 130, w: 320, h: 190, src: '/src/assets/images/soul_workspace_backdrop_1796019923307.jpg' };
    const next = slides.map((s, i) =>
      i === slideIdx ? { ...s, elements: [...s.elements, el] } : s
    );
    updateSlides(next);
    setSelectedElId(el.id);
  };

  const updateSelectedEl = (patch: Partial<SlideElement>, saveNow = true) => {
    if (!selectedElId) return;
    const next = slides.map((s, i) =>
      i === slideIdx
        ? {
            ...s,
            elements: s.elements.map((el) => (el.id === selectedElId ? { ...el, ...patch } : el)),
          }
        : s
    );
    updateSlides(next, saveNow);
  };

  const reorderSelectedEl = (dir: 'front' | 'back') => {
    if (!currentSlide || !selectedElId) return;
    const el = currentSlide.elements.find((e) => e.id === selectedElId);
    if (!el) return;
    const rest = currentSlide.elements.filter((e) => e.id !== selectedElId);
    const ordered = dir === 'front' ? [...rest, el] : [el, ...rest];
    updateSlides(slides.map((s, i) => (i === slideIdx ? { ...s, elements: ordered } : s)));
  };

  const handleElementPointerDown = (e: React.PointerEvent, el: SlideElement) => {
    e.stopPropagation();
    setSelectedElId(el.id);
    dragStateRef.current = {
      id: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
    };

    const onMove = (moveEvt: PointerEvent) => {
      const drag = dragStateRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) return;
      const rect = stage.getBoundingClientRect();
      const scaleX = 960 / rect.width;
      const scaleY = 540 / rect.height;
      const nextX = Math.max(0, Math.min(920, Math.round(drag.origX + (moveEvt.clientX - drag.startClientX) * scaleX)));
      const nextY = Math.max(0, Math.min(500, Math.round(drag.origY + (moveEvt.clientY - drag.startClientY) * scaleY)));
      setSlides((prev) =>
        prev.map((s, i) =>
          i === slideIdx
            ? { ...s, elements: s.elements.map((item) => (item.id === drag.id ? { ...item, x: nextX, y: nextY } : item)) }
            : s
        )
      );
    };

    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setSlides((latest) => {
        persist(title, theme, latest);
        return latest;
      });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const exportPdf = () => {
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [960, 540] });
    slides.forEach((s, idx) => {
      if (idx > 0) pdf.addPage([960, 540], 'landscape');
      pdf.setFillColor(s.background || '#0f172a');
      pdf.rect(0, 0, 960, 540, 'F');
      s.elements.forEach((el) => {
        if (el.type === 'shape') {
          pdf.setFillColor(el.fill || '#0078D4');
          pdf.rect(el.x, el.y, el.w, el.h, 'F');
        }
        if (el.text) {
          pdf.setTextColor(el.color || '#ffffff');
          pdf.setFontSize(el.fontSize || 16);
          pdf.text(el.text, el.x + 6, el.y + 24, { maxWidth: el.w - 12 });
        }
      });
    });
    pdf.save(`${title || 'presentation'}.pdf`);
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Decks & Slide Sorter */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col shrink-0">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded bg-[#C43E1C] text-white flex items-center justify-center">
              <Presentation className="w-3 h-3" />
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Decks
            </span>
          </div>
          <button type="button" onClick={() => handleCreateDeck('blank')} className="px-2.5 py-1 rounded bg-[#C43E1C] hover:bg-[#A63315] text-white text-xs font-medium flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </div>

        <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800">
          {decks.map((d) => (
            <div key={d.id} className={`px-3 py-2 flex items-center justify-between ${activeId === d.id ? 'bg-orange-50/90 dark:bg-orange-950/35 ring-1 ring-inset ring-orange-500/25' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
              <button type="button" onClick={() => openDeck(d)} className="flex items-center gap-2 text-xs font-semibold truncate flex-1 text-left">
                <Presentation className="w-3.5 h-3.5 text-[#C43E1C] dark:text-orange-400 shrink-0" />
                <span className="truncate">{d.title}</span>
              </button>
              <button type="button" aria-label={`Delete ${d.title}`} onClick={() => handleDeleteDeck(d.id)} className="text-slate-400 hover:text-red-500">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Slide Thumbnails */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Slides ({slides.length})</span>
            <button type="button" onClick={() => addSlide('content')} className="text-[#C43E1C] dark:text-orange-400 font-medium hover:underline">
              + Slide
            </button>
          </div>
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => { setSlideIdx(idx); setSelectedElId(null); }}
              className={`w-full text-left rounded-lg border p-2 transition-all ${
                idx === slideIdx ? 'border-[#C43E1C] ring-2 ring-[#C43E1C]/20' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
                <span>{idx + 1}</span>
                <span>{s.transition}</span>
              </div>
              <div
                className="h-16 rounded overflow-hidden px-2 py-1.5 text-[10px] truncate border border-slate-200/20"
                style={{ backgroundColor: s.background, color: s.background === '#ffffff' ? '#0f172a' : '#ffffff' }}
              >
                {s.elements[0]?.text || 'Blank slide'}
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Canvas & Inspector */}
      <div className="flex-1 flex flex-col min-w-0">
        {!activeId || !currentSlide ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
            <div className="w-12 h-12 rounded-xl bg-[#C43E1C] text-white flex items-center justify-center">
              <Presentation className="w-6 h-6" />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => handleCreateDeck('blank')} className="px-4 py-2 rounded-lg bg-[#C43E1C] text-white text-xs font-medium">
                Blank Presentation
              </button>
              <button type="button" onClick={() => handleCreateDeck('pitch')} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821] text-xs font-medium">
                Pitch Deck Template
              </button>
              <button type="button" onClick={() => handleCreateDeck('review')} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821] text-xs font-medium">
                Quarterly Review Template
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* PowerPoint Title & Quick Present Header */}
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-2 text-xs">
              <input
                type="text"
                aria-label="Presentation title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  persist(e.target.value, theme, slides);
                }}
                className="font-display font-semibold text-sm bg-transparent border-b border-transparent focus:border-[#C43E1C] focus:outline-none px-1"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGridOverview((v) => !v)}
                  className={`px-2.5 py-1 rounded border flex items-center gap-1 ${gridOverview ? 'border-[#C43E1C] text-[#C43E1C]' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" /> Grid
                </button>
                <button type="button" onClick={exportPdf} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" /> PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTransitionTick((t) => t + 1);
                    setPresenting(true);
                  }}
                  className="px-3 py-1 rounded bg-[#C43E1C] hover:bg-[#A63315] text-white font-medium flex items-center gap-1"
                >
                  <Play className="w-3.5 h-3.5" /> Present
                </button>
              </div>
            </div>

            {/* PowerPoint Tabbed Ribbon */}
            <div className="border-b border-slate-200 dark:border-slate-800 bg-[#F8F9FA] dark:bg-[#171C26]">
              <div className="px-4 pt-1 flex items-center gap-1 border-b border-slate-200/80 dark:border-slate-800 text-xs">
                {(
                  [
                    { id: 'home', label: 'Home' },
                    { id: 'insert', label: 'Insert' },
                    { id: 'design', label: 'Design & Transitions' },
                    { id: 'present', label: 'Slide Show' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRibbonTab(t.id)}
                    className={`px-3 py-1.5 font-medium rounded-t-md border-b-2 transition-colors whitespace-nowrap ${
                      ribbonTab === t.id
                        ? 'bg-white dark:bg-[#1E2432] border-[#C43E1C] text-[#C43E1C] dark:text-orange-400'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="px-4 py-2 bg-white dark:bg-[#1E2432] flex flex-wrap items-center gap-1.5 text-xs">
                {ribbonTab === 'home' && (
                  <>
                    <button type="button" onClick={() => addSlide('title')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Title Slide</button>
                    <button type="button" onClick={() => addSlide('content')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Content Slide</button>
                    <button type="button" onClick={() => addSlide('two_column')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Two Columns</button>
                    <button type="button" onClick={() => addSlide('blank')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Blank</button>
                    <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                    <button type="button" onClick={duplicateSlide} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Duplicate slide"><Copy className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => moveSlide(-1)} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Move slide up"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => moveSlide(1)} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Move slide down"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={deleteSlide} className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-500" aria-label="Delete slide"><Trash2 className="w-3.5 h-3.5" /></button>
                  </>
                )}

                {ribbonTab === 'insert' && (
                  <>
                    <button type="button" onClick={() => addElement('text')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><Type className="w-3.5 h-3.5 text-[#C43E1C]" /> Text Box</button>
                    <button type="button" onClick={() => addElement('shape', 'rect')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><Square className="w-3.5 h-3.5 text-[#0078D4]" /> Rectangle</button>
                    <button type="button" onClick={() => addElement('shape', 'circle')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">Circle</button>
                    <button type="button" onClick={() => addElement('image')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> Picture</button>
                    <button
                      type="button"
                      onClick={() => {
                        const kpi: SlideElement = { id: crypto.randomUUID(), type: 'shape', shape: 'rect', x: 120, y: 150, w: 230, h: 120, fill: '#059669', text: '+42% YoY Growth', color: '#ffffff', fontSize: 20, bold: true };
                        updateSlides(slides.map((s, i) => (i === slideIdx ? { ...s, elements: [...s.elements, kpi] } : s)));
                        setSelectedElId(kpi.id);
                      }}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      + KPI Card
                    </button>
                  </>
                )}

                {ribbonTab === 'design' && (
                  <>
                    <label className="flex items-center gap-1.5">
                      <span className="text-slate-500">Slide Theme:</span>
                      <select
                        aria-label="Presentation theme"
                        value={theme}
                        onChange={(e) => {
                          setTheme(e.target.value);
                          const bg = THEME_BACKGROUNDS[e.target.value] || '#0f172a';
                          const next = slides.map((s, i) => (i === slideIdx ? { ...s, background: bg } : s));
                          setSlides(next);
                          persist(title, e.target.value, next);
                        }}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                      >
                        <option value="cobalt">Cobalt Dark</option>
                        <option value="slate">Slate Executive</option>
                        <option value="ocean">Ocean Blue</option>
                        <option value="light">Clean White</option>
                        <option value="carbon">Carbon Noir</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span className="text-slate-500">Transition:</span>
                      <select
                        aria-label="Slide transition"
                        value={currentSlide.transition || 'fade'}
                        onChange={(e) => {
                          const tr = e.target.value as Slide['transition'];
                          updateSlides(slides.map((s, i) => (i === slideIdx ? { ...s, transition: tr } : s)));
                        }}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                      >
                        <option value="none">None</option>
                        <option value="fade">Fade</option>
                        <option value="slide">Slide</option>
                      </select>
                    </label>
                  </>
                )}

                {ribbonTab === 'present' && (
                  <>
                    <button type="button" onClick={() => setPresenting(true)} className="px-3 py-1 rounded bg-[#C43E1C] text-white font-medium flex items-center gap-1">
                      <Play className="w-3.5 h-3.5" /> Start From Current Slide
                    </button>
                    <button type="button" onClick={() => { setSlideIdx(0); setPresenting(true); }} className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                      Start From Beginning
                    </button>
                    <label className="flex items-center gap-1.5 ml-2 cursor-pointer">
                      <input type="checkbox" checked={showPresenterNotes} onChange={(e) => setShowPresenterNotes(e.target.checked)} />
                      <span>Show Speaker Notes in Presenter Mode</span>
                    </label>
                  </>
                )}
              </div>
            </div>

            {/* Slide Stage + Element Inspector */}
            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
              {gridOverview ? (
                <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 content-start">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => { setSlideIdx(idx); setGridOverview(false); }}
                      className={`text-left rounded-xl border p-3 space-y-2 transition ${idx === slideIdx ? 'border-[#C43E1C] ring-2 ring-[#C43E1C]/20' : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'}`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                        <span>Slide {idx + 1}</span>
                        <span>{s.elements.length} elements</span>
                      </div>
                      <div
                        className="aspect-video rounded-lg p-4 overflow-hidden text-xs font-semibold"
                        style={{ backgroundColor: s.background, color: s.background === '#ffffff' ? '#0f172a' : '#ffffff' }}
                      >
                        {s.elements[0]?.text || 'Blank Slide'}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
              <div className="flex-1 overflow-auto p-6 flex flex-col items-center justify-center gap-4">
                <div
                  ref={stageRef}
                  onClick={() => setSelectedElId(null)}
                  className="relative w-full max-w-[880px] aspect-video rounded-xl shadow-lg border border-slate-300 dark:border-slate-700 overflow-hidden"
                  style={{ backgroundColor: currentSlide.background }}
                >
                  {currentSlide.elements.map((el) => {
                    const selected = el.id === selectedElId;
                    return (
                      <div
                        key={el.id}
                        onPointerDown={(e) => handleElementPointerDown(e, el)}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          left: `${(el.x / 960) * 100}%`,
                          top: `${(el.y / 540) * 100}%`,
                          width: `${(el.w / 960) * 100}%`,
                          height: `${(el.h / 540) * 100}%`,
                          backgroundColor: el.type === 'shape' ? el.fill : 'transparent',
                          color: el.color,
                          fontSize: el.fontSize ? `${el.fontSize}px` : undefined,
                          borderRadius: el.type === 'shape' && el.shape === 'circle' ? '9999px' : '6px',
                        }}
                        className={`absolute p-2 cursor-move select-none flex ${
                          el.type === 'shape' ? 'items-center justify-center text-center overflow-hidden' : 'leading-snug'
                        } ${selected ? 'ring-2 ring-[#C43E1C] ring-offset-1' : 'hover:ring-1 hover:ring-white/40'} ${el.bold ? 'font-bold' : ''}`}
                      >
                        {el.type === 'image' ? (
                          <img src={el.src} alt="Slide asset" referrerPolicy="no-referrer" className="w-full h-full object-cover rounded pointer-events-none" />
                        ) : (
                          <div className="whitespace-pre-wrap">{el.text}</div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Speaker Notes */}
                <div className="w-full max-w-[880px]">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-1">
                    <StickyNote className="w-3.5 h-3.5" /> Speaker Notes (Drag elements directly on canvas above)
                  </label>
                  <textarea
                    rows={2}
                    value={currentSlide.notes}
                    onChange={(e) => {
                      const next = slides.map((s, i) => (i === slideIdx ? { ...s, notes: e.target.value } : s));
                      updateSlides(next);
                    }}
                    placeholder="Add presenter notes for this slide..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] text-xs"
                  />
                </div>
              </div>
              )}

              {selectedEl && (
                <div className="w-full lg:w-68 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-3 text-xs overflow-y-auto shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold">Element Inspector</span>
                    <button type="button" onClick={() => setSelectedElId(null)} className="text-slate-400 hover:text-slate-700"><X className="w-3.5 h-3.5" /></button>
                  </div>
                  {selectedEl.type !== 'image' && (
                    <>
                      <div>
                        <label className="block text-slate-500 mb-1">Text Content</label>
                        <textarea
                          rows={3}
                          value={selectedEl.text || ''}
                          onChange={(e) => updateSelectedEl({ text: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="flex-1">
                          Font Size
                          <input type="number" min={10} max={72} value={selectedEl.fontSize || 18} onChange={(e) => updateSelectedEl({ fontSize: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                        </label>
                        <button
                          type="button"
                          onClick={() => updateSelectedEl({ bold: !selectedEl.bold })}
                          className={`mt-4 p-2 rounded border ${selectedEl.bold ? 'bg-[#C43E1C] text-white border-[#C43E1C]' : 'border-slate-300 dark:border-slate-700'}`}
                          aria-label="Toggle bold text"
                        >
                          <Bold className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5">
                          Text
                          <input type="color" value={selectedEl.color || '#ffffff'} onChange={(e) => updateSelectedEl({ color: e.target.value })} className="w-6 h-6" />
                        </label>
                        {selectedEl.type === 'shape' && (
                          <label className="flex items-center gap-1.5">
                            Fill
                            <input type="color" value={selectedEl.fill || '#0078D4'} onChange={(e) => updateSelectedEl({ fill: e.target.value })} className="w-6 h-6" />
                          </label>
                        )}
                      </div>
                    </>
                  )}
                  {selectedEl.type === 'shape' && (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => updateSelectedEl({ shape: 'rect' })} className={`flex-1 py-1 rounded border ${selectedEl.shape !== 'circle' ? 'bg-[#C43E1C] text-white border-[#C43E1C]' : 'border-slate-300 dark:border-slate-700'}`}>Rectangle</button>
                      <button type="button" onClick={() => updateSelectedEl({ shape: 'circle' })} className={`flex-1 py-1 rounded border ${selectedEl.shape === 'circle' ? 'bg-[#C43E1C] text-white border-[#C43E1C]' : 'border-slate-300 dark:border-slate-700'}`}>Circle</button>
                    </div>
                  )}
                  {selectedEl.type === 'image' && (
                    <div>
                      <label className="block text-slate-500 mb-1">Image URL</label>
                      <input
                        type="text"
                        value={selectedEl.src || ''}
                        onChange={(e) => updateSelectedEl({ src: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <label>
                      X
                      <input type="number" value={selectedEl.x} onChange={(e) => updateSelectedEl({ x: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                    </label>
                    <label>
                      Y
                      <input type="number" value={selectedEl.y} onChange={(e) => updateSelectedEl({ y: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                    </label>
                    <label>
                      Width
                      <input type="number" min={40} value={selectedEl.w} onChange={(e) => updateSelectedEl({ w: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                    </label>
                    <label>
                      Height
                      <input type="number" min={30} value={selectedEl.h} onChange={(e) => updateSelectedEl({ h: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                    </label>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => reorderSelectedEl('front')} className="flex-1 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1">
                      <Layers className="w-3 h-3" /> Front
                    </button>
                    <button type="button" onClick={() => reorderSelectedEl('back')} className="flex-1 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1">
                      <Layers className="w-3 h-3" /> Back
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = slides.map((s, i) =>
                        i === slideIdx ? { ...s, elements: s.elements.filter((el) => el.id !== selectedElId) } : s
                      );
                      updateSlides(next);
                      setSelectedElId(null);
                    }}
                    className="w-full py-1.5 rounded bg-red-600/10 text-red-600 dark:text-red-400 font-medium"
                  >
                    Remove Element
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Fullscreen Presentation Mode */}
      {presenting && currentSlide && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-4 gap-3">
          <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => { setSlideIdx((i) => Math.max(0, i - 1)); setTransitionTick((t) => t + 1); }}
              className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-xs text-white tabular-nums">{slideIdx + 1} / {slides.length}</span>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => { setSlideIdx((i) => Math.min(slides.length - 1, i + 1)); setTransitionTick((t) => t + 1); }}
              className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Exit presentation"
              onClick={() => setPresenting(false)}
              className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            key={`${currentSlide.id}-${transitionTick}`}
            className="relative w-full max-w-6xl aspect-video rounded-xl overflow-hidden transition-all duration-300"
            style={{ backgroundColor: currentSlide.background }}
          >
            {currentSlide.elements.map((el) => (
              <div
                key={el.id}
                style={{
                  left: `${(el.x / 960) * 100}%`,
                  top: `${(el.y / 540) * 100}%`,
                  width: `${(el.w / 960) * 100}%`,
                  height: `${(el.h / 540) * 100}%`,
                  backgroundColor: el.type === 'shape' ? el.fill : 'transparent',
                  color: el.color,
                  fontSize: el.fontSize ? `${el.fontSize}px` : undefined,
                  borderRadius: el.type === 'shape' && el.shape === 'circle' ? '9999px' : '6px',
                }}
                className={`absolute p-2 flex ${el.type === 'shape' ? 'items-center justify-center text-center' : ''} ${el.bold ? 'font-bold' : ''}`}
              >
                {el.type === 'image' ? (
                  <img src={el.src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover rounded" />
                ) : (
                  <div className="whitespace-pre-wrap">{el.text}</div>
                )}
              </div>
            ))}
          </div>

          {showPresenterNotes && currentSlide.notes && (
            <div className="w-full max-w-6xl rounded-lg bg-white/10 text-slate-200 px-4 py-2 text-xs">
              <strong>Speaker Notes:</strong> {currentSlide.notes}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
