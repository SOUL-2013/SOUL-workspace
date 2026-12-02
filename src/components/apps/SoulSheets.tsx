import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus,
  Trash2,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Download,
  Upload,
  BarChart3,
  Undo2,
  Redo2,
  ArrowUpDown,
  Search,
  Table2,
  Snowflake,
  Grid,
  Combine,
  Sparkles,
  Pencil,
  Check,
  X,
  Home,
  Lock,
  Unlock,
  Tag,
  ShieldCheck,
  Printer,
  Layers,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { SoulAppLogo } from '../common/SoulAppLogo';
import {
  buildPivotSummary,
  colIndexToLetter,
  evaluateSheet,
  formatCellRef,
  parseCellRef,
  smartAutoFillValue,
  type CellData,
  type CellMap,
  type ConditionalRule,
  type SheetTab,
} from '../../utils/spreadsheetEngine';

interface Workbook {
  id: string;
  title: string;
  sheets: SheetTab[];
  namedRanges?: Record<string, string>;
  protectedSheets?: string[];
  updated_at: string;
}

type SheetTemplateCategory = 'Recommended' | 'Budgets' | 'Lists' | 'Calendars' | 'Schedules' | 'Invoices';

interface SheetTemplateDef {
  key: string;
  title: string;
  subtitle: string;
  category: Exclude<SheetTemplateCategory, 'Recommended'>;
  accent: string;
  previewRows: Array<[string, string, string]>;
  sheets: SheetTab[];
}

const SHEETS_TEMPLATES: SheetTemplateDef[] = [
  {
    key: 'monthly-budget',
    title: 'Monthly Household & Ops Budget',
    subtitle: 'Automated variance & =SUM formulas',
    category: 'Budgets',
    accent: '#107C41',
    previewRows: [
      ['Category', 'Planned', 'Actual'],
      ['Cloud Infra', '$2,400', '$2,180'],
      ['Design Ops', '$1,600', '$1,520'],
      ['Total', '=SUM(B2:B3)', '$3,700'],
    ],
    sheets: [
      {
        id: 'budget-main',
        name: 'Monthly Budget',
        frozenRows: 1,
        cells: {
          A1: { raw: 'Expense Category', bold: true, bg: '#107C41', color: '#ffffff' },
          B1: { raw: 'Planned', bold: true, align: 'right', bg: '#107C41', color: '#ffffff' },
          C1: { raw: 'Actual', bold: true, align: 'right', bg: '#107C41', color: '#ffffff' },
          D1: { raw: 'Variance', bold: true, align: 'right', bg: '#107C41', color: '#ffffff' },
          A2: { raw: 'Cloud Infrastructure' },
          B2: { raw: '2400', numFormat: 'currency', align: 'right' },
          C2: { raw: '2180', numFormat: 'currency', align: 'right' },
          D2: { raw: '=B2-C2', numFormat: 'currency', align: 'right' },
          A3: { raw: 'Design & Research' },
          B3: { raw: '1600', numFormat: 'currency', align: 'right' },
          C3: { raw: '1520', numFormat: 'currency', align: 'right' },
          D3: { raw: '=B3-C3', numFormat: 'currency', align: 'right' },
          A4: { raw: 'Marketing & Events' },
          B4: { raw: '1250', numFormat: 'currency', align: 'right' },
          C4: { raw: '1100', numFormat: 'currency', align: 'right' },
          D4: { raw: '=B4-C4', numFormat: 'currency', align: 'right' },
          A5: { raw: 'Total Budget', bold: true, bg: '#ECFDF5' },
          B5: { raw: '=SUM(B2:B4)', bold: true, numFormat: 'currency', align: 'right', bg: '#ECFDF5' },
          C5: { raw: '=SUM(C2:C4)', bold: true, numFormat: 'currency', align: 'right', bg: '#ECFDF5' },
          D5: { raw: '=SUM(D2:D4)', bold: true, numFormat: 'currency', align: 'right', bg: '#ECFDF5' },
        },
      },
    ],
  },
  {
    key: 'client-invoice',
    title: 'Service Invoice Calculator',
    subtitle: 'Dynamic line totals & subtotal formula',
    category: 'Invoices',
    accent: '#0E6B47',
    previewRows: [
      ['Item', 'Qty', 'Total'],
      ['Architecture', '16', '$3,200'],
      ['API Setup', '10', '$2,000'],
      ['Balance Due', '', '$5,200'],
    ],
    sheets: [
      {
        id: 'invoice-main',
        name: 'Invoice',
        frozenRows: 1,
        cells: {
          A1: { raw: 'Line Item Description', bold: true, bg: '#0E6B47', color: '#ffffff' },
          B1: { raw: 'Hours', bold: true, align: 'right', bg: '#0E6B47', color: '#ffffff' },
          C1: { raw: 'Rate', bold: true, align: 'right', bg: '#0E6B47', color: '#ffffff' },
          D1: { raw: 'Line Total', bold: true, align: 'right', bg: '#0E6B47', color: '#ffffff' },
          A2: { raw: 'Platform Architecture Advisory' },
          B2: { raw: '16', numFormat: 'number', align: 'right' },
          C2: { raw: '200', numFormat: 'currency', align: 'right' },
          D2: { raw: '=B2*C2', numFormat: 'currency', align: 'right' },
          A3: { raw: 'Cloud Database Deployment' },
          B3: { raw: '10', numFormat: 'number', align: 'right' },
          C3: { raw: '200', numFormat: 'currency', align: 'right' },
          D3: { raw: '=B3*C3', numFormat: 'currency', align: 'right' },
          A4: { raw: 'Total Balance Due', bold: true, bg: '#ECFDF5' },
          B4: { raw: '=SUM(B2:B3)', bold: true, numFormat: 'number', align: 'right', bg: '#ECFDF5' },
          C4: { raw: '' },
          D4: { raw: '=SUM(D2:D3)', bold: true, numFormat: 'currency', align: 'right', bg: '#ECFDF5' },
        },
      },
    ],
  },
  {
    key: 'project-schedule',
    title: 'Sprint Delivery Schedule',
    subtitle: 'Track milestones, owners & hours',
    category: 'Schedules',
    accent: '#15803D',
    previewRows: [
      ['Milestone', 'Owner', 'Hours'],
      ['Auth Hardening', 'Core', '24'],
      ['UI Polish', 'Design', '18'],
      ['Total Sprint', '', '42'],
    ],
    sheets: [
      {
        id: 'schedule-main',
        name: 'Sprint Tracker',
        frozenRows: 1,
        cells: {
          A1: { raw: 'Milestone', bold: true, bg: '#15803D', color: '#ffffff' },
          B1: { raw: 'Owner', bold: true, bg: '#15803D', color: '#ffffff' },
          C1: { raw: 'Target Day', bold: true, align: 'center', bg: '#15803D', color: '#ffffff' },
          D1: { raw: 'Est. Hours', bold: true, align: 'right', bg: '#15803D', color: '#ffffff' },
          A2: { raw: 'Authentication & Session Audit' },
          B2: { raw: 'Platform Team' },
          C2: { raw: 'Day 2', align: 'center' },
          D2: { raw: '24', numFormat: 'number', align: 'right' },
          A3: { raw: 'Fluent SVG System & Portals' },
          B3: { raw: 'Design Engineering' },
          C3: { raw: 'Day 4', align: 'center' },
          D3: { raw: '18', numFormat: 'number', align: 'right' },
          A4: { raw: 'Total Sprint Effort', bold: true, bg: '#F0FDF4' },
          D4: { raw: '=SUM(D2:D3)', bold: true, numFormat: 'number', align: 'right', bg: '#F0FDF4' },
        },
      },
    ],
  },
  {
    key: 'asset-list',
    title: 'Team Asset & License List',
    subtitle: 'Structured seat allocation ledger',
    category: 'Lists',
    accent: '#047857',
    previewRows: [
      ['Software / Asset', 'Seats', 'Monthly'],
      ['Workspace Pro', '25', '$500'],
      ['Cloud Storage', '10', '$190'],
      ['Total Spend', '', '$690'],
    ],
    sheets: [
      {
        id: 'list-main',
        name: 'Licenses',
        frozenRows: 1,
        cells: {
          A1: { raw: 'License / Asset', bold: true, bg: '#047857', color: '#ffffff' },
          B1: { raw: 'Active Seats', bold: true, align: 'right', bg: '#047857', color: '#ffffff' },
          C1: { raw: 'Monthly Cost', bold: true, align: 'right', bg: '#047857', color: '#ffffff' },
          A2: { raw: 'SOUL Workspace Pro' },
          B2: { raw: '25', numFormat: 'number', align: 'right' },
          C2: { raw: '500', numFormat: 'currency', align: 'right' },
          A3: { raw: 'Encrypted Backup Pool' },
          B3: { raw: '10', numFormat: 'number', align: 'right' },
          C3: { raw: '190', numFormat: 'currency', align: 'right' },
          A4: { raw: 'Total Monthly Spend', bold: true, bg: '#ECFDF5' },
          B4: { raw: '=SUM(B2:B3)', bold: true, numFormat: 'number', align: 'right', bg: '#ECFDF5' },
          C4: { raw: '=SUM(C2:C3)', bold: true, numFormat: 'currency', align: 'right', bg: '#ECFDF5' },
        },
      },
    ],
  },
  {
    key: 'weekly-calendar',
    title: 'Weekly Team Calendar Grid',
    subtitle: 'Clean Mon-Fri focus blocks',
    category: 'Calendars',
    accent: '#0F766E',
    previewRows: [
      ['Time Block', 'Mon', 'Tue'],
      ['09:30 AM', 'Standup', 'Design'],
      ['02:00 PM', 'Deep Work', 'Review'],
      ['04:30 PM', 'Sync', 'Wrap-up'],
    ],
    sheets: [
      {
        id: 'calendar-main',
        name: 'Weekly Calendar',
        frozenRows: 1,
        cells: {
          A1: { raw: 'Time', bold: true, bg: '#0F766E', color: '#ffffff' },
          B1: { raw: 'Monday', bold: true, align: 'center', bg: '#0F766E', color: '#ffffff' },
          C1: { raw: 'Tuesday', bold: true, align: 'center', bg: '#0F766E', color: '#ffffff' },
          D1: { raw: 'Wednesday', bold: true, align: 'center', bg: '#0F766E', color: '#ffffff' },
          E1: { raw: 'Thursday', bold: true, align: 'center', bg: '#0F766E', color: '#ffffff' },
          F1: { raw: 'Friday', bold: true, align: 'center', bg: '#0F766E', color: '#ffffff' },
          A2: { raw: '09:30 AM', bold: true },
          B2: { raw: 'Engineering Standup', align: 'center', bg: '#F0FDFA' },
          C2: { raw: 'UX Critique', align: 'center' },
          D2: { raw: 'Architecture Review', align: 'center', bg: '#F0FDFA' },
          E2: { raw: 'Sprint Planning', align: 'center' },
          F2: { raw: 'Demo Day', align: 'center', bg: '#F0FDFA' },
          A3: { raw: '02:00 PM', bold: true },
          B3: { raw: 'Deep Focus Block', align: 'center' },
          C3: { raw: 'Customer Feedback', align: 'center', bg: '#F0FDFA' },
          D3: { raw: 'Deep Focus Block', align: 'center' },
          E3: { raw: 'Release QA', align: 'center', bg: '#F0FDFA' },
          F3: { raw: 'Retrospective', align: 'center' },
        },
      },
    ],
  },
];

