import React, { useEffect, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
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
  Table2,
  BarChart3,
  Sparkles,
  Home,
  AlignCenterHorizontal,
  AlignLeft,
  AlignRight,
  Group,
  Ungroup,
  Clock,
  Pause,
  RotateCcw,
  MonitorPlay,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { SoulAppLogo } from '../common/SoulAppLogo';

interface SlideElement {
  id: string;
  type: 'text' | 'shape' | 'image' | 'table' | 'chart';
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
  groupId?: string;
  animation?: 'none' | 'fade-in' | 'fly-in' | 'zoom';
  tableData?: string[][];
  chartData?: Array<{ label: string; value: number }>;
}

interface Slide {
  id: string;
  layout: 'title' | 'content' | 'two_column' | 'blank';
  background: string;
  transition: 'none' | 'fade' | 'slide';
  notes: string;
  elements: SlideElement[];
}

interface MasterSlideConfig {
  footerText?: string;
  accentColor?: string;
  showSlideNumbers?: boolean;
}

interface Deck {
  id: string;
  title: string;
  theme: string;
  slides: Slide[];
  master?: MasterSlideConfig;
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
  const [master, setMaster] = useState<MasterSlideConfig>({ footerText: 'SOUL WORKSPACE', accentColor: '#C43E1C', showSlideNumbers: true });
  const [slideIdx, setSlideIdx] = useState(0);
  const [selectedElIds, setSelectedElIds] = useState<string[]>([]);
  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [showPortal, setShowPortal] = useState(!initialDeckId);
  const [presenting, setPresenting] = useState(false);
  const [presenterView, setPresenterView] = useState(false);
  const [showPresenterNotes, setShowPresenterNotes] = useState(true);
  const [transitionTick, setTransitionTick] = useState(0);
  const [gridOverview, setGridOverview] = useState(false);

  // Presenter timer
  const [timerSec, setTimerSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    ids: string[];
    startClientX: number;
    startClientY: number;
    origins: Record<string, { x: number; y: number }>;
  } | null>(null);
  const resizeStateRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    apiFetch<{ presentations: Deck[] }>('/api/slides').then((res) => {
      setDecks(res.presentations);
      const target =
        (initialDeckId && res.presentations.find((d) => d.id === initialDeckId)) ||
        res.presentations[0];
      if (target) openDeck(target, Boolean(initialDeckId));
      if (initialDeckId) setShowPortal(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDeckId]);

  useEffect(() => {
    if (!presenting && !presenterView) return;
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
        setPresenterView(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, presenterView, slides.length]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setTimerSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const openDeck = (deck: Deck, exitPortal = false) => {
    setActiveId(deck.id);
    setTitle(deck.title);
    setTheme(deck.theme || 'cobalt');
    setSlides(deck.slides || []);
    setMaster(deck.master || { footerText: 'SOUL WORKSPACE', accentColor: '#C43E1C', showSlideNumbers: true });
    setSlideIdx(0);
    setSelectedElIds([]);
    if (exitPortal) setShowPortal(false);
  };

  const persist = async (
    nextTitle: string,
    nextTheme: string,
    nextSlides: Slide[],
    nextMaster: MasterSlideConfig = master
  ) => {
    if (!activeId) return;
    const res = await apiFetch<{ presentation: Deck }>(`/api/slides/${activeId}`, {
      method: 'PUT',
      body: JSON.stringify({ title: nextTitle, theme: nextTheme, slides: nextSlides, master: nextMaster }),
    });
    setDecks((prev) => prev.map((d) => (d.id === activeId ? res.presentation : d)));
  };

  const updateSlides = (nextSlides: Slide[], saveNow = true) => {
    setSlides(nextSlides);
    if (saveNow) persist(title, theme, nextSlides);
  };

  const handleCreateDeck = async (preset?: 'blank' | 'pitch' | 'review' | 'launch') => {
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
                { id: crypto.randomUUID(), type: 'text', x: 80, y: 150, w: 800, h: 80, text: 'Product Strategy Pitch', fontSize: 40, color: '#ffffff', bold: true, animation: 'fade-in' },
                { id: crypto.randomUUID(), type: 'text', x: 80, y: 245, w: 680, h: 48, text: 'Vision, Traction & Execution Plan', fontSize: 20, color: '#93c5fd', animation: 'fly-in' },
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
                { id: crypto.randomUUID(), type: 'text', x: 70, y: 45, w: 820, h: 56, text: 'Quarterly Operations Review', fontSize: 32, color: '#ffffff', bold: true },
                { id: crypto.randomUUID(), type: 'shape', shape: 'rect', x: 70, y: 130, w: 240, h: 120, fill: '#0284c7', text: '+38% Velocity', color: '#ffffff', fontSize: 22, bold: true },
                { id: crypto.randomUUID(), type: 'chart', x: 350, y: 130, w: 540, h: 300, chartData: [{ label: 'Q1', value: 42 }, { label: 'Q2', value: 64 }, { label: 'Q3', value: 85 }, { label: 'Q4', value: 112 }], fill: '#38bdf8', color: '#ffffff' },
              ],
            },
          ]
        : preset === 'launch'
        ? [
            {
              id: crypto.randomUUID(),
              layout: 'content',
              background: '#18181b',
              transition: 'fade',
              notes: 'Outline launch readiness dates and owners.',
              elements: [
                { id: crypto.randomUUID(), type: 'text', x: 70, y: 50, w: 820, h: 54, text: 'Product Launch Readiness', fontSize: 32, color: '#ffffff', bold: true },
                { id: crypto.randomUUID(), type: 'table', x: 70, y: 135, w: 800, h: 260, tableData: [['Workstream', 'Owner', 'Status'], ['Core Engine', 'Platform', 'Complete'], ['Security Audit', 'SecOps', 'Verified'], ['Public Release', 'Launch Team', 'Scheduled']], color: '#ffffff', fill: '#27272a' },
              ],
            },
          ]
        : undefined;

    const titleMap = { blank: 'Untitled Presentation', pitch: 'Strategy Pitch Deck', review: 'Quarterly Review', launch: 'Product Launch Deck' };
    const res = await apiFetch<{ presentation: Deck }>('/api/slides', {
      method: 'POST',
      body: JSON.stringify({
        title: titleMap[preset || 'blank'],
        slides: presetSlides,
      }),
    });
    setDecks((prev) => [res.presentation, ...prev]);
    openDeck(res.presentation, true);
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
  const primaryId = selectedElIds[0] || null;
  const selectedEl = currentSlide?.elements.find((e) => e.id === primaryId);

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
    let el: SlideElement;
    if (type === 'text') {
      el = { id: crypto.randomUUID(), type: 'text', x: 100, y: 120, w: 380, h: 64, text: 'Editable Text Block', fontSize: 20, color: isLight ? '#0f172a' : '#ffffff' };
    } else if (type === 'shape') {
      el = { id: crypto.randomUUID(), type: 'shape', shape, x: 180, y: 160, w: shape === 'circle' ? 140 : 220, h: shape === 'circle' ? 140 : 120, fill: '#0078D4', text: shape === 'circle' ? '' : 'Callout', color: '#ffffff', fontSize: 16, bold: true };
    } else if (type === 'table') {
      el = {
        id: crypto.randomUUID(),
        type: 'table',
        x: 110,
        y: 130,
        w: 580,
        h: 220,
        tableData: [
          ['Metric', 'Q1', 'Q2'],
          ['Revenue', '$120K', '$165K'],
          ['Active Seats', '1,400', '2,150'],
        ],
        color: isLight ? '#0f172a' : '#ffffff',
        fill: isLight ? '#f8fafc' : '#1e293b',
      };
    } else if (type === 'chart') {
      el = {
        id: crypto.randomUUID(),
        type: 'chart',
        x: 160,
        y: 120,
        w: 520,
        h: 280,
        chartData: [
          { label: 'Q1', value: 45 },
          { label: 'Q2', value: 72 },
          { label: 'Q3', value: 94 },
          { label: 'Q4', value: 128 },
        ],
        fill: '#0078D4',
        color: isLight ? '#0f172a' : '#ffffff',
      };
    } else {
      el = { id: crypto.randomUUID(), type: 'image', x: 180, y: 130, w: 320, h: 190, src: '/src/assets/images/soul_workspace_backdrop_1796019923307.jpg' };
    }
    const next = slides.map((s, i) => (i === slideIdx ? { ...s, elements: [...s.elements, el] } : s));
    updateSlides(next);
    setSelectedElIds([el.id]);
  };

  const updateSelectedEl = (patch: Partial<SlideElement>, saveNow = true) => {
    if (!primaryId) return;
    const next = slides.map((s, i) =>
      i === slideIdx
        ? { ...s, elements: s.elements.map((el) => (el.id === primaryId ? { ...el, ...patch } : el)) }
        : s
    );
    updateSlides(next, saveNow);
  };

  const handleGroupSelected = (ungroup = false) => {
    if (!currentSlide || selectedElIds.length === 0) return;
    const groupId = ungroup ? undefined : crypto.randomUUID();
    const next = slides.map((s, i) =>
      i === slideIdx
        ? {
            ...s,
            elements: s.elements.map((el) => (selectedElIds.includes(el.id) ? { ...el, groupId } : el)),
          }
        : s
    );
    updateSlides(next);
  };

  const alignSelectedElements = (mode: 'left' | 'center' | 'right') => {
    if (!currentSlide || selectedElIds.length === 0) return;
    const next = slides.map((s, i) =>
      i === slideIdx
        ? {
            ...s,
            elements: s.elements.map((el) => {
              if (!selectedElIds.includes(el.id)) return el;
              if (mode === 'left') return { ...el, x: 60 };
              if (mode === 'center') return { ...el, x: Math.round((960 - el.w) / 2) };
              return { ...el, x: Math.max(0, 900 - el.w) };
            }),
          }
        : s
    );
    updateSlides(next);
  };

  const reorderSelectedEl = (dir: 'front' | 'back') => {
    if (!currentSlide || !primaryId) return;
    const el = currentSlide.elements.find((e) => e.id === primaryId);
    if (!el) return;
    const rest = currentSlide.elements.filter((e) => e.id !== primaryId);
    const ordered = dir === 'front' ? [...rest, el] : [el, ...rest];
    updateSlides(slides.map((s, i) => (i === slideIdx ? { ...s, elements: ordered } : s)));
  };

  const handleElementPointerDown = (e: React.PointerEvent, el: SlideElement) => {
    e.stopPropagation();
    let nextIds: string[];
    if (e.shiftKey) {
      nextIds = selectedElIds.includes(el.id)
        ? selectedElIds.filter((id) => id !== el.id)
        : [...selectedElIds, el.id];
      if (nextIds.length === 0) nextIds = [el.id];
    } else if (el.groupId && currentSlide) {
      nextIds = currentSlide.elements.filter((item) => item.groupId === el.groupId).map((item) => item.id);
    } else {
      nextIds = selectedElIds.includes(el.id) && selectedElIds.length > 1 ? selectedElIds : [el.id];
    }
    setSelectedElIds(nextIds);

    const origins: Record<string, { x: number; y: number }> = {};
    currentSlide?.elements.forEach((item) => {
      if (nextIds.includes(item.id)) origins[item.id] = { x: item.x, y: item.y };
    });

    dragStateRef.current = {
      ids: nextIds,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origins,
    };

    const onMove = (moveEvt: PointerEvent) => {
      const drag = dragStateRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) return;
      const rect = stage.getBoundingClientRect();
      const scaleX = 960 / rect.width;
      const scaleY = 540 / rect.height;
      const dx = (moveEvt.clientX - drag.startClientX) * scaleX;
      const dy = (moveEvt.clientY - drag.startClientY) * scaleY;
      setSlides((prev) =>
        prev.map((s, i) =>
          i === slideIdx
            ? {
                ...s,
                elements: s.elements.map((item) => {
                  const orig = drag.origins[item.id];
                  if (!orig) return item;
                  return {
                    ...item,
                    x: Math.max(0, Math.min(920, Math.round(orig.x + dx))),
                    y: Math.max(0, Math.min(500, Math.round(orig.y + dy))),
                  };
                }),
              }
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

  const handleResizePointerDown = (e: React.PointerEvent, el: SlideElement) => {
    e.stopPropagation();
    resizeStateRef.current = {
      id: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origW: el.w,
      origH: el.h,
    };

    const onMove = (moveEvt: PointerEvent) => {
      const rs = resizeStateRef.current;
      const stage = stageRef.current;
      if (!rs || !stage) return;
      const rect = stage.getBoundingClientRect();
      const scaleX = 960 / rect.width;
      const scaleY = 540 / rect.height;
      const nextW = Math.max(50, Math.round(rs.origW + (moveEvt.clientX - rs.startClientX) * scaleX));
      const nextH = Math.max(36, Math.round(rs.origH + (moveEvt.clientY - rs.startClientY) * scaleY));
      setSlides((prev) =>
        prev.map((s, i) =>
          i === slideIdx
            ? { ...s, elements: s.elements.map((item) => (item.id === rs.id ? { ...item, w: nextW, h: nextH } : item)) }
            : s
        )
      );
    };

    const onUp = () => {
      resizeStateRef.current = null;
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

  const exportPptx = async () => {
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    pptx.title = title || 'SOUL Presentation';

    slides.forEach((s, idx) => {
      const slide = pptx.addSlide();
      const bgHex = (s.background || '#0f172a').replace('#', '');
      slide.background = { color: bgHex };
      if (s.notes) slide.addNotes(s.notes);

      s.elements.forEach((el) => {
        const xIn = (el.x / 960) * 10;
        const yIn = (el.y / 540) * 5.625;
        const wIn = (el.w / 960) * 10;
        const hIn = (el.h / 540) * 5.625;
        const colorHex = (el.color || '#ffffff').replace('#', '');

        if (el.type === 'text') {
          slide.addText(el.text || '', {
            x: xIn,
            y: yIn,
            w: wIn,
            h: hIn,
            fontSize: Math.max(10, Math.round((el.fontSize || 18) * 0.72)),
            color: colorHex,
            bold: Boolean(el.bold),
            valign: 'top',
          });
        } else if (el.type === 'shape') {
          const fillHex = (el.fill || '#0078D4').replace('#', '');
          slide.addShape(
            el.shape === 'circle' ? pptx.ShapeType.ellipse : pptx.ShapeType.roundRect,
            { x: xIn, y: yIn, w: wIn, h: hIn, fill: { color: fillHex } }
          );
          if (el.text) {
            slide.addText(el.text, {
              x: xIn,
              y: yIn,
              w: wIn,
              h: hIn,
              fontSize: Math.max(10, Math.round((el.fontSize || 16) * 0.72)),
              color: colorHex,
              bold: Boolean(el.bold),
              align: 'center',
              valign: 'middle',
            });
          }
        } else if (el.type === 'table' && el.tableData) {
          const rows = el.tableData.map((r) => r.map((c) => ({ text: c, options: { color: colorHex, fill: { color: (el.fill || '#1e293b').replace('#', '') } } })));
          slide.addTable(rows, { x: xIn, y: yIn, w: wIn, fontSize: 12 });
        } else if (el.type === 'chart' && el.chartData) {
          slide.addChart(
            pptx.ChartType.bar,
            [{ name: 'Series', labels: el.chartData.map((d) => d.label), values: el.chartData.map((d) => d.value) }],
            { x: xIn, y: yIn, w: wIn, h: hIn, chartColors: [(el.fill || '#0078D4').replace('#', '')] }
          );
        }
      });

      if (master.footerText || master.showSlideNumbers) {
        slide.addText(`${master.footerText || ''}${master.showSlideNumbers ? `  ·  ${idx + 1}` : ''}`, {
          x: 0.4,
          y: 5.2,
          w: 9.2,
          h: 0.3,
          fontSize: 9,
          color: s.background === '#ffffff' ? '64748b' : '94a3b8',
          align: 'right',
        });
      }
    });

    await pptx.writeFile({ fileName: `${title || 'presentation'}.pptx` });
  };

  const renderSlideElementBody = (el: SlideElement, isLightBg: boolean) => {
    if (el.type === 'image') {
      return <img src={el.src} alt="Slide asset" referrerPolicy="no-referrer" className="w-full h-full object-cover rounded pointer-events-none" />;
    }
    if (el.type === 'table' && el.tableData) {
      return (
        <table className="w-full h-full border-collapse text-[11px] pointer-events-none" style={{ backgroundColor: el.fill || (isLightBg ? '#f8fafc' : '#1e293b'), color: el.color || (isLightBg ? '#0f172a' : '#ffffff') }}>
          <tbody>
            {el.tableData.map((row, ri) => (
              <tr key={ri} className={ri === 0 ? 'font-bold bg-black/15' : ''}>
                {row.map((cell, ci) => (
                  <td key={ci} className="border border-white/20 px-2 py-1 truncate">{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    if (el.type === 'chart' && el.chartData) {
      const maxVal = Math.max(...el.chartData.map((d) => Math.abs(d.value)), 1);
      return (
        <div className="w-full h-full flex items-end justify-around gap-2 p-3 rounded border border-white/15 bg-black/15 pointer-events-none">
          {el.chartData.map((pt, i) => (
            <div key={i} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-mono tabular-nums" style={{ color: el.color }}>{pt.value}</span>
              <div className="w-full max-w-[38px] rounded-t" style={{ height: `${Math.max(10, (Math.abs(pt.value) / maxVal) * 70)}%`, backgroundColor: el.fill || '#0078D4' }} />
              <span className="text-[10px] truncate" style={{ color: el.color }}>{pt.label}</span>
            </div>
          ))}
        </div>
      );
    }
    return <div className="whitespace-pre-wrap">{el.text}</div>;
  };

  const formatTimer = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Decks & Slide Sorter */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col shrink-0">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button type="button" onClick={() => setShowPortal(true)} className="flex items-center gap-2 hover:opacity-85">
            <SoulAppLogo id="slides" size={20} />
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Decks</span>
          </button>
          <button type="button" onClick={() => handleCreateDeck('blank')} className="px-2.5 py-1 rounded bg-[#C43E1C] hover:bg-[#A63315] text-white text-xs font-medium flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </div>

        <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800">
          {decks.map((d) => (
            <div key={d.id} className={`px-3 py-2 flex items-center justify-between ${!showPortal && activeId === d.id ? 'bg-orange-50/90 dark:bg-orange-950/35 ring-1 ring-inset ring-orange-500/25' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
              <button type="button" onClick={() => openDeck(d, true)} className="flex items-center gap-2 text-xs font-semibold truncate flex-1 text-left">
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
            <button type="button" onClick={() => addSlide('content')} className="text-[#C43E1C] dark:text-orange-400 font-medium hover:underline">+ Slide</button>
          </div>
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => { setSlideIdx(idx); setSelectedElIds([]); setShowPortal(false); }}
              className={`w-full text-left rounded-lg border p-2 transition-all ${
                idx === slideIdx ? 'border-[#C43E1C] ring-2 ring-[#C43E1C]/20' : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
                <span>{idx + 1}</span>
                <span>{s.transition}</span>
              </div>
              <div className="h-16 rounded overflow-hidden px-2 py-1.5 text-[10px] truncate border border-slate-200/20" style={{ backgroundColor: s.background, color: s.background === '#ffffff' ? '#0f172a' : '#ffffff' }}>
                {s.elements[0]?.text || 'Blank slide'}
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Canvas & Inspector */}
      <div className="flex-1 flex flex-col min-w-0">
        {showPortal ? (
          <div className="flex-1 overflow-y-auto p-6 lg:p-10 bg-[#F8F9FA] dark:bg-[#141414]">
            <div className="max-w-5xl mx-auto space-y-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <SoulAppLogo id="slides" size={38} />
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight">Welcome to SOUL Slides</h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Build visual decks with master layouts, embedded charts, animations, presenter view, and .PPTX export.
                    </p>
                  </div>
                </div>
                {activeId && (
                  <button type="button" onClick={() => setShowPortal(false)} className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1F1F1F] hover:border-[#C43E1C] text-xs font-medium">
                    Back to {title || 'Deck'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  { id: 'blank' as const, title: 'Blank Presentation', sub: 'Custom 16:9 widescreen canvas', bg: '#C43E1C' },
                  { id: 'pitch' as const, title: 'Strategy Pitch Deck', sub: 'Title, problem & opportunity', bg: '#0f172a' },
                  { id: 'review' as const, title: 'Quarterly Review', sub: 'KPI cards & live bar chart', bg: '#0c4a6e' },
                  { id: 'launch' as const, title: 'Product Launch Deck', sub: 'Readiness matrix & owners table', bg: '#18181b' },
                ].map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleCreateDeck(tpl.id)}
                    className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#C43E1C] hover:shadow-md transition-all text-left space-y-3"
                  >
                    <div className="h-24 rounded-lg p-3 flex flex-col justify-between text-white text-xs" style={{ backgroundColor: tpl.bg }}>
                      <Sparkles className="w-4 h-4 opacity-80" />
                      <div className="font-semibold truncate">{tpl.title}</div>
                    </div>
                    <div>
                      <div className="text-sm font-semibold group-hover:text-[#C43E1C]">{tpl.title}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{tpl.sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : !activeId || !currentSlide ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
            <SoulAppLogo id="slides" size={48} />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => handleCreateDeck('blank')} className="px-4 py-2 rounded-lg bg-[#C43E1C] text-white text-xs font-medium">Blank Presentation</button>
              <button type="button" onClick={() => setShowPortal(true)} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821] text-xs font-medium">Browse Templates</button>
            </div>
          </div>
        ) : (
          <>
            {/* Title & Export Header */}
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowPortal(true)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1">
                  <Home className="w-3.5 h-3.5 text-[#C43E1C]" /> <span className="hidden sm:inline">Templates</span>
                </button>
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
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => setGridOverview((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${gridOverview ? 'border-[#C43E1C] text-[#C43E1C]' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <LayoutGrid className="w-3.5 h-3.5" /> Grid
                </button>
                <button type="button" onClick={exportPptx} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5 text-[#C43E1C]" /> .PPTX
                </button>
                <button type="button" onClick={exportPdf} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1">
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerSec(0);
                    setTimerRunning(true);
                    setPresenterView(true);
                  }}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                >
                  <MonitorPlay className="w-3.5 h-3.5 text-[#C43E1C]" /> Presenter View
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
                    { id: 'design', label: 'Design & Master' },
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
                    <button type="button" onClick={() => addSlide('title')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Title</button>
                    <button type="button" onClick={() => addSlide('content')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Content</button>
                    <button type="button" onClick={() => addSlide('two_column')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ 2 Cols</button>
                    <button type="button" onClick={() => addSlide('blank')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Blank</button>
                    <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
                    <button type="button" onClick={duplicateSlide} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Duplicate slide"><Copy className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => moveSlide(-1)} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Move slide up"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => moveSlide(1)} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Move slide down"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={deleteSlide} className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-red-500" aria-label="Delete slide"><Trash2 className="w-3.5 h-3.5" /></button>
                    <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
                    <button type="button" onClick={() => alignSelectedElements('left')} title="Align Left" className="p-1.5 rounded border border-slate-200 dark:border-slate-700"><AlignLeft className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => alignSelectedElements('center')} title="Align Center" className="p-1.5 rounded border border-slate-200 dark:border-slate-700"><AlignCenterHorizontal className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => alignSelectedElements('right')} title="Align Right" className="p-1.5 rounded border border-slate-200 dark:border-slate-700"><AlignRight className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => handleGroupSelected(false)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center gap-1" title="Shift+Click elements then Group"><Group className="w-3.5 h-3.5" /> Group</button>
                    <button type="button" onClick={() => handleGroupSelected(true)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center gap-1"><Ungroup className="w-3.5 h-3.5" /> Ungroup</button>
                  </>
                )}

                {ribbonTab === 'insert' && (
                  <>
                    <button type="button" onClick={() => addElement('text')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><Type className="w-3.5 h-3.5 text-[#C43E1C]" /> Text Box</button>
                    <button type="button" onClick={() => addElement('shape', 'rect')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><Square className="w-3.5 h-3.5 text-[#0078D4]" /> Rectangle</button>
                    <button type="button" onClick={() => addElement('shape', 'circle')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">Circle</button>
                    <button type="button" onClick={() => addElement('image')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> Picture</button>
                    <button type="button" onClick={() => addElement('table')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><Table2 className="w-3.5 h-3.5 text-[#C43E1C]" /> Table</button>
                    <button type="button" onClick={() => addElement('chart')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"><BarChart3 className="w-3.5 h-3.5 text-blue-600" /> Bar Chart</button>
                  </>
                )}

                {ribbonTab === 'design' && (
                  <>
                    <label className="flex items-center gap-1.5">
                      <span className="text-slate-500">Theme:</span>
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
                    <label className="flex items-center gap-1.5">
                      <span className="text-slate-500">Master Footer:</span>
                      <input
                        type="text"
                        value={master.footerText || ''}
                        onChange={(e) => {
                          const nextMaster = { ...master, footerText: e.target.value };
                          setMaster(nextMaster);
                          persist(title, theme, slides, nextMaster);
                        }}
                        className="w-36 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                      />
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={master.showSlideNumbers ?? true}
                        onChange={(e) => {
                          const nextMaster = { ...master, showSlideNumbers: e.target.checked };
                          setMaster(nextMaster);
                          persist(title, theme, slides, nextMaster);
                        }}
                      />
                      <span>Slide #</span>
                    </label>
                  </>
                )}

                {ribbonTab === 'present' && (
                  <>
                    <button type="button" onClick={() => setPresenting(true)} className="px-3 py-1 rounded bg-[#C43E1C] text-white font-medium flex items-center gap-1"><Play className="w-3.5 h-3.5" /> Start Current</button>
                    <button type="button" onClick={() => { setSlideIdx(0); setPresenting(true); }} className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700">From Beginning</button>
                    <button type="button" onClick={() => { setTimerSec(0); setTimerRunning(true); setPresenterView(true); }} className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center gap-1"><MonitorPlay className="w-3.5 h-3.5 text-[#C43E1C]" /> Dual-Pane Presenter View</button>
                    <label className="flex items-center gap-1.5 ml-2 cursor-pointer">
                      <input type="checkbox" checked={showPresenterNotes} onChange={(e) => setShowPresenterNotes(e.target.checked)} />
                      <span>Speaker Notes</span>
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
                      <div className="aspect-video rounded-lg p-4 overflow-hidden text-xs font-semibold" style={{ backgroundColor: s.background, color: s.background === '#ffffff' ? '#0f172a' : '#ffffff' }}>
                        {s.elements[0]?.text || 'Blank Slide'}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex-1 overflow-auto p-6 flex flex-col items-center justify-center gap-4">
                  <div
                    ref={stageRef}
                    onClick={() => setSelectedElIds([])}
                    className="relative w-full max-w-[880px] aspect-video rounded-xl shadow-lg border border-slate-300 dark:border-slate-700 overflow-hidden"
                    style={{ backgroundColor: currentSlide.background }}
                  >
                    {currentSlide.elements.map((el) => {
                      const selected = selectedElIds.includes(el.id);
                      const isLightBg = currentSlide.background === '#ffffff';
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
                          {renderSlideElementBody(el, isLightBg)}
                          {selected && selectedElIds.length === 1 && (
                            <div
                              onPointerDown={(e) => handleResizePointerDown(e, el)}
                              title="Drag to resize"
                              className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-[#C43E1C] border border-white cursor-nwse-resize"
                            />
                          )}
                        </div>
                      );
                    })}

                    {(master.footerText || master.showSlideNumbers) && (
                      <div className={`absolute bottom-2 left-5 right-5 flex items-center justify-between text-[11px] pointer-events-none ${currentSlide.background === '#ffffff' ? 'text-slate-500' : 'text-slate-400'}`}>
                        <span>{master.footerText || ''}</span>
                        {master.showSlideNumbers && <span className="tabular-nums">{slideIdx + 1}</span>}
                      </div>
                    )}
                  </div>

                  {/* Speaker Notes */}
                  <div className="w-full max-w-[880px]">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-1">
                      <StickyNote className="w-3.5 h-3.5" /> Speaker Notes (Drag elements, Shift+Click to multi-select, drag bottom-right corner to resize)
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
                <div className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-3 text-xs overflow-y-auto shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold">Inspector ({selectedElIds.length} selected)</span>
                    <button type="button" onClick={() => setSelectedElIds([])} className="text-slate-400 hover:text-slate-700"><X className="w-3.5 h-3.5" /></button>
                  </div>

                  {(selectedEl.type === 'text' || selectedEl.type === 'shape') && (
                    <>
                      <div>
                        <label className="block text-slate-500 mb-1">Text Content</label>
                        <textarea rows={3} value={selectedEl.text || ''} onChange={(e) => updateSelectedEl({ text: e.target.value })} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="flex-1">
                          Font Size
                          <input type="number" min={10} max={72} value={selectedEl.fontSize || 18} onChange={(e) => updateSelectedEl({ fontSize: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                        </label>
                        <button type="button" onClick={() => updateSelectedEl({ bold: !selectedEl.bold })} className={`mt-4 p-2 rounded border ${selectedEl.bold ? 'bg-[#C43E1C] text-white border-[#C43E1C]' : 'border-slate-300 dark:border-slate-700'}`} aria-label="Toggle bold text"><Bold className="w-3.5 h-3.5" /></button>
                      </div>
                    </>
                  )}

                  {selectedEl.type === 'table' && selectedEl.tableData && (
                    <div className="space-y-1.5">
                      <label className="block text-slate-500">Table Cells (comma-separated per row)</label>
                      <textarea
                        rows={4}
                        value={selectedEl.tableData.map((r) => r.join(', ')).join('\n')}
                        onChange={(e) => {
                          const tableData = e.target.value.split('\n').map((line) => line.split(',').map((c) => c.trim()));
                          updateSelectedEl({ tableData });
                        }}
                        className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono text-[11px]"
                      />
                    </div>
                  )}

                  {selectedEl.type === 'chart' && selectedEl.chartData && (
                    <div className="space-y-1.5">
                      <label className="block text-slate-500">Chart Data (Label: Value per line)</label>
                      <textarea
                        rows={4}
                        value={selectedEl.chartData.map((d) => `${d.label}: ${d.value}`).join('\n')}
                        onChange={(e) => {
                          const chartData = e.target.value
                            .split('\n')
                            .map((line) => {
                              const [l, v] = line.split(':');
                              return { label: (l || '').trim(), value: Number((v || '0').trim()) || 0 };
                            })
                            .filter((d) => d.label);
                          updateSelectedEl({ chartData });
                        }}
                        className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono text-[11px]"
                      />
                    </div>
                  )}

                  {selectedEl.type !== 'image' && (
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5">Text <input type="color" value={selectedEl.color || '#ffffff'} onChange={(e) => updateSelectedEl({ color: e.target.value })} className="w-6 h-6" /></label>
                      {(selectedEl.type === 'shape' || selectedEl.type === 'chart' || selectedEl.type === 'table') && (
                        <label className="flex items-center gap-1.5">Fill <input type="color" value={selectedEl.fill || '#0078D4'} onChange={(e) => updateSelectedEl({ fill: e.target.value })} className="w-6 h-6" /></label>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-slate-500 mb-1">Entrance Animation</label>
                    <select value={selectedEl.animation || 'none'} onChange={(e) => updateSelectedEl({ animation: e.target.value as SlideElement['animation'] })} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                      <option value="none">None</option>
                      <option value="fade-in">Fade In</option>
                      <option value="fly-in">Fly Up</option>
                      <option value="zoom">Zoom In</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label>X <input type="number" value={selectedEl.x} onChange={(e) => updateSelectedEl({ x: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" /></label>
                    <label>Y <input type="number" value={selectedEl.y} onChange={(e) => updateSelectedEl({ y: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" /></label>
                    <label>Width <input type="number" min={40} value={selectedEl.w} onChange={(e) => updateSelectedEl({ w: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" /></label>
                    <label>Height <input type="number" min={30} value={selectedEl.h} onChange={(e) => updateSelectedEl({ h: Number(e.target.value) })} className="w-full mt-0.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" /></label>
                  </div>

                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => reorderSelectedEl('front')} className="flex-1 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1"><Layers className="w-3 h-3" /> Front</button>
                    <button type="button" onClick={() => reorderSelectedEl('back')} className="flex-1 py-1 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1"><Layers className="w-3 h-3" /> Back</button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = slides.map((s, i) =>
                        i === slideIdx ? { ...s, elements: s.elements.filter((el) => !selectedElIds.includes(el.id)) } : s
                      );
                      updateSlides(next);
                      setSelectedElIds([]);
                    }}
                    className="w-full py-1.5 rounded bg-red-600/10 text-red-600 dark:text-red-400 font-medium"
                  >
                    Remove Selected
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Fullscreen Audience Presentation Mode */}
      {presenting && currentSlide && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-4 gap-3">
          <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
            <button type="button" aria-label="Previous slide" onClick={() => { setSlideIdx((i) => Math.max(0, i - 1)); setTransitionTick((t) => t + 1); }} className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"><ChevronLeft className="w-5 h-5" /></button>
            <span className="text-xs text-white tabular-nums">{slideIdx + 1} / {slides.length}</span>
            <button type="button" aria-label="Next slide" onClick={() => { setSlideIdx((i) => Math.min(slides.length - 1, i + 1)); setTransitionTick((t) => t + 1); }} className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"><ChevronRight className="w-5 h-5" /></button>
            <button type="button" aria-label="Exit presentation" onClick={() => setPresenting(false)} className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"><X className="w-5 h-5" /></button>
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
                className={`absolute p-2 flex transition-all duration-500 ${
                  el.type === 'shape' ? 'items-center justify-center text-center' : ''
                } ${el.bold ? 'font-bold' : ''} ${
                  el.animation === 'zoom' ? 'animate-pulse' : ''
                }`}
              >
                {renderSlideElementBody(el, currentSlide.background === '#ffffff')}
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

      {/* Dual-Pane Presenter View Modal */}
      {presenterView && currentSlide && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14] text-white flex flex-col p-5 gap-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-4">
              <span className="font-display font-bold text-sm">{title} · Presenter Console</span>
              <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono">
                <Clock className="w-3.5 h-3.5 text-[#C43E1C]" />
                <span>{formatTimer(timerSec)}</span>
                <button type="button" onClick={() => setTimerRunning((r) => !r)} className="ml-1 text-slate-300 hover:text-white">
                  {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button type="button" onClick={() => { setTimerSec(0); setTimerRunning(false); }} className="text-slate-400 hover:text-white">
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setSlideIdx((i) => Math.max(0, i - 1))} className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs flex items-center gap-1"><ChevronLeft className="w-4 h-4" /> Prev</button>
              <span className="text-xs font-mono">{slideIdx + 1} / {slides.length}</span>
              <button type="button" onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))} className="px-3 py-1.5 rounded bg-[#C43E1C] hover:bg-[#A63315] text-xs flex items-center gap-1">Next <ChevronRight className="w-4 h-4" /></button>
              <button type="button" onClick={() => { setPresenterView(false); setTimerRunning(false); }} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700"><X className="w-4 h-4" /></button>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-5 min-h-0">
            <div className="lg:col-span-2 flex flex-col gap-2 min-h-0">
              <div className="text-xs text-slate-400">Current Slide ({slideIdx + 1})</div>
              <div className="relative w-full aspect-video rounded-xl border border-slate-700 overflow-hidden" style={{ backgroundColor: currentSlide.background }}>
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
                    }}
                    className={`absolute p-2 flex ${el.type === 'shape' ? 'items-center justify-center text-center' : ''} ${el.bold ? 'font-bold' : ''}`}
                  >
                    {renderSlideElementBody(el, currentSlide.background === '#ffffff')}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-4 min-h-0">
              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">Next Slide Preview</div>
                {slides[slideIdx + 1] ? (
                  <div className="w-full aspect-video rounded-lg border border-slate-700 p-3 overflow-hidden text-xs font-semibold" style={{ backgroundColor: slides[slideIdx + 1].background, color: slides[slideIdx + 1].background === '#ffffff' ? '#0f172a' : '#ffffff' }}>
                    {slides[slideIdx + 1].elements[0]?.text || 'Next Slide'}
                  </div>
                ) : (
                  <div className="w-full aspect-video rounded-lg border border-dashed border-slate-700 flex items-center justify-center text-xs text-slate-500">End of Presentation</div>
                )}
              </div>

              <div className="flex-1 rounded-xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col gap-2 overflow-y-auto">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Speaker Notes</div>
                <p className="text-sm leading-relaxed text-slate-200 whitespace-pre-wrap">
                  {currentSlide.notes || 'No speaker notes added for this slide.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
