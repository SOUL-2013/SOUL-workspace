import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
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
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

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

export function SoulPdf() {
  const [drivePdfs, setDrivePdfs] = useState<DrivePdfItem[]>([]);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState('');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [rotation, setRotation] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [extractedText, setExtractedText] = useState('');
  const [showTextDrawer, setShowTextDrawer] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [error, setError] = useState('');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportWrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiFetch<{ items: DrivePdfItem[] }>('/api/drive')
      .then((res) => {
        setDrivePdfs(res.items.filter((i) => i.name.toLowerCase().endsWith('.pdf')));
      })
      .catch(() => {});
  }, []);

  const loadFromBytes = async (bytes: Uint8Array, name: string) => {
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
  };

  const handleOpenDrivePdf = async (item: DrivePdfItem) => {
    const res = await fetch(`/api/drive/download/${item.id}`, { credentials: 'include' });
    const buf = await res.arrayBuffer();
    loadFromBytes(new Uint8Array(buf), item.name);
  };

  const handleCreateSamplePdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text('SOUL WORKSPACE — Executive Briefing', 20, 28);
    doc.setFontSize(12);
    doc.text('Page 1: Generated locally with jsPDF and rendered via PDF.js.', 20, 46);
    doc.text('Includes Fit Width, 90-degree Page Rotation, and Text Extraction.', 20, 56);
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

  const handleDownload = () => {
    if (!pdfBytes) return;
    const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName || 'document.pdf';
    a.click();
  };

  const handleExportSummaryPdf = () => {
    if (!pdfDoc) return;
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    doc.setFontSize(16);
    doc.text(`Extracted Summary — ${fileName || 'PDF Document'}`, 44, 52);
    doc.setFontSize(10);
    doc.text(`Page ${pageNum} of ${numPages}`, 44, 70);
    doc.setFontSize(11);
    const wrapped = doc.splitTextToSize(extractedText || 'No selectable text on this page.', 520);
    doc.text(wrapped, 44, 96);
    doc.save(`${(fileName || 'document').replace(/\.pdf$/i, '')}-summary-p${pageNum}.pdf`);
  };

  const jumpMatch = (dir: -1 | 1) => {
    if (searchMatches.length === 0) return;
    const idx = searchMatches.indexOf(pageNum);
    const nextIdx = idx === -1 ? 0 : (idx + dir + searchMatches.length) % searchMatches.length;
    setPageNum(searchMatches[nextIdx]);
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-4 no-print shrink-0 overflow-y-auto">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2 px-3 rounded-md bg-[#D13438] hover:bg-[#B4282C] text-white text-xs font-medium flex items-center justify-center gap-2"
        >
          <Upload className="w-4 h-4" /> Open Local PDF
        </button>
        <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleUpload} />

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
                <button
                  key={p}
                  type="button"
                  onClick={() => setPageNum(p)}
                  className={`py-2 px-2 rounded-md border text-xs font-medium tabular-nums transition ${
                    pageNum === p
                      ? 'border-[#D13438] bg-red-50 dark:bg-red-950/30 text-[#D13438] dark:text-red-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Page {p}
                </button>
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
              <div className="font-semibold truncate max-w-[180px]">{fileName}</div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1">
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="Find in PDF..."
                    className="w-32 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  />
                  <button type="button" onClick={handleSearch} aria-label="Search PDF" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <Search className="w-3.5 h-3.5" />
                  </button>
                  {searchMatches.length > 0 && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-[#0078D4] font-medium tabular-nums">
                        {searchMatches.length} match{searchMatches.length === 1 ? '' : 'es'}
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
                  <span className="px-2 tabular-nums">{pageNum} / {numPages}</span>
                  <button type="button" onClick={() => setPageNum((p) => Math.min(numPages, p + 1))} aria-label="Next page" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))))} aria-label="Zoom out" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1.5 tabular-nums">{Math.round(scale * 100)}%</span>
                  <button type="button" onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))} aria-label="Zoom in" className="p-1.5 rounded border border-slate-300 dark:border-slate-700">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button type="button" onClick={handleFitWidth} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Maximize2 className="w-3.5 h-3.5" /> Fit Width
                </button>
                <button type="button" onClick={() => setRotation((r) => (r + 90) % 360)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0">
                  <RotateCw className="w-3.5 h-3.5" /> Rotate
                </button>
                <button
                  type="button"
                  onClick={() => setShowTextDrawer((v) => !v)}
                  className={`px-2.5 py-1.5 rounded border flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    showTextDrawer ? 'border-[#D13438] text-[#D13438] bg-red-50 dark:bg-red-950/30' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" /> Extract Text
                </button>
                <button type="button" onClick={handleDownload} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button type="button" onClick={handleExportSummaryPdf} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0">
                  <FileText className="w-3.5 h-3.5" /> Summary PDF
                </button>
                <button type="button" onClick={() => window.print()} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </div>
            </div>

            <div className="flex-1 flex min-h-0">
              <div ref={viewportWrapRef} className="flex-1 overflow-auto p-6 flex justify-center">
                <canvas ref={canvasRef} className="shadow-lg bg-white rounded self-start" />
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
            <h2 className="font-display text-lg font-semibold">SOUL PDF Inspector</h2>
            <p className="text-sm text-slate-500 mt-1 mb-4 max-w-md">
              Open a PDF from your device or SOUL Drive, or generate a multi-page sample PDF with page rotation, fit-width scaling, and text extraction.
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
