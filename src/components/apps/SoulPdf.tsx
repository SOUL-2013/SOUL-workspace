import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { jsPDF } from 'jspdf';
import {
  Upload,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  Search,
  FileSearch,
  RotateCw,
  Maximize2,
  FileText,
  Copy,
  Check,
  X,
  Scissors,
  Layers,
  Image as ImageIcon,
  ArrowUp,
  ArrowDown,
  Trash2,
  Type,
  Highlighter,
} from 'lucide-react';
import { apiFetch, getAuthToken } from '../../lib/api';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface DrivePdfItem {
  id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
}

interface PdfAnnotation {
  id: string;
  page: number;
  kind: 'text' | 'highlight';
  xRatio: number;
  yRatio: number;
  text?: string;
}

function PdfPageThumb({
  pdfDoc,
  pageNumber,
  active,
  onSelect,
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onSelect: () => void;
}) {
  const thumbRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    pdfDoc.getPage(pageNumber).then((page) => {
      if (cancelled || !thumbRef.current) return;
      const viewport = page.getViewport({ scale: 0.24 });
      const canvas = thumbRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      page.render({ canvasContext: ctx, viewport, canvas });
    });
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`p-1.5 rounded-md border flex flex-col items-center gap-1 transition ${
        active
          ? 'border-[#D13438] bg-red-50 dark:bg-red-950/30 ring-1 ring-[#D13438]'
          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
      }`}
    >
      <canvas ref={thumbRef} className="bg-white rounded shadow-2xs max-w-full" />
      <span className="text-[10px] font-medium tabular-nums">Page {pageNumber}</span>
    </button>
  );
}