function MiniGridPreview({ rows, accent }: { rows: Array<[string, string, string]>; accent: string }) {
  return (
    <div className="w-full h-36 rounded-lg bg-white border border-slate-200 overflow-hidden shadow-xs select-none flex flex-col">
      <div className="h-5 px-2.5 flex items-center justify-between text-[10px] font-semibold text-white" style={{ backgroundColor: accent }}>
        <span>A1:C4</span>
        <span>fx</span>
      </div>
      <div className="flex-1 grid grid-rows-4 divide-y divide-slate-200 text-[10px]">
        {rows.map((r, idx) => (
          <div
            key={idx}
            className={`grid grid-cols-3 divide-x divide-slate-200 items-center px-2 ${
              idx === 0 ? 'bg-slate-100 font-semibold text-slate-700' : idx === rows.length - 1 ? 'bg-emerald-50/70 font-semibold text-emerald-900' : 'text-slate-600'
            }`}
          >
            <span className="truncate pr-1">{r[0]}</span>
            <span className="truncate px-1 text-right font-mono tabular-nums">{r[1]}</span>
            <span className="truncate pl-1 text-right font-mono tabular-nums">{r[2]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const COLS = 14;
const ROWS = 30;
type RibbonTab = 'home' | 'insert' | 'data' | 'view';

export function SoulSheets({ initialWorkbookId }: { initialWorkbookId?: string }) {
  const { user } = useAuth();
  const [workbooks, setWorkbooks] = useState<Workbook[]>([]);
  const [activeId, setActiveId] = useState('');
  const [title, setTitle] = useState('');
  const [sheets, setSheets] = useState<SheetTab[]>([]);
  const [namedRanges, setNamedRanges] = useState<Record<string, string>>({});
  const [protectedSheets, setProtectedSheets] = useState<string[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selectedCell, setSelectedCell] = useState('A1');
  const [rangeEndCell, setRangeEndCell] = useState<string | null>(null);
  const [formulaInput, setFormulaInput] = useState('');
  const [showPortal, setShowPortal] = useState(!initialWorkbookId);
  const [templateFilter, setTemplateFilter] = useState<SheetTemplateCategory>('Recommended');

  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [history, setHistory] = useState<SheetTab[][]>([]);
  const [redoStack, setRedoStack] = useState<SheetTab[][]>([]);
  const [showChart, setShowChart] = useState(false);
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('bar');
  const [chartCol, setChartCol] = useState('B');
  const [labelCol, setLabelCol] = useState('A');
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [filterText, setFilterText] = useState('');
  const [showGridlines, setShowGridlines] = useState(true);
  const [printLayout, setPrintLayout] = useState(false);
  const [rulesDrawerOpen, setRulesDrawerOpen] = useState(false);
  const [namedDrawerOpen, setNamedDrawerOpen] = useState(false);
  const [newNamedKey, setNewNamedKey] = useState('');
  const [newNamedRef, setNewNamedRef] = useState('');
  const [validationOpen, setValidationOpen] = useState(false);
  const [valRuleType, setValRuleType] = useState<'none' | 'list' | 'number'>('list');
  const [valListStr, setValListStr] = useState('Approved, Pending, Rejected');
  const [valMinStr, setValMinStr] = useState('0');
  const [valMaxStr, setValMaxStr] = useState('10000');
  const [pivotOpen, setPivotOpen] = useState(false);
  const [pivotRowCol, setPivotRowCol] = useState('A');
  const [pivotValCol, setPivotValCol] = useState('B');
  const [pivotAgg, setPivotAgg] = useState<'sum' | 'count' | 'avg' | 'min' | 'max'>('sum');
  const [sortAsc, setSortAsc] = useState(true);
  const [sheetAlert, setSheetAlert] = useState('');
  const [newRuleOp, setNewRuleOp] = useState<ConditionalRule['operator']>('gt');
  const [newRuleVal, setNewRuleVal] = useState('10000');
  const [newRuleBg, setNewRuleBg] = useState('#dcfce7');
  const [newRuleColor, setNewRuleColor] = useState('#166534');
  const [renamingIdx, setRenamingIdx] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');
  const [savingState, setSavingState] = useState<'saved' | 'saving'>('saved');

  const saveTimer = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    apiFetch<{ spreadsheets: Workbook[] }>('/api/sheets').then((res) => {
      setWorkbooks(res.spreadsheets);
      const target =
        (initialWorkbookId && res.spreadsheets.find((w) => w.id === initialWorkbookId)) ||
        res.spreadsheets[0];
      if (target) {
        openWorkbook(target, Boolean(initialWorkbookId));
      }
      if (initialWorkbookId) {
        setShowPortal(false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWorkbookId]);

  const openWorkbook = (wb: Workbook, exitPortal = false) => {
    setActiveId(wb.id);
    setTitle(wb.title);
    const loadedSheets = wb.sheets.length ? wb.sheets : [{ id: 's1', name: 'Sheet1', cells: {} }];
    setSheets(loadedSheets);
    setNamedRanges(wb.namedRanges || {});
    setProtectedSheets(wb.protectedSheets || []);
    setActiveSheetIdx(0);
    setSelectedCell('A1');
    setRangeEndCell(null);
    setFormulaInput(loadedSheets[0]?.cells['A1']?.raw || '');
    setHistory([]);
    setRedoStack([]);
    setSheetAlert('');
    if (exitPortal) {
      setShowPortal(false);
    }
  };

  const currentSheet = sheets[activeSheetIdx] || { id: 's1', name: 'Sheet1', cells: {} };
  const isSheetProtected = protectedSheets.includes(currentSheet.id);
  const evaluated = useMemo(
    () =>
      evaluateSheet(currentSheet.cells, {
        allSheets: sheets,
        activeSheetName: currentSheet.name,
        namedRanges,
      }),
    [currentSheet.cells, currentSheet.name, sheets, namedRanges]
  );

  const persistWorkbook = (
    nextTitle: string,
    nextSheets: SheetTab[],
    nextNamed: Record<string, string> = namedRanges,
    nextProtected: string[] = protectedSheets
  ) => {
    if (!activeId) return;
    setSavingState('saving');
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ spreadsheet: Workbook }>(`/api/sheets/${activeId}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: nextTitle,
            sheets: nextSheets,
            namedRanges: nextNamed,
            protectedSheets: nextProtected,
          }),
        });
        setWorkbooks((prev) => prev.map((w) => (w.id === activeId ? res.spreadsheet : w)));
      } finally {
        setSavingState('saved');
      }
    }, 350);
  };

  const commitSheets = (updater: (prev: SheetTab[]) => SheetTab[]) => {
    if (isSheetProtected) {
      setSheetAlert(`Worksheet "${currentSheet.name}" is protected. Unlock it under View -> Protect Sheet to edit.`);
      return;
    }
    setSheetAlert('');
    setHistory((h) => [...h.slice(-20), sheets]);
    setRedoStack([]);
    const next = updater(sheets);
    setSheets(next);
    persistWorkbook(title, next);
  };

  const selectionBounds = useMemo(() => {
    const start = parseCellRef(selectedCell) || { col: 0, row: 0 };
    const end = parseCellRef(rangeEndCell || selectedCell) || start;
    return {
      minCol: Math.min(start.col, end.col),
      maxCol: Math.max(start.col, end.col),
      minRow: Math.min(start.row, end.row),
      maxRow: Math.max(start.row, end.row),
    };
  }, [selectedCell, rangeEndCell]);

  const selectedRefs = useMemo(() => {
    const refs: string[] = [];
    for (let r = selectionBounds.minRow; r <= selectionBounds.maxRow; r++) {
      for (let c = selectionBounds.minCol; c <= selectionBounds.maxCol; c++) {
        refs.push(formatCellRef(c, r));
      }
    }
    return refs;
  }, [selectionBounds]);

  const updateSelectedCells = (patch: Partial<CellData>) => {
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        const nextCells: CellMap = { ...s.cells };
        for (const ref of selectedRefs) {
          const existing = nextCells[ref] || { raw: '' };
          nextCells[ref] = { ...existing, ...patch };
        }
        return { ...s, cells: nextCells };
      })
    );
  };

  const handleSelectCell = (ref: string, shiftKey = false) => {
    if (shiftKey && selectedCell) {
      setRangeEndCell(ref);
      return;
    }
    setSelectedCell(ref);
    setRangeEndCell(null);
    setFormulaInput(currentSheet.cells[ref]?.raw || '');
  };

  const handleFormulaCommit = () => {
    const existing = currentSheet.cells[selectedCell] || { raw: '' };
    if (existing.raw === formulaInput) return;
    if (isSheetProtected) {
      setSheetAlert(`Worksheet "${currentSheet.name}" is protected and cannot be edited.`);
      setFormulaInput(existing.raw);
      return;
    }
    if (existing.validation && formulaInput !== '' && !formulaInput.startsWith('=')) {
      if (existing.validation.type === 'list' && existing.validation.listValues?.length) {
        if (!existing.validation.listValues.includes(formulaInput)) {
          setSheetAlert(`Validation Error (${selectedCell}): Must be one of [${existing.validation.listValues.join(', ')}]`);
          setFormulaInput(existing.raw);
          return;
        }
      } else if (existing.validation.type === 'number') {
        const num = Number(formulaInput);
        if (
          Number.isNaN(num) ||
          (existing.validation.min !== undefined && num < existing.validation.min) ||
          (existing.validation.max !== undefined && num > existing.validation.max)
        ) {
          setSheetAlert(
            `Validation Error (${selectedCell}): Enter a number between ${existing.validation.min ?? '-∞'} and ${existing.validation.max ?? '∞'}`
          );
          setFormulaInput(existing.raw);
          return;
        }
      }
    }
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        return {
          ...s,
          cells: {
            ...s.cells,
            [selectedCell]: { ...existing, raw: formulaInput },
          },
        };
      })
    );
  };

  const handleCreateWorkbook = async (templateKey?: string) => {
    const tpl = templateKey ? SHEETS_TEMPLATES.find((t) => t.key === templateKey) : undefined;
    const res = await apiFetch<{ spreadsheet: Workbook }>('/api/sheets', {
      method: 'POST',
      body: JSON.stringify({
        title: tpl ? tpl.title : 'Untitled Workbook',
        sheets: tpl ? tpl.sheets : undefined,
      }),
    });
    setWorkbooks((prev) => [res.spreadsheet, ...prev]);
    openWorkbook(res.spreadsheet, true);
  };

  const handleDeleteWorkbook = async (id: string) => {
    await apiFetch(`/api/sheets/${id}`, { method: 'DELETE' });
    const next = workbooks.filter((w) => w.id !== id);
    setWorkbooks(next);
    if (activeId === id) {
      if (next[0]) openWorkbook(next[0]);
      else {
        setActiveId('');
        setSheets([]);
      }
    }
  };

  const handleAddTab = () => {
    const newTab: SheetTab = {
      id: `sheet-${Date.now()}`,
      name: `Sheet${sheets.length + 1}`,
      cells: {},
    };
    const next = [...sheets, newTab];
    commitSheets(() => next);
    setActiveSheetIdx(next.length - 1);
  };

  const handleDeleteTab = (idx: number) => {
    if (sheets.length <= 1) return;
    const next = sheets.filter((_, i) => i !== idx);
    commitSheets(() => next);
    setActiveSheetIdx(Math.max(0, Math.min(idx, next.length - 1)));
  };

  const handleSaveRenameTab = (idx: number) => {
    const clean = renameText.trim();
    if (clean) {
      commitSheets((prev) => prev.map((s, i) => (i === idx ? { ...s, name: clean } : s)));
    }
    setRenamingIdx(null);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, sheets]);
    setHistory((h) => h.slice(0, -1));
    setSheets(prev);
    persistWorkbook(title, prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, sheets]);
    setRedoStack((r) => r.slice(0, -1));
    setSheets(next);
    persistWorkbook(title, next);
  };

  const handleToggleMerge = () => {
    const { minCol, maxCol, minRow, maxRow } = selectionBounds;
    const topLeft = formatCellRef(minCol, minRow);
    const current = currentSheet.cells[topLeft];
    if ((current?.colSpan && current.colSpan > 1) || (current?.rowSpan && current.rowSpan > 1)) {
      commitSheets((prev) =>
        prev.map((s, idx) =>
          idx !== activeSheetIdx
            ? s
            : {
                ...s,
                cells: {
                  ...s.cells,
                  [topLeft]: { ...(s.cells[topLeft] || { raw: '' }), colSpan: undefined, rowSpan: undefined },
                },
              }
        )
      );
      return;
    }
    const colSpan = maxCol - minCol + 1;
    const rowSpan = maxRow - minRow + 1;
    if (colSpan === 1 && rowSpan === 1) return;
    commitSheets((prev) =>
      prev.map((s, idx) =>
        idx !== activeSheetIdx
          ? s
          : {
              ...s,
              cells: {
                ...s.cells,
                [topLeft]: { ...(s.cells[topLeft] || { raw: '' }), colSpan, rowSpan },
              },
            }
      )
    );
  };

  const handleInsertRow = () => {
    const targetRow = (parseCellRef(selectedCell)?.row ?? 0) + 1;
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        const nextCells: CellMap = {};
        for (const [k, v] of Object.entries(s.cells)) {
          const parsed = parseCellRef(k);
          if (!parsed) continue;
          const destRow = parsed.row >= targetRow ? parsed.row + 1 : parsed.row;
          if (destRow < ROWS) {
            nextCells[formatCellRef(parsed.col, destRow)] = v;
          }
        }
        return { ...s, cells: nextCells };
      })
    );
  };

  const handleDeleteRow = () => {
    const targetRow = parseCellRef(selectedCell)?.row ?? 0;
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        const nextCells: CellMap = {};
        for (const [k, v] of Object.entries(s.cells)) {
          const parsed = parseCellRef(k);
          if (!parsed || parsed.row === targetRow) continue;
          const destRow = parsed.row > targetRow ? parsed.row - 1 : parsed.row;
          nextCells[formatCellRef(parsed.col, destRow)] = v;
        }
        return { ...s, cells: nextCells };
      })
    );
  };

  const handleInsertCol = () => {
    const targetCol = (parseCellRef(selectedCell)?.col ?? 0) + 1;
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        const nextCells: CellMap = {};
        for (const [k, v] of Object.entries(s.cells)) {
          const parsed = parseCellRef(k);
          if (!parsed) continue;
          const destCol = parsed.col >= targetCol ? parsed.col + 1 : parsed.col;
          if (destCol < COLS) {
            nextCells[formatCellRef(destCol, parsed.row)] = v;
          }
        }
        return { ...s, cells: nextCells };
      })
    );
  };

  const handleDeleteCol = () => {
    const targetCol = parseCellRef(selectedCell)?.col ?? 0;
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        const nextCells: CellMap = {};
        for (const [k, v] of Object.entries(s.cells)) {
          const parsed = parseCellRef(k);
          if (!parsed || parsed.col === targetCol) continue;
          const destCol = parsed.col > targetCol ? parsed.col - 1 : parsed.col;
          nextCells[formatCellRef(destCol, parsed.row)] = v;
        }
        return { ...s, cells: nextCells };
      })
    );
  };

  const handleAutoFillDown = () => {
    const match = /^([A-Z]+)(\d+)$/.exec(selectedCell);
    if (!match) return;
    const col = match[1];
    const startRow = parseInt(match[2], 10);
    const sourceRaw = currentSheet.cells[selectedCell]?.raw || '';
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        const nextCells: CellMap = { ...s.cells };
        for (let offset = 1; offset <= 4; offset++) {
          const targetRef = `${col}${startRow + offset}`;
          nextCells[targetRef] = {
            ...(s.cells[selectedCell] || { raw: '' }),
            raw: smartAutoFillValue(sourceRaw, offset, 0, offset),
          };
        }
        return { ...s, cells: nextCells };
      })
    );
  };

  const handleSortBySelectedCol = (asc = sortAsc) => {
    const match = /^([A-Z]+)(\d+)$/.exec(selectedCell);
    if (!match) return;
    const colLetter = match[1];
    const rowData: Array<{ rowIdx: number; sortVal: string; rowCells: Record<number, CellData> }> = [];
    for (let r = 1; r < ROWS; r++) {
      let hasContent = false;
      const rowCells: Record<number, CellData> = {};
      for (let c = 0; c < COLS; c++) {
        const ref = formatCellRef(c, r);
        if (currentSheet.cells[ref]?.raw) {
          hasContent = true;
          rowCells[c] = currentSheet.cells[ref];
        }
      }
      if (hasContent) {
        const keyRef = `${colLetter}${r + 1}`;
        rowData.push({
          rowIdx: r,
          sortVal: String(evaluated[keyRef]?.value ?? currentSheet.cells[keyRef]?.raw ?? ''),
          rowCells,
        });
      }
    }
    rowData.sort((a, b) =>
      asc
        ? a.sortVal.localeCompare(b.sortVal, undefined, { numeric: true })
        : b.sortVal.localeCompare(a.sortVal, undefined, { numeric: true })
    );
    setSortAsc(!asc);
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        const nextCells: CellMap = {};
        for (let c = 0; c < COLS; c++) {
          const hRef = formatCellRef(c, 0);
          if (s.cells[hRef]) nextCells[hRef] = s.cells[hRef];
        }
        rowData.forEach((item, i) => {
          const targetRow = i + 1;
          for (let c = 0; c < COLS; c++) {
            if (item.rowCells[c]) {
              nextCells[formatCellRef(c, targetRow)] = item.rowCells[c];
            }
          }
        });
        return { ...s, cells: nextCells };
      })
    );
  };

  const handleFindReplace = () => {
    if (!findQuery) return;
    commitSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSheetIdx) return s;
        const nextCells: CellMap = {};
        for (const [k, v] of Object.entries(s.cells)) {
          nextCells[k] = {
            ...v,
            raw: v.raw.replaceAll(findQuery, replaceQuery),
          };
        }
        return { ...s, cells: nextCells };
      })
    );
  };

  const handleAddConditionalRule = (e: React.FormEvent) => {
    e.preventDefault();
    const targetRange = rangeEndCell
      ? `${formatCellRef(selectionBounds.minCol, selectionBounds.minRow)}:${formatCellRef(selectionBounds.maxCol, selectionBounds.maxRow)}`
      : `${selectedCell}:${selectedCell}`;
    const rule: ConditionalRule = {
      id: `rule-${Date.now()}`,
      range: targetRange,
      operator: newRuleOp,
      value: newRuleVal,
      bg: newRuleBg,
      color: newRuleColor,
    };
    commitSheets((prev) =>
      prev.map((s, idx) =>
        idx !== activeSheetIdx
          ? s
          : { ...s, conditionalRules: [...(s.conditionalRules || []), rule] }
      )
    );
  };

  const handleRemoveRule = (ruleId: string) => {
    commitSheets((prev) =>
      prev.map((s, idx) =>
        idx !== activeSheetIdx
          ? s
          : { ...s, conditionalRules: (s.conditionalRules || []).filter((r) => r.id !== ruleId) }
      )
    );
  };

  const getConditionalStyle = (col: number, row: number, val: unknown): { bg?: string; color?: string } => {
    const rules = currentSheet.conditionalRules || [];
    for (const rule of rules) {
      const [sStr, eStr] = rule.range.split(':');
      const s = parseCellRef(sStr || '');
      const e = parseCellRef(eStr || sStr || '');
      if (!s || !e) continue;
      const inRange =
        col >= Math.min(s.col, e.col) &&
        col <= Math.max(s.col, e.col) &&
        row >= Math.min(s.row, e.row) &&
        row <= Math.max(s.row, e.row);
      if (!inRange) continue;

      const numVal = typeof val === 'number' ? val : Number(val);
      const targetNum = Number(rule.value);
      let matched = false;
      if (rule.operator === 'gt' && !Number.isNaN(numVal) && !Number.isNaN(targetNum)) {
        matched = numVal > targetNum;
      } else if (rule.operator === 'lt' && !Number.isNaN(numVal) && !Number.isNaN(targetNum)) {
        matched = numVal < targetNum;
      } else if (rule.operator === 'eq') {
        matched = String(val ?? '') === rule.value;
      } else if (rule.operator === 'contains') {
        matched = String(val ?? '').toLowerCase().includes(rule.value.toLowerCase());
      }
      if (matched) return { bg: rule.bg, color: rule.color };
    }
    return {};
  };

  const handleExportXlsx = (format: 'xlsx' | 'csv') => {
    const aoa: (string | number | boolean)[][] = [];
    for (let r = 0; r < ROWS; r++) {
      const row: (string | number | boolean)[] = [];
      for (let c = 0; c < COLS; c++) {
        const ref = formatCellRef(c, r);
        const ev = evaluated[ref];
        row.push(ev ? ev.value : '');
      }
      aoa.push(row);
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, currentSheet.name || 'Sheet1');
    XLSX.writeFile(wb, `${title || 'workbook'}.${format}`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const importedSheets: SheetTab[] = wb.SheetNames.map((name, i) => {
      const sheet = wb.Sheets[name];
      const aoa = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, { header: 1 });
      const cells: CellMap = {};
      aoa.slice(0, ROWS).forEach((row, r) => {
        row.slice(0, COLS).forEach((val, c) => {
          if (val !== undefined && val !== null && val !== '') {
            cells[formatCellRef(c, r)] = { raw: String(val) };
          }
        });
      });
      return { id: `imp-${i}-${Date.now()}`, name, cells };
    });
    const res = await apiFetch<{ spreadsheet: Workbook }>('/api/sheets', {
      method: 'POST',
      body: JSON.stringify({ title: file.name.replace(/\.[^.]+$/, ''), sheets: importedSheets }),
    });
    setWorkbooks((prev) => [res.spreadsheet, ...prev]);
    openWorkbook(res.spreadsheet, true);
  };

  const activeCellObj = currentSheet.cells[selectedCell] || { raw: '' };

  // Merged cell skip map
  const coveredCells = useMemo(() => {
    const set = new Set<string>();
    for (const [ref, cell] of Object.entries(currentSheet.cells)) {
      const cs = cell.colSpan || 1;
      const rs = cell.rowSpan || 1;
      if (cs <= 1 && rs <= 1) continue;
      const origin = parseCellRef(ref);
      if (!origin) continue;
      for (let r = origin.row; r < origin.row + rs; r++) {
        for (let c = origin.col; c < origin.col + cs; c++) {
          if (r === origin.row && c === origin.col) continue;
          set.add(formatCellRef(c, r));
        }
      }
    }
    return set;
  }, [currentSheet.cells]);

  // Live status bar metrics across selection
  const selectionStats = useMemo(() => {
    const nums: number[] = [];
    let nonEmpty = 0;
    for (const ref of selectedRefs) {
      const ev = evaluated[ref];
      if (ev && ev.display !== '') nonEmpty++;
      if (ev && typeof ev.value === 'number') nums.push(ev.value);
    }
    const sum = nums.reduce((a, b) => a + b, 0);
    const avg = nums.length ? sum / nums.length : 0;
    const min = nums.length ? Math.min(...nums) : 0;
    const max = nums.length ? Math.max(...nums) : 0;
    return { count: nonEmpty, numCount: nums.length, sum, avg, min, max };
  }, [selectedRefs, evaluated]);

  // Chart series
  const chartSeries = useMemo(() => {
    const pts: Array<{ label: string; value: number }> = [];
    for (let r = 1; r < ROWS; r++) {
      const lRef = `${labelCol}${r + 1}`;
      const vRef = `${chartCol}${r + 1}`;
      const lbl = String(evaluated[lRef]?.display || currentSheet.cells[lRef]?.raw || '');
      const val = evaluated[vRef]?.value;
      if (lbl && typeof val === 'number') {
        pts.push({ label: lbl, value: val });
      }
    }
    return pts;
  }, [chartCol, labelCol, evaluated, currentSheet.cells]);

  const selectionLabel = rangeEndCell
    ? `${formatCellRef(selectionBounds.minCol, selectionBounds.minRow)}:${formatCellRef(selectionBounds.maxCol, selectionBounds.maxRow)}`
    : selectedCell;

  const firstName = (user?.display_name || user?.username || 'there').split(/\s+/)[0];

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Workbooks List */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-col shrink-0">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowPortal(true)}
            className="flex items-center gap-2 hover:opacity-85 transition-opacity min-w-0"
          >
            <SoulAppLogo id="sheets" size={22} />
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 truncate">
              Workbooks
            </span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Import XLSX or CSV"
              onClick={() => fileRef.current?.click()}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImportFile} />
            <button
              type="button"
              onClick={() => handleCreateWorkbook()}
              className="flex items-center gap-1 px-2 py-1 rounded bg-[#107C41] hover:bg-[#0C6132] text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> New
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {workbooks.map((wb) => (
            <div
              key={wb.id}
              className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                !showPortal && activeId === wb.id
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 ring-1 ring-inset ring-emerald-500/25'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <button
                type="button"
                onClick={() => openWorkbook(wb, true)}
                className="flex items-center gap-2 min-w-0 flex-1 text-left"
              >
                <Table2 className="w-4 h-4 text-[#107C41] dark:text-emerald-400 shrink-0" />
                <span className="text-xs font-semibold truncate">{wb.title}</span>
              </button>
              <button
                type="button"
                aria-label={`Delete ${wb.title}`}
                onClick={() => handleDeleteWorkbook(wb.id)}
                className="p-1 text-slate-400 hover:text-red-500"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </aside>

      {/* Main Excel Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {showPortal ? (
          <div className="flex-1 overflow-y-auto px-6 py-8 bg-[#FAF9F8] dark:bg-[#141414]">
            <div className="max-w-5xl mx-auto space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <SoulAppLogo id="sheets" size={44} />
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight">Welcome, {firstName}</h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Create spreadsheets, analyze live formulas, or launch a financial workbook template.
                    </p>
                  </div>
                </div>
                {activeId && (
                  <button
                    type="button"
                    onClick={() => setShowPortal(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1F1F1F] hover:border-[#107C41] text-xs font-medium"
                  >
                    Back to {title || 'Workbook'}
                  </button>
                )}
              </div>

              {/* Start Strip */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
                <button
                  type="button"
                  onClick={() => handleCreateWorkbook()}
                  className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#107C41] hover:shadow-md transition-all text-left flex flex-col justify-between gap-4"
                >
                  <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#107C41] dark:text-emerald-400 flex items-center justify-center">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold group-hover:text-[#107C41]">Create blank workbook</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Formula grid with live charts</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#107C41] hover:shadow-md transition-all text-left flex flex-col justify-between gap-4"
                >
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Upload a file</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Import .xlsx, .xls, or .csv</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleCreateWorkbook('monthly-budget')}
                  className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#107C41] hover:shadow-md transition-all text-left flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#107C41] dark:text-emerald-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Quick Starter</span>
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Launch Monthly Budget</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Auto-calculates variance & totals</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleCreateWorkbook('client-invoice')}
                  className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#107C41] hover:shadow-md transition-all text-left flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#107C41] dark:text-emerald-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Quick Starter</span>
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Create Service Invoice</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pre-wired hours x rate formulas</div>
                  </div>
                </button>
              </div>

              {/* Jump Back In */}
              {workbooks.length > 0 && (
                <section className="space-y-3">
                  <h2 className="font-display text-sm font-semibold text-slate-700 dark:text-slate-200">Jump back in</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {workbooks.slice(0, 3).map((wb) => (
                      <button
                        key={wb.id}
                        type="button"
                        onClick={() => openWorkbook(wb, true)}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#107C41] text-left flex items-center gap-3 transition-all"
                      >
                        <SoulAppLogo id="sheets" size={32} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{wb.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {wb.sheets.length} sheet{wb.sheets.length === 1 ? '' : 's'} · {new Date(wb.updated_at).toLocaleDateString()}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Categorized Templates Gallery */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-semibold">Create with templates</h2>
                  <div className="flex flex-wrap items-center gap-1 text-xs">
                    {(['Recommended', 'Budgets', 'Lists', 'Calendars', 'Schedules', 'Invoices'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setTemplateFilter(cat)}
                        className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                          templateFilter === cat
                            ? 'bg-[#107C41] text-white'
                            : 'bg-white dark:bg-[#1F1F1F] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#107C41]/60'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {SHEETS_TEMPLATES.filter(
                    (tpl) => templateFilter === 'Recommended' || tpl.category === templateFilter
                  ).map((tpl) => (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => handleCreateWorkbook(tpl.key)}
                      className="group p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1F1F1F] hover:border-[#107C41] hover:shadow-md transition-all text-left space-y-3"
                    >
                      <MiniGridPreview rows={tpl.previewRows} accent={tpl.accent} />
                      <div>
                        <div className="text-sm font-semibold group-hover:text-[#107C41] dark:group-hover:text-emerald-400">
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
          <div className="flex-1 flex flex-col items-center justify-center p-8">
            <SoulAppLogo id="sheets" size={48} />
            <p className="text-sm text-slate-500 mt-3 mb-4">No workbook selected.</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => handleCreateWorkbook()} className="px-4 py-2 rounded-lg bg-[#107C41] text-white text-xs font-medium">
                Create Workbook
              </button>
              <button type="button" onClick={() => setShowPortal(true)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161A24] text-xs font-medium">
                Browse Templates
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Excel Title Header */}
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPortal(true)}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1"
                >
                  <Home className="w-3.5 h-3.5 text-[#107C41]" />
                  <span className="hidden sm:inline">Templates</span>
                </button>
                <input
                  type="text"
                  aria-label="Workbook title"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    persistWorkbook(e.target.value, sheets);
                  }}
                  className="w-56 sm:w-72 font-display font-semibold text-sm bg-transparent border-b border-transparent focus:border-[#107C41] focus:outline-none px-1"
                />
                <span className="text-[11px] text-slate-500">{savingState === 'saving' ? 'Saving...' : 'Saved'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <button type="button" aria-label="Undo" onClick={handleUndo} className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"><Undo2 className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Redo" onClick={handleRedo} className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"><Redo2 className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => handleExportXlsx('xlsx')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" /> XLSX
                </button>
                <button type="button" onClick={() => handleExportXlsx('csv')} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                  CSV
                </button>
              </div>
            </div>

            {/* Excel Tabbed Ribbon */}
            <div className="border-b border-slate-200 dark:border-slate-800 bg-[#F8F9FA] dark:bg-[#171C26]">
              <div className="px-4 pt-1 flex items-center gap-1 border-b border-slate-200/80 dark:border-slate-800 text-xs">
                {(
                  [
                    { id: 'home', label: 'Home' },
                    { id: 'insert', label: 'Insert & Rules' },
                    { id: 'data', label: 'Data' },
                    { id: 'view', label: 'View' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRibbonTab(t.id)}
                    className={`px-3 py-1.5 font-medium rounded-t-md border-b-2 transition-colors whitespace-nowrap ${
                      ribbonTab === t.id
                        ? 'bg-white dark:bg-[#1E2432] border-[#107C41] text-[#107C41] dark:text-emerald-400'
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
                    <button type="button" onClick={() => updateSelectedCells({ bold: !activeCellObj.bold })} className={`p-1.5 rounded border ${activeCellObj.bold ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`} aria-label="Bold cell"><Bold className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => updateSelectedCells({ italic: !activeCellObj.italic })} className={`p-1.5 rounded border ${activeCellObj.italic ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`} aria-label="Italic cell"><Italic className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => updateSelectedCells({ border: !activeCellObj.border })} className={`px-2 py-1 rounded border flex items-center gap-1 ${activeCellObj.border ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`} aria-label="Cell border">
                      Borders
                    </button>

                    <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

                    <button type="button" onClick={() => updateSelectedCells({ align: 'left' })} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Align left"><AlignLeft className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => updateSelectedCells({ align: 'center' })} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Align center"><AlignCenter className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => updateSelectedCells({ align: 'right' })} className="p-1.5 rounded border border-slate-200 dark:border-slate-700" aria-label="Align right"><AlignRight className="w-3.5 h-3.5" /></button>

                    <label className="flex items-center gap-1 pl-1 text-[11px] text-slate-500">
                      Fill
                      <input type="color" aria-label="Cell fill color" value={activeCellObj.bg || '#ffffff'} onChange={(e) => updateSelectedCells({ bg: e.target.value })} className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent" />
                    </label>
                    <label className="flex items-center gap-1 text-[11px] text-slate-500">
                      Text
                      <input type="color" aria-label="Cell text color" value={activeCellObj.color || '#0f172a'} onChange={(e) => updateSelectedCells({ color: e.target.value })} className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent" />
                    </label>

                    <select
                      aria-label="Number format"
                      value={activeCellObj.numFormat || 'general'}
                      onChange={(e) => updateSelectedCells({ numFormat: e.target.value as CellData['numFormat'] })}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#121620]"
                    >
                      <option value="general">General</option>
                      <option value="currency">$ Currency</option>
                      <option value="percent">% Percent</option>
                      <option value="number">1,234 Number</option>
                      <option value="date">Date</option>
                    </select>

                    <button type="button" onClick={handleToggleMerge} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1" title="Shift+Click a range then click Merge">
                      <Combine className="w-3.5 h-3.5 text-[#107C41]" /> Merge / Unmerge
                    </button>
                    <button type="button" onClick={() => updateSelectedCells({ bg: undefined, color: undefined, bold: false, italic: false, border: false })} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                      Clear Style
                    </button>
                  </>
                )}

                {ribbonTab === 'insert' && (
                  <>
                    <button type="button" onClick={handleInsertRow} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Row Below</button>
                    <button type="button" onClick={handleDeleteRow} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">- Delete Row</button>
                    <button type="button" onClick={handleInsertCol} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">+ Col Right</button>
                    <button type="button" onClick={handleDeleteCol} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">- Delete Col</button>
                    <button type="button" onClick={() => setShowChart((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${showChart ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`}>
                      <BarChart3 className="w-3.5 h-3.5" /> Chart
                    </button>
                    <button type="button" onClick={() => setRulesDrawerOpen((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${rulesDrawerOpen ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`}>
                      <Sparkles className="w-3.5 h-3.5" /> Conditional Rules ({(currentSheet.conditionalRules || []).length})
                    </button>
                    <button type="button" onClick={() => { setNewNamedRef(selectionLabel); setNamedDrawerOpen((v) => !v); }} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${namedDrawerOpen ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`}>
                      <Tag className="w-3.5 h-3.5" /> Named Ranges ({Object.keys(namedRanges).length})
                    </button>
                    <button type="button" onClick={() => setPivotOpen((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${pivotOpen ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`}>
                      <Layers className="w-3.5 h-3.5" /> Pivot Table
                    </button>
                  </>
                )}

                {ribbonTab === 'data' && (
                  <>
                    <button type="button" onClick={handleAutoFillDown} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                      Smart Fill Down (4 Rows)
                    </button>
                    <button type="button" onClick={() => handleSortBySelectedCol(sortAsc)} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1">
                      <ArrowUpDown className="w-3.5 h-3.5" /> Sort {sortAsc ? 'A-Z' : 'Z-A'}
                    </button>
                    <button type="button" onClick={() => setFindOpen((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${findOpen ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                      <Search className="w-3.5 h-3.5" /> Find & Replace
                    </button>
                    <button type="button" onClick={() => setValidationOpen((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${validationOpen ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                      <ShieldCheck className="w-3.5 h-3.5" /> Data Validation
                    </button>
                    <button type="button" onClick={() => setPivotOpen((v) => !v)} className={`px-2.5 py-1 rounded border flex items-center gap-1 ${pivotOpen ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                      <Layers className="w-3.5 h-3.5" /> Pivot Summary
                    </button>
                  </>
                )}

                {ribbonTab === 'view' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        commitSheets((prev) =>
                          prev.map((s, idx) =>
                            idx === activeSheetIdx ? { ...s, frozenRows: s.frozenRows ? 0 : 1 } : s
                          )
                        )
                      }
                      className={`px-2.5 py-1 rounded border flex items-center gap-1 ${currentSheet.frozenRows ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      <Snowflake className="w-3.5 h-3.5" /> Freeze Top Row
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commitSheets((prev) =>
                          prev.map((s, idx) =>
                            idx === activeSheetIdx ? { ...s, frozenCols: s.frozenCols ? 0 : 1 } : s
                          )
                        )
                      }
                      className={`px-2.5 py-1 rounded border flex items-center gap-1 ${currentSheet.frozenCols ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      <Snowflake className="w-3.5 h-3.5" /> Freeze First Col
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowGridlines((v) => !v)}
                      className={`px-2.5 py-1 rounded border flex items-center gap-1 ${showGridlines ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      <Grid className="w-3.5 h-3.5" /> Gridlines
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextProt = isSheetProtected
                          ? protectedSheets.filter((id) => id !== currentSheet.id)
                          : [...protectedSheets, currentSheet.id];
                        setProtectedSheets(nextProt);
                        setSheetAlert('');
                        persistWorkbook(title, sheets, namedRanges, nextProt);
                      }}
                      className={`px-2.5 py-1 rounded border flex items-center gap-1 ${isSheetProtected ? 'bg-amber-600 text-white border-amber-600' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      {isSheetProtected ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      {isSheetProtected ? 'Sheet Locked (Unlock)' : 'Protect Sheet'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintLayout((v) => !v)}
                      className={`px-2.5 py-1 rounded border flex items-center gap-1 ${printLayout ? 'bg-[#107C41] text-white border-[#107C41]' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      <Printer className="w-3.5 h-3.5" /> Print Layout
                    </button>
                    {printLayout && (
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-2.5 py-1 rounded bg-[#107C41] text-white font-medium"
                      >
                        Print Sheet
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Formula Bar */}
            <div className="px-3 sm:px-4 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141821] flex flex-wrap sm:flex-nowrap items-center gap-2">
              <span className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017] font-mono text-xs font-semibold min-w-[56px] text-center shrink-0">
                {selectionLabel}
              </span>
              <span className="font-mono text-xs font-bold text-[#107C41] dark:text-emerald-400 shrink-0">fx</span>
              <input
                type="text"
                aria-label="Formula bar"
                value={formulaInput}
                onChange={(e) => setFormulaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleFormulaCommit();
                }}
                onBlur={handleFormulaCommit}
                placeholder="Enter value or formula e.g. =SUM(B2:B4)"
                className="flex-1 min-w-[140px] px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017] font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#107C41]"
              />
              <div className="flex items-center gap-1 text-[11px] shrink-0">
                {[
                  { label: 'SUM', fn: '=SUM(B2:B4)' },
                  { label: 'XLOOKUP', fn: '=XLOOKUP("Target", A2:A5, B2:B5, 0)' },
                  { label: 'SUMIF', fn: '=SUMIF(A2:A5, "East", B2:B5)' },
                  { label: 'IFS', fn: '=IFS(B2>100,"High",B2<=100,"Low")' },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    title={`Insert ${chip.fn} into ${selectedCell}`}
                    onClick={() => {
                      setFormulaInput(chip.fn);
                      commitSheets((prev) =>
                        prev.map((s, idx) =>
                          idx !== activeSheetIdx
                            ? s
                            : {
                                ...s,
                                cells: {
                                  ...s.cells,
                                  [selectedCell]: { ...(s.cells[selectedCell] || { raw: '' }), raw: chip.fn },
                                },
                              }
                        )
                      );
                    }}
                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1017] hover:border-[#107C41] hover:text-[#107C41] font-mono"
                  >
                    ={chip.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter rows..."
                className="w-full sm:w-36 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017] text-xs shrink-0"
              />
            </div>

            {sheetAlert && (
              <div className="px-4 py-2 border-b border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs flex items-center justify-between">
                <span>{sheetAlert}</span>
                <button type="button" onClick={() => setSheetAlert('')} className="hover:opacity-75"><X className="w-3.5 h-3.5" /></button>
              </div>
            )}

            {findOpen && (
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161A24] flex items-center gap-2 text-xs">
                <input type="text" placeholder="Find..." value={findQuery} onChange={(e) => setFindQuery(e.target.value)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                <input type="text" placeholder="Replace..." value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                <button type="button" onClick={handleFindReplace} className="px-3 py-1 rounded bg-[#107C41] text-white font-medium">Replace All</button>
              </div>
            )}

            {/* Named Ranges Drawer */}
            {namedDrawerOpen && (
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161A24] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Named Ranges (Use directly inside formulas like =SUM(SALES))</span>
                  <button type="button" onClick={() => setNamedDrawerOpen(false)}><X className="w-3.5 h-3.5" /></button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleanName = newNamedKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
                    if (!cleanName || !newNamedRef.trim()) return;
                    const nextNamed = { ...namedRanges, [cleanName]: newNamedRef.trim() };
                    setNamedRanges(nextNamed);
                    setNewNamedKey('');
                    persistWorkbook(title, sheets, nextNamed);
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input type="text" required value={newNamedKey} onChange={(e) => setNewNamedKey(e.target.value)} placeholder="Name e.g. TAX_RATE" className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono uppercase" />
                  <input type="text" required value={newNamedRef} onChange={(e) => setNewNamedRef(e.target.value)} placeholder="Range e.g. B2:B5 or Sheet2!A1" className="w-48 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono" />
                  <button type="submit" className="px-3 py-1 rounded bg-[#107C41] text-white font-medium">Save Name</button>
                </form>
                {Object.keys(namedRanges).length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {Object.entries(namedRanges).map(([k, v]) => (
                      <div key={k} className="flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-mono">
                        <span className="font-semibold text-[#107C41] dark:text-emerald-400">{k}</span>
                        <span className="text-slate-400">= {v}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const copy = { ...namedRanges };
                            delete copy[k];
                            setNamedRanges(copy);
                            persistWorkbook(title, sheets, copy);
                          }}
                          className="text-red-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Data Validation Drawer */}
            {validationOpen && (
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161A24] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Data Validation Rules (Selection: {selectionLabel})</span>
                  <button type="button" onClick={() => setValidationOpen(false)}><X className="w-3.5 h-3.5" /></button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={valRuleType} onChange={(e) => setValRuleType(e.target.value as 'none' | 'list' | 'number')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                    <option value="list">Dropdown List</option>
                    <option value="number">Number Range</option>
                    <option value="none">Clear Validation</option>
                  </select>
                  {valRuleType === 'list' && (
                    <input type="text" value={valListStr} onChange={(e) => setValListStr(e.target.value)} placeholder="Comma-separated items" className="w-64 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  )}
                  {valRuleType === 'number' && (
                    <>
                      <input type="number" value={valMinStr} onChange={(e) => setValMinStr(e.target.value)} placeholder="Min" className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                      <input type="number" value={valMaxStr} onChange={(e) => setValMaxStr(e.target.value)} placeholder="Max" className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (valRuleType === 'none') {
                        updateSelectedCells({ validation: undefined });
                      } else if (valRuleType === 'list') {
                        const listValues = valListStr.split(',').map((s) => s.trim()).filter(Boolean);
                        updateSelectedCells({ validation: { type: 'list', listValues } });
                      } else {
                        updateSelectedCells({
                          validation: {
                            type: 'number',
                            min: valMinStr !== '' ? Number(valMinStr) : undefined,
                            max: valMaxStr !== '' ? Number(valMaxStr) : undefined,
                          },
                        });
                      }
                      setValidationOpen(false);
                    }}
                    className="px-3 py-1 rounded bg-[#107C41] text-white font-medium"
                  >
                    Apply Rule
                  </button>
                </div>
              </div>
            )}

            {/* Pivot Summary Drawer */}
            {pivotOpen && (
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161A24] space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">Pivot Summary</span>
                    <label className="flex items-center gap-1">Group Col <input value={pivotRowCol} onChange={(e) => setPivotRowCol(e.target.value.toUpperCase())} className="w-10 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono" /></label>
                    <label className="flex items-center gap-1">Value Col <input value={pivotValCol} onChange={(e) => setPivotValCol(e.target.value.toUpperCase())} className="w-10 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono" /></label>
                    <select value={pivotAgg} onChange={(e) => setPivotAgg(e.target.value as typeof pivotAgg)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                      <option value="sum">Sum</option>
                      <option value="avg">Average</option>
                      <option value="count">Count</option>
                      <option value="min">Min</option>
                      <option value="max">Max</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const rows = buildPivotSummary(evaluated, pivotRowCol, pivotValCol, pivotAgg, ROWS);
                        const cells: CellMap = {
                          A1: { raw: `${pivotRowCol} Group`, bold: true, bg: '#107C41', color: '#ffffff' },
                          B1: { raw: `${pivotAgg.toUpperCase()}(${pivotValCol})`, bold: true, align: 'right', bg: '#107C41', color: '#ffffff' },
                          C1: { raw: 'Count', bold: true, align: 'right', bg: '#107C41', color: '#ffffff' },
                        };
                        rows.forEach((p, idx) => {
                          const r = idx + 2;
                          cells[`A${r}`] = { raw: p.group };
                          cells[`B${r}`] = { raw: String(p.value), align: 'right' };
                          cells[`C${r}`] = { raw: String(p.count), align: 'right' };
                        });
                        const newTab: SheetTab = { id: `pivot-${Date.now()}`, name: `Pivot_${sheets.length + 1}`, cells, frozenRows: 1 };
                        const next = [...sheets, newTab];
                        commitSheets(() => next);
                        setActiveSheetIdx(next.length - 1);
                      }}
                      className="px-2.5 py-1 rounded bg-[#107C41] text-white font-medium"
                    >
                      Insert Pivot Sheet
                    </button>
                  </div>
                  <button type="button" onClick={() => setPivotOpen(false)}><X className="w-3.5 h-3.5" /></button>
                </div>
                <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900">
                      <tr><th className="px-3 py-1.5">Group ({pivotRowCol})</th><th className="px-3 py-1.5 text-right">{pivotAgg.toUpperCase()} ({pivotValCol})</th><th className="px-3 py-1.5 text-right">Rows</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {buildPivotSummary(evaluated, pivotRowCol, pivotValCol, pivotAgg, ROWS).map((row) => (
                        <tr key={row.group}><td className="px-3 py-1 font-medium">{row.group}</td><td className="px-3 py-1 text-right font-mono">{row.value}</td><td className="px-3 py-1 text-right font-mono">{row.count}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Conditional Formatting Rules Panel */}
            {rulesDrawerOpen && (
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161A24] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Conditional Formatting Rules (applies to selection {selectionLabel})</span>
                  <button type="button" onClick={() => setRulesDrawerOpen(false)}><X className="w-3.5 h-3.5" /></button>
                </div>
                <form onSubmit={handleAddConditionalRule} className="flex flex-wrap items-center gap-2">
                  <select value={newRuleOp} onChange={(e) => setNewRuleOp(e.target.value as ConditionalRule['operator'])} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                    <option value="gt">Greater than (&gt;)</option>
                    <option value="lt">Less than (&lt;)</option>
                    <option value="eq">Equals (=)</option>
                    <option value="contains">Contains text</option>
                  </select>
                  <input type="text" required value={newRuleVal} onChange={(e) => setNewRuleVal(e.target.value)} placeholder="Value" className="w-28 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                  <label className="flex items-center gap-1">Bg <input type="color" value={newRuleBg} onChange={(e) => setNewRuleBg(e.target.value)} className="w-5 h-5" /></label>
                  <label className="flex items-center gap-1">Text <input type="color" value={newRuleColor} onChange={(e) => setNewRuleColor(e.target.value)} className="w-5 h-5" /></label>
                  <button type="submit" className="px-3 py-1 rounded bg-[#107C41] text-white font-medium">Add Rule</button>
                </form>
                {(currentSheet.conditionalRules || []).length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(currentSheet.conditionalRules || []).map((r) => (
                      <div key={r.id} className="flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700">
                        <span className="font-mono">{r.range}</span>
                        <span>{r.operator} {r.value}</span>
                        <span className="w-3 h-3 rounded border" style={{ backgroundColor: r.bg }} />
                        <button type="button" onClick={() => handleRemoveRule(r.id)} className="text-red-500"><X className="w-3 h-3" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Chart Drawer */}
            {showChart && (
              <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161A24]">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">Live Range Chart</span>
                    <label className="flex items-center gap-1">
                      Labels Col:
                      <input value={labelCol} onChange={(e) => setLabelCol(e.target.value.toUpperCase())} className="w-10 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono" />
                    </label>
                    <label className="flex items-center gap-1">
                      Values Col:
                      <input value={chartCol} onChange={(e) => setChartCol(e.target.value.toUpperCase())} className="w-10 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono" />
                    </label>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setChartType('bar')} className={`px-2 py-0.5 rounded ${chartType === 'bar' ? 'bg-[#107C41] text-white' : 'border border-slate-200 dark:border-slate-700'}`}>Bar</button>
                    <button type="button" onClick={() => setChartType('line')} className={`px-2 py-0.5 rounded ${chartType === 'line' ? 'bg-[#107C41] text-white' : 'border border-slate-200 dark:border-slate-700'}`}>Line</button>
                    <button type="button" onClick={() => setChartType('pie')} className={`px-2 py-0.5 rounded ${chartType === 'pie' ? 'bg-[#107C41] text-white' : 'border border-slate-200 dark:border-slate-700'}`}>Pie</button>
                  </div>
                </div>
                {chartSeries.length === 0 ? (
                  <p className="text-xs text-slate-500">No numeric rows found in column {chartCol}.</p>
                ) : chartType === 'bar' ? (
                  <div className="flex items-end gap-4 h-36 pt-4 overflow-x-auto">
                    {chartSeries.map((pt, i) => {
                      const maxVal = Math.max(...chartSeries.map((p) => Math.abs(p.value)), 1);
                      const pct = Math.max(8, Math.round((Math.abs(pt.value) / maxVal) * 100));
                      return (
                        <div key={i} className="flex flex-col items-center gap-1 min-w-[64px]">
                          <span className="text-[10px] font-mono tabular-nums text-slate-500">{pt.value}</span>
                          <div className="w-10 bg-[#107C41] rounded-t" style={{ height: `${pct}%` }} />
                          <span className="text-[11px] truncate max-w-[80px]">{pt.label}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : chartType === 'line' ? (
                  <div className="h-36 w-full max-w-2xl">
                    <svg viewBox="0 0 420 120" className="w-full h-full overflow-visible">
                      {(() => {
                        const maxVal = Math.max(...chartSeries.map((p) => Math.abs(p.value)), 1);
                        const coords = chartSeries.map((pt, i) => ({
                          x: 20 + (i * 360) / Math.max(1, chartSeries.length - 1),
                          y: 95 - (Math.abs(pt.value) / maxVal) * 75,
                          ...pt,
                        }));
                        const points = coords.map((c) => `${c.x},${c.y}`).join(' ');
                        return (
                          <>
                            <polyline fill="none" stroke="#107C41" strokeWidth="2.5" points={points} />
                            {coords.map((c, idx) => (
                              <g key={idx}>
                                <circle cx={c.x} cy={c.y} r="4" fill="#107C41" />
                                <text x={c.x} y={114} textAnchor="middle" fontSize="9" fill="currentColor">{c.label.slice(0, 8)}</text>
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-6">
                    <svg viewBox="0 0 120 120" className="w-32 h-32 shrink-0">
                      {(() => {
                        const palette = ['#107C41', '#0078D4', '#0F766E', '#D97706', '#7C3AED', '#DC2626'];
                        const total = chartSeries.reduce((a, b) => a + Math.abs(b.value), 0) || 1;
                        let cum = 0;
                        return chartSeries.map((pt, i) => {
                          const frac = Math.abs(pt.value) / total;
                          const startAngle = cum * 2 * Math.PI - Math.PI / 2;
                          cum += frac;
                          const endAngle = cum * 2 * Math.PI - Math.PI / 2;
                          const largeArc = frac > 0.5 ? 1 : 0;
                          const x1 = 60 + 52 * Math.cos(startAngle);
                          const y1 = 60 + 52 * Math.sin(startAngle);
                          const x2 = 60 + 52 * Math.cos(endAngle);
                          const y2 = 60 + 52 * Math.sin(endAngle);
                          const d =
                            chartSeries.length === 1
                              ? 'M60,8 A52,52 0 1,1 59.9,8 Z'
                              : `M60,60 L${x1},${y1} A52,52 0 ${largeArc},1 ${x2},${y2} Z`;
                          return <path key={i} d={d} fill={palette[i % palette.length]} />;
                        });
                      })()}
                    </svg>
                    <div className="flex flex-col gap-1 text-xs">
                      {chartSeries.map((pt, i) => {
                        const palette = ['#107C41', '#0078D4', '#0F766E', '#D97706', '#7C3AED', '#DC2626'];
                        return (
                          <div key={i} className="flex items-center gap-2">
                            <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: palette[i % palette.length] }} />
                            <span>{pt.label}: <strong className="font-mono">{pt.value}</strong></span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Spreadsheet Grid */}
            <div className={`flex-1 overflow-auto ${printLayout ? 'p-6 bg-slate-200 dark:bg-slate-900' : 'bg-white dark:bg-[#0D1017]'}`}>
              <table className={`border-collapse text-xs table-fixed ${printLayout ? 'bg-white dark:bg-[#141821] shadow-xl mx-auto' : ''}`}>
                <thead>
                  <tr>
                    <th className="w-10 h-7 bg-[#F3F4F6] dark:bg-[#141821] border border-slate-200 dark:border-slate-800 sticky top-0 left-0 z-20" />
                    {Array.from({ length: COLS }, (_, c) => {
                      const inColRange = c >= selectionBounds.minCol && c <= selectionBounds.maxCol;
                      return (
                        <th
                          key={c}
                          className={`w-28 h-7 border border-slate-200 dark:border-slate-800 font-mono font-semibold sticky top-0 z-10 ${
                            inColRange
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#107C41] dark:text-emerald-300'
                              : 'bg-[#F3F4F6] dark:bg-[#141821] text-slate-500'
                          }`}
                        >
                          {colIndexToLetter(c)}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: ROWS }, (_, r) => {
                    if (filterText.trim() && r > 0) {
                      const rowMatches = Array.from({ length: COLS }, (_, c) => {
                        const ref = formatCellRef(c, r);
                        return String(evaluated[ref]?.display || '').toLowerCase().includes(filterText.toLowerCase());
                      }).some(Boolean);
                      if (!rowMatches) return null;
                    }
                    const isFrozenRow = Boolean(currentSheet.frozenRows && r < currentSheet.frozenRows);
                    const inRowRange = r >= selectionBounds.minRow && r <= selectionBounds.maxRow;
                    return (
                      <tr key={r}>
                        <td
                          className={`w-10 h-7 border border-slate-200 dark:border-slate-800 text-center font-mono sticky left-0 ${
                            isFrozenRow ? 'z-20' : 'z-10'
                          } ${
                            inRowRange
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#107C41] dark:text-emerald-300 font-semibold'
                              : 'bg-[#F3F4F6] dark:bg-[#141821] text-slate-500'
                          }`}
                        >
                          {r + 1}
                        </td>
                        {Array.from({ length: COLS }, (_, c) => {
                          const ref = formatCellRef(c, r);
                          if (coveredCells.has(ref)) return null;
                          const cell = currentSheet.cells[ref];
                          const ev = evaluated[ref];
                          const isPrimary = selectedCell === ref;
                          const isFrozenCol = Boolean(currentSheet.frozenCols && c < currentSheet.frozenCols);
                          const inSelRange =
                            c >= selectionBounds.minCol &&
                            c <= selectionBounds.maxCol &&
                            r >= selectionBounds.minRow &&
                            r <= selectionBounds.maxRow;
                          const cond = getConditionalStyle(c, r, ev?.value);
                          const display = ev ? ev.display : '';
                          return (
                            <td
                              key={ref}
                              colSpan={cell?.colSpan}
                              rowSpan={cell?.rowSpan}
                              onClick={(e) => handleSelectCell(ref, e.shiftKey)}
                              style={{
                                backgroundColor: cell?.bg || cond.bg || undefined,
                                color: ev?.error ? '#ef4444' : cell?.color || cond.color || undefined,
                              }}
                              className={`h-7 px-2 cursor-cell tabular-nums truncate ${
                                showGridlines ? 'border border-slate-200 dark:border-slate-800' : 'border border-transparent'
                              } ${cell?.border ? '!border-slate-900 dark:!border-slate-200' : ''} ${
                                isPrimary
                                  ? 'ring-2 ring-inset ring-[#107C41] bg-emerald-50/30 dark:bg-emerald-950/30'
                                  : inSelRange
                                  ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                                  : ''
                              } ${cell?.bold ? 'font-bold' : ''} ${cell?.italic ? 'italic' : ''} ${
                                cell?.align === 'right' ? 'text-right' : cell?.align === 'center' ? 'text-center' : 'text-left'
                              } ${isFrozenRow ? 'sticky top-7 z-10 bg-slate-50 dark:bg-[#141821]' : ''} ${
                                isFrozenCol ? 'sticky left-10 z-10 bg-slate-50 dark:bg-[#141821]' : ''
                              }`}
                            >
                              {isPrimary ? (
                                cell?.validation?.type === 'list' && cell.validation.listValues?.length ? (
                                  <select
                                    aria-label={`Cell ${ref}`}
                                    value={formulaInput}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      setFormulaInput(v);
                                      commitSheets((prev) =>
                                        prev.map((s, idx) =>
                                          idx !== activeSheetIdx
                                            ? s
                                            : {
                                                ...s,
                                                cells: {
                                                  ...s.cells,
                                                  [ref]: { ...(s.cells[ref] || { raw: '' }), raw: v },
                                                },
                                              }
                                        )
                                      );
                                    }}
                                    className="w-full h-full bg-transparent outline-none font-mono text-xs"
                                  >
                                    <option value="">-- Select --</option>
                                    {cell.validation.listValues.map((opt) => (
                                      <option key={opt} value={opt}>{opt}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    aria-label={`Cell ${ref}`}
                                    value={formulaInput}
                                    readOnly={isSheetProtected}
                                    onChange={(e) => setFormulaInput(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        handleFormulaCommit();
                                        const nextRef = formatCellRef(c, Math.min(ROWS - 1, r + 1));
                                        handleSelectCell(nextRef);
                                      }
                                    }}
                                    onBlur={handleFormulaCommit}
                                    className="w-full h-full bg-transparent outline-none font-mono text-xs"
                                  />
                                )
                              ) : (
                                display
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Worksheet Tabs & Excel Status Bar */}
            <div className="border-t border-slate-200 dark:border-slate-800 bg-[#F3F4F6] dark:bg-[#141821] flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
              <div className="flex items-center gap-1 overflow-x-auto">
                {sheets.map((s, idx) => (
                  <div key={s.id} className="flex items-center">
                    {renamingIdx === idx ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSaveRenameTab(idx);
                        }}
                        className="flex items-center gap-1 bg-white dark:bg-[#1E2432] rounded px-1.5 py-0.5 border border-[#107C41]"
                      >
                        <input
                          type="text"
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          autoFocus
                          className="w-20 text-xs bg-transparent outline-none"
                        />
                        <button type="submit" aria-label="Save tab name" className="text-[#107C41]"><Check className="w-3 h-3" /></button>
                      </form>
                    ) : (
                      <div
                        className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                          idx === activeSheetIdx
                            ? 'bg-white dark:bg-[#1E2432] text-[#107C41] dark:text-emerald-400 shadow-xs border-b-2 border-[#107C41]'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSheetIdx(idx);
                            setSelectedCell('A1');
                            setRangeEndCell(null);
                            setFormulaInput(s.cells['A1']?.raw || '');
                          }}
                        >
                          {s.name}
                        </button>
                        {idx === activeSheetIdx && (
                          <button
                            type="button"
                            aria-label={`Rename ${s.name}`}
                            onClick={() => {
                              setRenamingIdx(idx);
                              setRenameText(s.name);
                            }}
                            className="p-0.5 opacity-60 hover:opacity-100"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {sheets.length > 1 && idx === activeSheetIdx && (
                          <button
                            type="button"
                            aria-label={`Delete ${s.name}`}
                            onClick={() => handleDeleteTab(idx)}
                            className="p-0.5 opacity-60 hover:text-red-500 hover:opacity-100"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  aria-label="Add worksheet"
                  onClick={handleAddTab}
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Count: {selectionStats.count}</span>
                {selectionStats.numCount > 0 && (
                  <>
                    <span>Min: {selectionStats.min.toLocaleString()}</span>
                    <span>Max: {selectionStats.max.toLocaleString()}</span>
                    <span>Avg: {selectionStats.avg.toFixed(2)}</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Sum: {selectionStats.sum.toLocaleString()}
                    </span>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
