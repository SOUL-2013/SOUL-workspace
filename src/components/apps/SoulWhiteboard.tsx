import React, { useEffect, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Plus,
  Trash2,
  Download,
  Square,
  Circle,
  StickyNote,
  Type,
  ArrowRight,
  Pencil,
  Undo2,
  Redo2,
  MousePointer,
  Grid,
  Image as ImageIcon,
  Eraser,
  Check,
  X,
  Copy,
  Hand,
  ZoomIn,
  ZoomOut,
  FileText,
  Radio,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface BoardElement {
  id: string;
  type: 'rect' | 'circle' | 'sticky' | 'text' | 'arrow' | 'path' | 'image';
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  points?: Array<{ x: number; y: number }>;
  text?: string;
  dataUrl?: string;
  color: string;
  strokeWidth?: number;
}

interface Whiteboard {
  id: string;
  title: string;
  elements: BoardElement[];
}

const SWATCHES = ['#0078D4', '#107C41', '#C43E1C', '#7719AA', '#0F172A', '#D97706'];
const STICKY_COLORS = ['#FEF08A', '#BFDBFE', '#BBF7D0', '#FBCFE8'];

export function SoulWhiteboard() {
  const [boards, setBoards] = useState<Whiteboard[]>([]);
  const [activeId, setActiveId] = useState('');
  const [elements, setElements] = useState<BoardElement[]>([]);
  const [undoStack, setUndoStack] = useState<BoardElement[][]>([]);
  const [redoStack, setRedoStack] = useState<BoardElement[][]>([]);

  const [tool, setTool] = useState<'select' | 'pan' | 'pen' | 'eraser' | 'rect' | 'circle' | 'sticky' | 'text' | 'arrow'>('pen');
  const [color, setColor] = useState('#0078D4');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [liveSync, setLiveSync] = useState(false);

  const [drawing, setDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<Array<{ x: number; y: number }>>([]);
  const [arrowStart, setArrowStart] = useState<{ x: number; y: number } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'pan';
    startX: number;
    startY: number;
    origPan: { x: number; y: number };
    origEls: Map<string, BoardElement>;
  } | null>(null);

  const [pendingCreate, setPendingCreate] = useState<{ type: 'sticky' | 'text'; x: number; y: number; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [renamingBoardId, setRenamingBoardId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState('');

  const svgRef = useRef<SVGSVGElement>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiFetch<{ whiteboards: Whiteboard[] }>('/api/whiteboards').then((res) => {
      setBoards(res.whiteboards);
      if (res.whiteboards[0]) {
        setActiveId(res.whiteboards[0].id);
        setElements(res.whiteboards[0].elements);
      }
    });
  }, []);

  // Optional live room polling sync
  useEffect(() => {
    if (!liveSync || !activeId) return;
    const id = window.setInterval(async () => {
      if (dragState || drawing) return;
      try {
        const res = await apiFetch<{ whiteboards: Whiteboard[] }>('/api/whiteboards');
        const found = res.whiteboards.find((b) => b.id === activeId);
        if (found) setElements(found.elements);
      } catch {
        // ignore transient errors
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [liveSync, activeId, dragState, drawing]);

  const persist = async (id: string, nextElements: BoardElement[], title?: string, recordUndo = true) => {
    if (recordUndo) {
      setUndoStack((u) => [...u.slice(-24), elements]);
      setRedoStack([]);
    }
    setElements(nextElements);
    setBoards((prev) =>
      prev.map((b) => (b.id === id ? { ...b, elements: nextElements, ...(title !== undefined ? { title } : {}) } : b))
    );
    await apiFetch(`/api/whiteboards/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ elements: nextElements, ...(title !== undefined ? { title } : {}) }),
    });
  };

  const handleUndo = async () => {
    if (!activeId || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, elements]);
    await persist(activeId, prev, undefined, false);
  };

  const handleRedo = async () => {
    if (!activeId || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, elements]);
    await persist(activeId, next, undefined, false);
  };

  const handleCreateBoard = async () => {
    const res = await apiFetch<{ whiteboard: Whiteboard }>('/api/whiteboards', {
      method: 'POST',
      body: JSON.stringify({ title: `Board ${boards.length + 1}`, elements: [] }),
    });
    setBoards((prev) => [res.whiteboard, ...prev]);
    setActiveId(res.whiteboard.id);
    setElements([]);
    setSelectedIds([]);
    setUndoStack([]);
    setRedoStack([]);
  };

  const handleDeleteBoard = async (id: string) => {
    await apiFetch(`/api/whiteboards/${id}`, { method: 'DELETE' });
    const next = boards.filter((b) => b.id !== id);
    setBoards(next);
    if (activeId === id) {
      setActiveId(next[0]?.id || '');
      setElements(next[0]?.elements || []);
      setSelectedIds([]);
    }
  };

  const handleCommitBoardRename = async () => {
    if (!renamingBoardId || !renameTitle.trim()) {
      setRenamingBoardId(null);
      return;
    }
    const target = boards.find((b) => b.id === renamingBoardId);
    if (target) {
      await persist(target.id, target.elements, renameTitle.trim(), false);
    }
    setRenamingBoardId(null);
  };

  const getBoardCoords = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: Math.round((e.clientX - rect.left - pan.x) / zoom),
      y: Math.round((e.clientY - rect.top - pan.y) / zoom),
    };
  };

  const hitTestElement = (pt: { x: number; y: number }): BoardElement | undefined => {
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i];
      if (el.type === 'rect' || el.type === 'circle' || el.type === 'sticky' || el.type === 'image') {
        const x = el.x || 0;
        const y = el.y || 0;
        const w = el.w || 140;
        const h = el.h || 90;
        if (pt.x >= x && pt.x <= x + w && pt.y >= y && pt.y <= y + h) return el;
      } else if (el.type === 'text') {
        const x = el.x || 0;
        const y = el.y || 0;
        if (pt.x >= x - 8 && pt.x <= x + 180 && pt.y >= y - 22 && pt.y <= y + 10) return el;
      } else if (el.type === 'arrow') {
        const minX = Math.min(el.x1 || 0, el.x2 || 0) - 10;
        const maxX = Math.max(el.x1 || 0, el.x2 || 0) + 10;
        const minY = Math.min(el.y1 || 0, el.y2 || 0) - 10;
        const maxY = Math.max(el.y1 || 0, el.y2 || 0) + 10;
        if (pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY) return el;
      } else if (el.type === 'path' && el.points) {
        if (el.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 12)) return el;
      }
    }
    return undefined;
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!activeId) return;
    if (tool === 'pan' || e.button === 1) {
      setDragState({
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPan: { ...pan },
        origEls: new Map(),
      });
      return;
    }

    const pt = getBoardCoords(e);

    if (tool === 'eraser') {
      const hit = hitTestElement(pt);
      if (hit) {
        persist(activeId, elements.filter((el) => el.id !== hit.id));
        setSelectedIds((prev) => prev.filter((id) => id !== hit.id));
      }
      return;
    }

    if (tool === 'select') {
      const hit = hitTestElement(pt);
      if (hit) {
        const nextSel = e.shiftKey
          ? selectedIds.includes(hit.id)
            ? selectedIds.filter((id) => id !== hit.id)
            : [...selectedIds, hit.id]
          : selectedIds.includes(hit.id)
          ? selectedIds
          : [hit.id];
        setSelectedIds(nextSel);
        const origEls = new Map<string, BoardElement>();
        elements.forEach((el) => {
          if (nextSel.includes(el.id)) origEls.set(el.id, { ...el });
        });
        setDragState({ mode: 'move', startX: pt.x, startY: pt.y, origPan: pan, origEls });
      } else {
        setSelectedIds([]);
      }
      return;
    }

    if (tool === 'pen') {
      setDrawing(true);
      setCurrentPath([pt]);
    } else if (tool === 'arrow') {
      setArrowStart(pt);
    } else if (tool === 'sticky' || tool === 'text') {
      setPendingCreate({
        type: tool,
        x: pt.x,
        y: pt.y,
        text: tool === 'sticky' ? 'Key Idea' : 'Label',
      });
    } else if (tool === 'rect' || tool === 'circle') {
      const created: BoardElement = {
        id: crypto.randomUUID(),
        type: tool,
        x: pt.x - 65,
        y: pt.y - 42,
        w: 130,
        h: 84,
        color,
        strokeWidth,
      };
      setSelectedIds([created.id]);
      persist(activeId, [...elements, created]);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragState?.mode === 'pan') {
      setPan({
        x: dragState.origPan.x + (e.clientX - dragState.startX),
        y: dragState.origPan.y + (e.clientY - dragState.startY),
      });
      return;
    }

    const pt = getBoardCoords(e);
    if (dragState?.mode === 'move') {
      const dx = pt.x - dragState.startX;
      const dy = pt.y - dragState.startY;
      setElements((prev) =>
        prev.map((el) => {
          const orig = dragState.origEls.get(el.id);
          if (!orig) return el;
          if (el.type === 'arrow') {
            return {
              ...el,
              x1: (orig.x1 || 0) + dx,
              y1: (orig.y1 || 0) + dy,
              x2: (orig.x2 || 0) + dx,
              y2: (orig.y2 || 0) + dy,
            };
          }
          if (el.type === 'path' && orig.points) {
            return {
              ...el,
              points: orig.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
            };
          }
          return {
            ...el,
            x: (orig.x || 0) + dx,
            y: (orig.y || 0) + dy,
          };
        })
      );
      return;
    }
    if (!drawing || tool !== 'pen') return;
    setCurrentPath((prev) => [...prev, pt]);
  };

  const handleMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragState) {
      const wasMove = dragState.mode === 'move';
      setDragState(null);
      if (wasMove && activeId) persist(activeId, elements, undefined, false);
      return;
    }
    if (tool === 'pen' && drawing) {
      setDrawing(false);
      if (currentPath.length > 1) {
        persist(activeId, [
          ...elements,
          { id: crypto.randomUUID(), type: 'path', points: currentPath, color, strokeWidth },
        ]);
      }
      setCurrentPath([]);
    } else if (tool === 'arrow' && arrowStart) {
      const end = getBoardCoords(e);
      if (Math.hypot(end.x - arrowStart.x, end.y - arrowStart.y) > 4) {
        const created: BoardElement = {
          id: crypto.randomUUID(),
          type: 'arrow',
          x1: arrowStart.x,
          y1: arrowStart.y,
          x2: end.x,
          y2: end.y,
          color,
          strokeWidth,
        };
        setSelectedIds([created.id]);
        persist(activeId, [...elements, created]);
      }
      setArrowStart(null);
    }
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeId) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const created: BoardElement = {
          id: crypto.randomUUID(),
          type: 'image',
          x: Math.round((120 - pan.x) / zoom),
          y: Math.round((90 - pan.y) / zoom),
          w: 240,
          h: 160,
          dataUrl: reader.result,
          color: '#0078D4',
        };
        setSelectedIds([created.id]);
        persist(activeId, [...elements, created]);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const confirmCreatePending = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingCreate || !activeId) return;
    const text = pendingCreate.text.trim() || (pendingCreate.type === 'sticky' ? 'Sticky Note' : 'Annotation');
    const created: BoardElement =
      pendingCreate.type === 'sticky'
        ? {
            id: crypto.randomUUID(),
            type: 'sticky',
            x: pendingCreate.x,
            y: pendingCreate.y,
            w: 180,
            h: 118,
            text,
            color: '#FEF08A',
          }
        : {
            id: crypto.randomUUID(),
            type: 'text',
            x: pendingCreate.x,
            y: pendingCreate.y,
            text,
            color,
          };
    setSelectedIds([created.id]);
    setPendingCreate(null);
    persist(activeId, [...elements, created]);
  };

  const selectedElement = selectedIds.length === 1 ? elements.find((e) => e.id === selectedIds[0]) || null : null;

  const updateSelectedElement = (patch: Partial<BoardElement>) => {
    if (!selectedElement || !activeId) return;
    const next = elements.map((el) => (el.id === selectedElement.id ? { ...el, ...patch } : el));
    persist(activeId, next);
  };

  const deleteSelectedElements = () => {
    if (selectedIds.length === 0 || !activeId) return;
    const next = elements.filter((el) => !selectedIds.includes(el.id));
    setSelectedIds([]);
    persist(activeId, next);
  };

  const duplicateSelectedElements = () => {
    if (selectedIds.length === 0 || !activeId) return;
    const clones: BoardElement[] = [];
    for (const el of elements) {
      if (!selectedIds.includes(el.id)) continue;
      clones.push({
        ...el,
        id: crypto.randomUUID(),
        x: (el.x ?? 80) + 28,
        y: (el.y ?? 80) + 28,
        x1: el.x1 !== undefined ? el.x1 + 28 : undefined,
        y1: el.y1 !== undefined ? el.y1 + 28 : undefined,
        x2: el.x2 !== undefined ? el.x2 + 28 : undefined,
        y2: el.y2 !== undefined ? el.y2 + 28 : undefined,
      });
    }
    setSelectedIds(clones.map((c) => c.id));
    persist(activeId, [...elements, ...clones]);
  };

  const applyCanvasTemplate = (preset: 'flowchart' | 'retro' | 'mindmap') => {
    if (!activeId) return;
    const templates: Record<typeof preset, BoardElement[]> = {
      flowchart: [
        { id: crypto.randomUUID(), type: 'rect', x: 60, y: 120, w: 160, h: 74, text: '1. Intake Brief', color: '#0078D4', strokeWidth: 2 },
        { id: crypto.randomUUID(), type: 'arrow', x1: 220, y1: 157, x2: 295, y2: 157, color: '#0078D4', strokeWidth: 2.5 },
        { id: crypto.randomUUID(), type: 'rect', x: 300, y: 120, w: 170, h: 74, text: '2. Architecture QA', color: '#107C41', strokeWidth: 2 },
        { id: crypto.randomUUID(), type: 'arrow', x1: 470, y1: 157, x2: 545, y2: 157, color: '#107C41', strokeWidth: 2.5 },
        { id: crypto.randomUUID(), type: 'rect', x: 550, y: 120, w: 160, h: 74, text: '3. Production Ship', color: '#7719AA', strokeWidth: 2 },
      ],
      retro: [
        { id: crypto.randomUUID(), type: 'text', x: 60, y: 58, text: 'Went Well', color: '#107C41' },
        { id: crypto.randomUUID(), type: 'text', x: 300, y: 58, text: 'Improve', color: '#C43E1C' },
        { id: crypto.randomUUID(), type: 'text', x: 540, y: 58, text: 'Action Items', color: '#0078D4' },
        { id: crypto.randomUUID(), type: 'sticky', x: 60, y: 80, w: 190, h: 118, text: 'Fast CI & clean releases', color: '#BBF7D0' },
        { id: crypto.randomUUID(), type: 'sticky', x: 300, y: 80, w: 190, h: 118, text: 'Reduce API queue latency', color: '#FEF08A' },
        { id: crypto.randomUUID(), type: 'sticky', x: 540, y: 80, w: 190, h: 118, text: 'Automate smoke suite', color: '#BFDBFE' },
      ],
      mindmap: [
        { id: crypto.randomUUID(), type: 'circle', x: 300, y: 180, w: 170, h: 90, color: '#0078D4', strokeWidth: 2.5 },
        { id: crypto.randomUUID(), type: 'text', x: 332, y: 230, text: 'Q3 Roadmap', color: '#0078D4' },
        { id: crypto.randomUUID(), type: 'arrow', x1: 300, y1: 215, x2: 205, y2: 135, color: '#107C41', strokeWidth: 2 },
        { id: crypto.randomUUID(), type: 'sticky', x: 60, y: 75, w: 150, h: 90, text: 'Core Reliability', color: '#BBF7D0' },
        { id: crypto.randomUUID(), type: 'arrow', x1: 470, y1: 215, x2: 565, y2: 135, color: '#7719AA', strokeWidth: 2 },
        { id: crypto.randomUUID(), type: 'sticky', x: 565, y: 75, w: 160, h: 90, text: 'Enterprise Auth', color: '#FBCFE8' },
      ],
    };
    persist(activeId, [...elements, ...templates[preset]]);
  };

  const renderSvgToCanvas = (callback: (canvas: HTMLCanvasElement) => void) => {
    if (!svgRef.current) return;
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();
    const width = Math.max(960, Math.round(rect.width));
    const height = Math.max(560, Math.round(rect.height));
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const xml = new XMLSerializer().serializeToString(clone);
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0);
      callback(canvas);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'soul-whiteboard.svg';
    a.click();
  };

  const exportPng = () => {
    renderSvgToCanvas((canvas) => {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'soul-whiteboard.png';
      a.click();
    });
  };

  const exportPdf = () => {
    renderSvgToCanvas((canvas) => {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'px', format: [canvas.width, canvas.height] });
      doc.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, canvas.width, canvas.height);
      doc.save(`${(activeBoard?.title || 'whiteboard').replace(/[^a-z0-9-_]+/gi, '_')}.pdf`);
    });
  };

  const activeBoard = boards.find((b) => b.id === activeId);

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Boards Sidebar */}
      <aside className="w-full lg:w-60 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-col gap-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#0078D4]" />
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">Whiteboards</span>
          </div>
          <button
            type="button"
            onClick={handleCreateBoard}
            className="px-2.5 py-1 rounded-md bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </div>

        <div className="space-y-1 flex-1 overflow-y-auto">
          {boards.map((b) => (
            <div
              key={b.id}
              className={`px-2.5 py-2 rounded-md flex items-center justify-between gap-1.5 text-xs ${
                activeId === b.id
                  ? 'bg-[#EFF6FC] dark:bg-[#0078D4]/15 text-[#0078D4] dark:text-blue-300 font-semibold border border-[#C7E0F4] dark:border-[#0078D4]/30'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
              }`}
            >
              {renamingBoardId === b.id ? (
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  <input
                    type="text"
                    value={renameTitle}
                    onChange={(e) => setRenameTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCommitBoardRename();
                      if (e.key === 'Escape') setRenamingBoardId(null);
                    }}
                    aria-label="Rename whiteboard"
                    className="flex-1 min-w-0 px-1.5 py-0.5 rounded border border-[#0078D4] bg-white dark:bg-slate-900 text-xs"
                    autoFocus
                  />
                  <button type="button" onClick={handleCommitBoardRename} aria-label="Confirm rename" className="text-emerald-600">
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(b.id);
                      setElements(b.elements);
                      setSelectedIds([]);
                      setUndoStack([]);
                      setRedoStack([]);
                    }}
                    onDoubleClick={() => {
                      setRenamingBoardId(b.id);
                      setRenameTitle(b.title);
                    }}
                    className="truncate flex-1 text-left"
                    title="Double-click to rename"
                  >
                    {b.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${b.title}`}
                    onClick={() => handleDeleteBoard(b.id)}
                    className="text-slate-400 hover:text-red-500 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Starter Templates</div>
          <div className="grid grid-cols-3 gap-1 text-[11px]">
            <button type="button" onClick={() => applyCanvasTemplate('flowchart')} className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 truncate">Flow</button>
            <button type="button" onClick={() => applyCanvasTemplate('retro')} className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 truncate">Retro</button>
            <button type="button" onClick={() => applyCanvasTemplate('mindmap')} className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 truncate">Mindmap</button>
          </div>
          <div className="text-[11px] text-slate-500 space-y-0.5 pt-1">
            <div>Elements: <span className="font-semibold tabular-nums">{elements.length}</span></div>
            <div>Shift+Click multi-selects items.</div>
          </div>
        </div>
      </aside>

      {/* Main Canvas Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Fluent Ribbon Bar */}
        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col gap-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {([
                ['select', 'Select', MousePointer],
                ['pan', 'Pan', Hand],
                ['pen', 'Draw', Pencil],
                ['eraser', 'Eraser', Eraser],
                ['rect', 'Rect', Square],
                ['circle', 'Circle', Circle],
                ['sticky', 'Sticky', StickyNote],
                ['text', 'Text', Type],
                ['arrow', 'Arrow', ArrowRight],
              ] as const).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  className={`px-2 py-1.5 rounded-md border flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
                    tool === id
                      ? 'bg-[#0078D4] text-white border-[#0078D4] font-medium'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => imageUploadRef.current?.click()}
                className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5" /> Image
              </button>
              <input ref={imageUploadRef} type="file" accept="image/*" className="hidden" onChange={handleUploadImage} />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-1">
                {SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    aria-label={`Color ${sw}`}
                    onClick={() => setColor(sw)}
                    style={{ backgroundColor: sw }}
                    className={`w-4 h-4 rounded-full border ${
                      color === sw ? 'ring-2 ring-[#0078D4] ring-offset-1 dark:ring-offset-[#141821]' : 'border-slate-300 dark:border-slate-600'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom stroke color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer"
                />
              </div>

              <select
                aria-label="Stroke width"
                value={strokeWidth}
                onChange={(e) => setStrokeWidth(Number(e.target.value))}
                className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1017] text-xs"
              >
                <option value={2}>2px</option>
                <option value={3}>3px</option>
                <option value={6}>6px</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" aria-label="Zoom out canvas" onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))} className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700">
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 tabular-nums">
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" aria-label="Zoom in canvas" onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))} className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700">
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                className={`px-2 py-1.5 rounded-md border flex items-center gap-1 whitespace-nowrap ${
                  showGrid ? 'border-[#0078D4] text-[#0078D4] bg-[#EFF6FC] dark:bg-[#0078D4]/15' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Grid className="w-3.5 h-3.5" /> Grid
              </button>
              <button
                type="button"
                onClick={() => setLiveSync((s) => !s)}
                className={`px-2 py-1.5 rounded-md border flex items-center gap-1 whitespace-nowrap ${
                  liveSync ? 'border-emerald-500 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Radio className="w-3.5 h-3.5" /> Sync
              </button>
              <button
                type="button"
                aria-label="Undo whiteboard action"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1 whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Redo whiteboard action"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-1 whitespace-nowrap"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {confirmClear ? (
                <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md px-2 py-1">
                  <span className="text-[11px] text-red-600 dark:text-red-300">Clear?</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeId) persist(activeId, []);
                      setSelectedIds([]);
                      setConfirmClear(false);
                    }}
                    className="text-red-600 font-semibold hover:underline"
                  >
                    Yes
                  </button>
                  <button type="button" onClick={() => setConfirmClear(false)} className="text-slate-500 ml-1">
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                >
                  Clear
                </button>
              )}

              <button type="button" onClick={exportSvg} className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap">
                <Download className="w-3.5 h-3.5" /> SVG
              </button>
              <button type="button" onClick={exportPdf} className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap">
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
              <button type="button" onClick={exportPng} className="px-2.5 py-1.5 rounded-md bg-[#0078D4] hover:bg-[#106EBE] text-white flex items-center gap-1 whitespace-nowrap">
                <ImageIcon className="w-3.5 h-3.5" /> PNG
              </button>
            </div>
          </div>
        </div>

        {/* Inline Creation Popover */}
        {pendingCreate && (
          <form
            onSubmit={confirmCreatePending}
            className="px-4 py-2 bg-[#EFF6FC] dark:bg-[#0078D4]/15 border-b border-[#C7E0F4] dark:border-[#0078D4]/30 flex flex-wrap items-center gap-2 text-xs"
          >
            <span className="font-semibold text-[#0078D4] dark:text-blue-300">
              {pendingCreate.type === 'sticky' ? 'New Sticky Note:' : 'New Canvas Label:'}
            </span>
            <input
              type="text"
              value={pendingCreate.text}
              onChange={(e) => setPendingCreate({ ...pendingCreate, text: e.target.value })}
              placeholder={pendingCreate.type === 'sticky' ? 'Enter sticky note content...' : 'Enter text label...'}
              aria-label="New whiteboard element text"
              className="flex-1 min-w-[220px] max-w-md px-2.5 py-1 rounded border border-[#0078D4]/40 bg-white dark:bg-[#141821] text-slate-900 dark:text-slate-100"
              autoFocus
            />
            <button type="submit" className="px-3 py-1 rounded bg-[#0078D4] text-white font-medium">
              Place on Board
            </button>
            <button
              type="button"
              onClick={() => setPendingCreate(null)}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Selected Element Inspector Bar */}
        {selectedIds.length > 0 && (
          <div className="px-4 py-1.5 bg-slate-50 dark:bg-[#181D27] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300 capitalize">
              {selectedIds.length > 1 ? `${selectedIds.length} items selected` : `Selected: ${selectedElement?.type}`}
            </span>
            {selectedElement && (selectedElement.type === 'sticky' || selectedElement.type === 'text' || selectedElement.type === 'rect') && (
              <input
                type="text"
                aria-label="Edit element text"
                value={selectedElement.text || ''}
                placeholder="Element text..."
                onChange={(e) => updateSelectedElement({ text: e.target.value })}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017] min-w-[200px]"
              />
            )}
            {selectedElement?.type === 'sticky' && (
              <div className="flex items-center gap-1">
                {STICKY_COLORS.map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    aria-label={`Sticky color ${sc}`}
                    onClick={() => updateSelectedElement({ color: sc })}
                    style={{ backgroundColor: sc }}
                    className={`w-4 h-4 rounded border ${
                      selectedElement.color === sc ? 'ring-2 ring-[#0078D4]' : 'border-slate-300'
                    }`}
                  />
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={duplicateSelectedElements}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            <button
              type="button"
              onClick={deleteSelectedElements}
              className="px-2 py-1 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              aria-label="Close inspector"
              className="ml-auto text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Canvas */}
        <div className="flex-1 overflow-hidden p-4">
          <svg
            ref={svgRef}
            data-testid="whiteboard-canvas"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            className={`w-full h-full min-h-[580px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] shadow-sm ${
              tool === 'pan' ? 'cursor-grab' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
            }`}
          >
            <defs>
              <pattern id="soul-dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.1" fill="#94a3b8" fillOpacity="0.35" />
              </pattern>
              <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="#64748b" />
              </marker>
            </defs>

            {showGrid && <rect width="100%" height="100%" fill="url(#soul-dot-grid)" />}

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {elements.map((el) => {
                const isSel = selectedIds.includes(el.id);
                if (el.type === 'rect') {
                  return (
                    <g key={el.id}>
                      <rect
                        x={el.x}
                        y={el.y}
                        width={el.w}
                        height={el.h}
                        rx={8}
                        fill={el.color}
                        fillOpacity={0.16}
                        stroke={isSel ? '#0078D4' : el.color}
                        strokeWidth={isSel ? 3 : el.strokeWidth || 2}
                      />
                      {el.text && (
                        <text x={(el.x || 0) + 12} y={(el.y || 0) + 28} fill="currentColor" fontSize="13">
                          {el.text}
                        </text>
                      )}
                    </g>
                  );
                }
                if (el.type === 'circle') {
                  return (
                    <ellipse
                      key={el.id}
                      cx={(el.x || 0) + (el.w || 120) / 2}
                      cy={(el.y || 0) + (el.h || 84) / 2}
                      rx={(el.w || 120) / 2}
                      ry={(el.h || 84) / 2}
                      fill={el.color}
                      fillOpacity={0.16}
                      stroke={isSel ? '#0078D4' : el.color}
                      strokeWidth={isSel ? 3 : el.strokeWidth || 2}
                    />
                  );
                }
                if (el.type === 'image' && el.dataUrl) {
                  return (
                    <g key={el.id}>
                      <image
                        href={el.dataUrl}
                        x={el.x}
                        y={el.y}
                        width={el.w || 240}
                        height={el.h || 160}
                      />
                      {isSel && (
                        <rect
                          x={el.x}
                          y={el.y}
                          width={el.w || 240}
                          height={el.h || 160}
                          fill="none"
                          stroke="#0078D4"
                          strokeWidth={2.5}
                        />
                      )}
                    </g>
                  );
                }
                if (el.type === 'sticky') {
                  return (
                    <g key={el.id}>
                      <rect
                        x={el.x}
                        y={el.y}
                        width={el.w || 180}
                        height={el.h || 118}
                        rx={6}
                        fill={el.color}
                        stroke={isSel ? '#0078D4' : '#ca8a04'}
                        strokeWidth={isSel ? 2.5 : 1}
                      />
                      <foreignObject x={(el.x || 0) + 10} y={(el.y || 0) + 10} width={(el.w || 180) - 20} height={(el.h || 118) - 20}>
                        <div className="text-xs text-slate-900 font-medium whitespace-pre-wrap leading-snug">{el.text}</div>
                      </foreignObject>
                    </g>
                  );
                }
                if (el.type === 'text') {
                  return (
                    <text
                      key={el.id}
                      x={el.x}
                      y={el.y}
                      fill={el.color}
                      fontSize="16"
                      fontWeight="600"
                      textDecoration={isSel ? 'underline' : undefined}
                    >
                      {el.text}
                    </text>
                  );
                }
                if (el.type === 'arrow') {
                  return (
                    <line
                      key={el.id}
                      x1={el.x1}
                      y1={el.y1}
                      x2={el.x2}
                      y2={el.y2}
                      stroke={isSel ? '#0078D4' : el.color}
                      strokeWidth={el.strokeWidth || 2.5}
                      markerEnd="url(#arrowhead)"
                    />
                  );
                }
                if (el.type === 'path' && el.points) {
                  const d = el.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                  return (
                    <path
                      key={el.id}
                      d={d}
                      fill="none"
                      stroke={el.color}
                      strokeWidth={el.strokeWidth || 2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                }
                return null;
              })}

              {currentPath.length > 1 && (
                <path
                  d={currentPath.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </g>
          </svg>
        </div>

        {/* Status Bar */}
        <footer className="px-4 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] text-[11px] text-slate-500 flex items-center justify-between">
          <span>Active Board: <strong className="text-slate-700 dark:text-slate-200">{activeBoard?.title || 'None'}</strong></span>
          <span>Tool: <strong className="capitalize text-slate-700 dark:text-slate-200">{tool}</strong> · Zoom {Math.round(zoom * 100)}% · {elements.length} items</span>
        </footer>
      </div>
    </div>
  );
}