export function SoulPdf() {
  const [drivePdfs, setDrivePdfs] = useState<DrivePdfItem[]>([]);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState('');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [rotation, setRotation] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [extractedText, setExtractedText] = useState('');
  const [showTextDrawer, setShowTextDrawer] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [error, setError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  // Annotations & split range
  const [annotTool, setAnnotTool] = useState<'none' | 'text' | 'highlight'>('none');
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [pendingNoteText, setPendingNoteText] = useState('Approved · Reviewed');
  const [showSplitBar, setShowSplitBar] = useState(false);
  const [splitRange, setSplitRange] = useState('1-1');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportWrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiFetch<{ items: DrivePdfItem[] }>('/api/drive')
      .then((res) => {
        setDrivePdfs(res.items.filter((i) => i.name.toLowerCase().endsWith('.pdf')));
      })
      .catch(() => {});
  }, []);

  const loadFromBytes = async (bytes: Uint8Array, name: string, keepAnnotations = false) => {
    setError('');
    try {
      const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      setPdfDoc(doc);
      setPdfBytes(bytes);
      setFileName(name);
      setNumPages(doc.numPages);
      setPageNum(1);
      setRotation(0);
      setSearchMatches([]);
      setExtractedText('');
      setSplitRange(`1-${doc.numPages}`);
      if (!keepAnnotations) setAnnotations([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse PDF file.');
    }
  };

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    pdfDoc.getPage(pageNum).then(async (page) => {
      if (cancelled || !canvasRef.current) return;
      const viewport = page.getViewport({ scale, rotation });
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      page.render({ canvasContext: ctx, viewport, canvas });

      const textContent = await page.getTextContent();
      if (!cancelled) {
        setExtractedText(textContent.items.map((it) => ('str' in it ? it.str : '')).join(' '));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, scale, rotation]);

  const handleFitWidth = async () => {
    if (!pdfDoc || !viewportWrapRef.current) return;
    const page = await pdfDoc.getPage(pageNum);
    const base = page.getViewport({ scale: 1, rotation });
    const containerWidth = Math.max(320, viewportWrapRef.current.clientWidth - 64);
    const fitScale = Math.min(2.5, Math.max(0.5, Number((containerWidth / base.width).toFixed(2))));
    setScale(fitScale);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    loadFromBytes(new Uint8Array(buf), file.name);
    e.target.value = '';
  };

  const handleMergePdfs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const merged = await PDFDocument.create();
      if (pdfBytes) {
        const baseDoc = await PDFDocument.load(pdfBytes);
        const copied = await merged.copyPages(baseDoc, baseDoc.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      for (const f of files) {
        const doc = await PDFDocument.load(await f.arrayBuffer());
        const copied = await merged.copyPages(doc, doc.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const out = await merged.save();
      await loadFromBytes(new Uint8Array(out), fileName ? `Merged-${fileName}` : 'Merged.pdf');
      setStatusNotice(`Merged ${files.length} PDF(s) cleanly.`);
      setTimeout(() => setStatusNotice(''), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF merge failed.');
    }
    e.target.value = '';
  };

  const handleImageToPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const pdf = await PDFDocument.create();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const embedded = file.type.includes('png') ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      const dims = embedded.scale(1);
      const page = pdf.addPage([Math.max(400, dims.width), Math.max(400, dims.height)]);
      page.drawImage(embedded, { x: 0, y: 0, width: dims.width, height: dims.height });
      const out = await pdf.save();
      await loadFromBytes(new Uint8Array(out), `${file.name.replace(/\.[^.]+$/, '')}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image to PDF conversion failed (use PNG/JPG).');
    }
    e.target.value = '';
  };

  const handleReorderPage = async (dir: -1 | 1) => {
    if (!pdfBytes || numPages < 2) return;
    const target = pageNum + dir;
    if (target < 1 || target > numPages) return;
    const src = await PDFDocument.load(pdfBytes);
    const out = await PDFDocument.create();
    const order = src.getPageIndices();
    const idxA = pageNum - 1;
    const idxB = target - 1;
    [order[idxA], order[idxB]] = [order[idxB], order[idxA]];
    const copied = await out.copyPages(src, order);
    copied.forEach((p) => out.addPage(p));
    const saved = await out.save();
    await loadFromBytes(new Uint8Array(saved), fileName || 'document.pdf', true);
    setPageNum(target);
  };

  const handleDeleteCurrentPage = async () => {
    if (!pdfBytes || numPages <= 1) return;
    const src = await PDFDocument.load(pdfBytes);
    const out = await PDFDocument.create();
    const keep = src.getPageIndices().filter((i) => i !== pageNum - 1);
    const copied = await out.copyPages(src, keep);
    copied.forEach((p) => out.addPage(p));
    const saved = await out.save();
    const nextPage = Math.min(pageNum, keep.length);
    await loadFromBytes(new Uint8Array(saved), fileName || 'document.pdf');
    setPageNum(nextPage);
  };

  const handleSplitRange = async () => {
    if (!pdfBytes) return;
    const [aRaw, bRaw] = splitRange.split('-').map((s) => Number(s.trim()));
    const start = Math.max(1, aRaw || 1);
    const end = Math.min(numPages, bRaw || start);
    if (start > end) {
      setError('Invalid split range (start must be <= end).');
      return;
    }
    const src = await PDFDocument.load(pdfBytes);
    const out = await PDFDocument.create();
    const indices = Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i);
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));
    const saved = await out.save();
    const blob = new Blob([new Uint8Array(saved).buffer], { type: 'application/pdf' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(fileName || 'document').replace(/\.pdf$/i, '')}-p${start}-p${end}.pdf`;
    a.click();
    setShowSplitBar(false);
  };

  const handleOpenDrivePdf = async (item: DrivePdfItem) => {
    const token = getAuthToken();
    const res = await fetch(`/api/drive/download/${item.id}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const buf = await res.arrayBuffer();
    loadFromBytes(new Uint8Array(buf), item.name);
  };

  const handleCreateSamplePdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text('SOUL WORKSPACE — Executive Briefing', 20, 28);
    doc.setFontSize(12);
    doc.text('Page 1: Generated locally with jsPDF and rendered via PDF.js.', 20, 46);
    doc.text('Includes Thumbnails, Merge, Split, Reorder, Image-to-PDF & Annotations.', 20, 56);
    doc.addPage();
    doc.setFontSize(16);
    doc.text('Page 2: Architecture & Security Summary', 20, 28);
    doc.setFontSize(12);
    doc.text('Multi-page navigation, search indexing, and print preview active.', 20, 44);
    const out = doc.output('arraybuffer');
    loadFromBytes(new Uint8Array(out), 'SOUL-Executive-Brief.pdf');
  };

  const handleSearch = async () => {
    if (!pdfDoc || !searchTerm.trim()) return;
    const matches: number[] = [];
    const q = searchTerm.toLowerCase();
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const text = await page.getTextContent();
      const str = text.items.map((item) => ('str' in item ? item.str : '')).join(' ').toLowerCase();
      if (str.includes(q)) matches.push(i);
    }
    setSearchMatches(matches);
    if (matches[0]) setPageNum(matches[0]);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (annotTool === 'none' || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xRatio = Math.max(0.02, Math.min(0.88, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.max(0.02, Math.min(0.92, (e.clientY - rect.top) / rect.height));
    setAnnotations((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        page: pageNum,
        kind: annotTool,
        xRatio,
        yRatio,
        text: annotTool === 'text' ? pendingNoteText : undefined,
      },
    ]);
  };

  const handleDownloadAnnotatedPdf = async () => {
    if (!pdfBytes) return;
    if (annotations.length === 0) {
      const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName || 'document.pdf';
      a.click();
      return;
    }
    const doc = await PDFDocument.load(pdfBytes);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages();
    for (const ann of annotations) {
      const p = pages[ann.page - 1];
      if (!p) continue;
      const { width, height } = p.getSize();
      const x = ann.xRatio * width;
      const y = height - ann.yRatio * height;
      if (ann.kind === 'highlight') {
        p.drawRectangle({
          x,
          y: Math.max(10, y - 16),
          width: 110,
          height: 18,
          color: rgb(1, 0.92, 0.25),
          opacity: 0.45,
        });
      } else if (ann.kind === 'text' && ann.text) {
        p.drawText(ann.text, {
          x,
          y: Math.max(14, y - 12),
          size: 11,
          font,
          color: rgb(0.82, 0.15, 0.18),
        });
      }
    }
    const out = await doc.save();
    const blob = new Blob([new Uint8Array(out).buffer], { type: 'application/pdf' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `annotated-${fileName || 'document.pdf'}`;
    a.click();
  };

  const handleExportPagePng = () => {
    if (!canvasRef.current) return;
    const a = document.createElement('a');
    a.href = canvasRef.current.toDataURL('image/png');
    a.download = `${(fileName || 'page').replace(/\.pdf$/i, '')}-p${pageNum}.png`;
    a.click();
  };

  const jumpMatch = (dir: -1 | 1) => {
    if (searchMatches.length === 0) return;
    const idx = searchMatches.indexOf(pageNum);
    const nextIdx = idx === -1 ? 0 : (idx + dir + searchMatches.length) % searchMatches.length;
    setPageNum(searchMatches[nextIdx]);
  };

  const pageAnnotations = annotations.filter((a) => a.page === pageNum);

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-3 no-print shrink-0 overflow-y-auto">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2 px-3 rounded-md bg-[#D13438] hover:bg-[#B4282C] text-white text-xs font-medium flex items-center justify-center gap-2"
        >
          <Upload className="w-4 h-4" /> Open Local PDF
        </button>
        <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleUpload} />

        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => mergeInputRef.current?.click()}
            className="py-1.5 px-2 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
          >
            <Layers className="w-3.5 h-3.5" /> Merge PDF
          </button>
          <input ref={mergeInputRef} type="file" multiple accept=".pdf,application/pdf" className="hidden" onChange={handleMergePdfs} />

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="py-1.5 px-2 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
          >
            <ImageIcon className="w-3.5 h-3.5" /> Img to PDF
          </button>
          <input ref={imageInputRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleImageToPdf} />
        </div>

        <button
          type="button"
          onClick={handleCreateSamplePdf}
          className="w-full py-2 px-3 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Generate Sample PDF
        </button>

        {pdfDoc && numPages > 0 && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Pages ({numPages})
            </div>
            <div className="grid grid-cols-3 lg:grid-cols-2 gap-2">
              {Array.from({ length: numPages }, (_, idx) => idx + 1).map((p) => (
                <PdfPageThumb
                  key={p}
                  pdfDoc={pdfDoc}
                  pageNumber={p}
                  active={pageNum === p}
                  onSelect={() => setPageNum(p)}
                />
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">PDFs in SOUL Drive</div>
          {drivePdfs.length === 0 ? (
            <p className="text-xs text-slate-400">No PDF files uploaded to Drive yet.</p>
          ) : (
            <div className="space-y-1">
              {drivePdfs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenDrivePdf(item)}
                  className="w-full text-left px-2.5 py-1.5 rounded-md text-xs hover:bg-slate-100 dark:hover:bg-slate-800 truncate"
                >
                  {item.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {pdfDoc ? (
          <>
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-2 text-xs no-print">
              <div className="font-semibold truncate max-w-[160px]">{fileName}</div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1">
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="Find..."
                    className="w-28 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  />
                  <button type="button" onClick={handleSearch} aria-label="Search PDF" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <Search className="w-3.5 h-3.5" />
                  </button>
                  {searchMatches.length > 0 && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-[#0078D4] font-medium tabular-nums">
                        {searchMatches.length}
                      </span>
                      <button type="button" onClick={() => jumpMatch(-1)} aria-label="Previous match" className="p-1 rounded border border-slate-300 dark:border-slate-700">
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <button type="button" onClick={() => jumpMatch(1)} aria-label="Next match" className="p-1 rounded border border-slate-300 dark:border-slate-700">
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setPageNum((p) => Math.max(1, p - 1))} aria-label="Previous page" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 tabular-nums">{pageNum}/{numPages}</span>
                  <button type="button" onClick={() => setPageNum((p) => Math.min(numPages, p + 1))} aria-label="Next page" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))} aria-label="Zoom out" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1 tabular-nums">{Math.round(scale * 100)}%</span>
                  <button type="button" onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))} aria-label="Zoom in" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button type="button" onClick={handleFitWidth} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap">
                  <Maximize2 className="w-3.5 h-3.5" /> Fit
                </button>
                <button type="button" onClick={() => setRotation((r) => (r + 90) % 360)} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap">
                  <RotateCw className="w-3.5 h-3.5" /> Rotate
                </button>

                {/* Page Reorder & Split */}
                <button type="button" title="Move page earlier" disabled={pageNum <= 1} onClick={() => handleReorderPage(-1)} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" title="Move page later" disabled={pageNum >= numPages} onClick={() => handleReorderPage(1)} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button type="button" title="Delete current page" disabled={numPages <= 1} onClick={handleDeleteCurrentPage} className="p-1.5 rounded border border-slate-300 dark:border-slate-700 text-red-500 disabled:opacity-40">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => setShowSplitBar((v) => !v)} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap">
                  <Scissors className="w-3.5 h-3.5" /> Split
                </button>

                {/* Annotate tools */}
                <button
                  type="button"
                  onClick={() => setAnnotTool((t) => (t === 'text' ? 'none' : 'text'))}
                  className={`px-2 py-1.5 rounded border flex items-center gap-1 whitespace-nowrap ${
                    annotTool === 'text' ? 'border-[#D13438] bg-red-50 dark:bg-red-950/30 text-[#D13438]' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" /> Note
                </button>
                <button
                  type="button"
                  onClick={() => setAnnotTool((t) => (t === 'highlight' ? 'none' : 'highlight'))}
                  className={`px-2 py-1.5 rounded border flex items-center gap-1 whitespace-nowrap ${
                    annotTool === 'highlight' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-700' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" /> Highlight
                </button>

                <button
                  type="button"
                  onClick={() => setShowTextDrawer((v) => !v)}
                  className={`px-2 py-1.5 rounded border flex items-center gap-1 whitespace-nowrap ${
                    showTextDrawer ? 'border-[#D13438] text-[#D13438] bg-red-50 dark:bg-red-950/30' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" /> Text
                </button>
                <button type="button" onClick={handleExportPagePng} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap">
                  <ImageIcon className="w-3.5 h-3.5" /> PNG
                </button>
                <button type="button" onClick={handleDownloadAnnotatedPdf} className="px-2.5 py-1.5 rounded bg-[#D13438] text-white flex items-center gap-1 whitespace-nowrap">
                  <Download className="w-3.5 h-3.5" /> Save PDF
                </button>
                <button type="button" onClick={() => window.print()} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap">
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </div>
            </div>

            {annotTool !== 'none' && (
              <div className="px-4 py-1.5 bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900 flex flex-wrap items-center gap-2 text-xs no-print">
                <span className="font-semibold text-[#D13438]">
                  Click anywhere on the PDF page to place {annotTool === 'text' ? 'text note' : 'highlight box'}:
                </span>
                {annotTool === 'text' && (
                  <input
                    type="text"
                    value={pendingNoteText}
                    onChange={(e) => setPendingNoteText(e.target.value)}
                    className="px-2.5 py-1 rounded border border-red-300 bg-white dark:bg-[#141821]"
                  />
                )}
                <button type="button" onClick={() => setAnnotTool('none')} className="ml-auto text-slate-500 hover:underline">Done</button>
              </div>
            )}

            {showSplitBar && (
              <div className="px-4 py-2 bg-slate-50 dark:bg-[#181D27] border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs no-print">
                <span>Extract Page Range (e.g. 1-2):</span>
                <input
                  type="text"
                  value={splitRange}
                  onChange={(e) => setSplitRange(e.target.value)}
                  className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017] font-mono"
                />
                <button type="button" onClick={handleSplitRange} className="px-3 py-1 rounded bg-[#D13438] text-white font-medium">
                  Export Range PDF
                </button>
                <button type="button" onClick={() => setShowSplitBar(false)} className="ml-auto text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {statusNotice && (
              <div className="px-4 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs">
                {statusNotice}
              </div>
            )}

            <div className="flex-1 flex min-h-0">
              <div ref={viewportWrapRef} className="flex-1 overflow-auto p-6 flex justify-center">
                <div
                  onClick={handleCanvasClick}
                  className={`relative self-start shadow-lg bg-white rounded ${annotTool !== 'none' ? 'cursor-crosshair' : ''}`}
                >
                  <canvas ref={canvasRef} className="block rounded" />
                  {pageAnnotations.map((ann) => (
                    <div
                      key={ann.id}
                      style={{ left: `${ann.xRatio * 100}%`, top: `${ann.yRatio * 100}%` }}
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute flex items-center gap-1 ${
                        ann.kind === 'highlight'
                          ? 'w-28 h-5 bg-amber-300/50 border border-amber-400/70 rounded-xs'
                          : 'px-2 py-0.5 rounded bg-red-50/95 border border-red-300 text-[#D13438] text-xs font-bold shadow-xs'
                      }`}
                    >
                      {ann.kind === 'text' && <span>{ann.text}</span>}
                      <button
                        type="button"
                        aria-label="Remove annotation"
                        onClick={() => setAnnotations((prev) => prev.filter((a) => a.id !== ann.id))}
                        className="ml-auto text-slate-500 hover:text-red-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {showTextDrawer && (
                <div className="w-80 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 flex flex-col gap-3 no-print">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Extracted Text (Page {pageNum})</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(extractedText);
                          setCopiedText(true);
                          setTimeout(() => setCopiedText(false), 1500);
                        }}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"
                      >
                        {copiedText ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        {copiedText ? 'Copied' : 'Copy'}
                      </button>
                      <button type="button" aria-label="Close text drawer" onClick={() => setShowTextDrawer(false)} className="text-slate-400">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap bg-slate-50 dark:bg-[#0D1017] p-3 rounded border border-slate-200 dark:border-slate-800">
                    {extractedText || 'No selectable text found on this page.'}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#D13438]/10 text-[#D13438] flex items-center justify-center mb-3">
              <FileSearch className="w-6 h-6" />
            </div>
            <h2 className="font-display text-lg font-semibold">SOUL PDF Studio</h2>
            <p className="text-sm text-slate-500 mt-1 mb-4 max-w-md">
              Open a PDF from your device or SOUL Drive, merge/split/reorder pages, convert images to PDF, annotate highlights &amp; text notes, and export annotated PDFs or PNGs.
            </p>
            {error && <p className="text-xs text-red-500 mb-3">{error}</p>}
            <button type="button" onClick={handleCreateSamplePdf} className="px-4 py-2 rounded-md bg-[#D13438] hover:bg-[#B4282C] text-white text-xs font-medium">
              Open Sample PDF
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
