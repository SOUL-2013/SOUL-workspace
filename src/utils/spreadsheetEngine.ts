export interface CellValidationRule {
  type: 'list' | 'number';
  listValues?: string[];
  min?: number;
  max?: number;
}

export interface CellData {
  raw: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bg?: string;
  border?: boolean;
  numFormat?: 'general' | 'currency' | 'percent' | 'number' | 'date';
  colSpan?: number;
  rowSpan?: number;
  validation?: CellValidationRule;
}

export type CellMap = Record<string, CellData>;

export interface ConditionalRule {
  id: string;
  range: string;
  operator: 'gt' | 'lt' | 'eq' | 'contains';
  value: string;
  bg: string;
  color: string;
}

export interface SheetTab {
  id: string;
  name: string;
  cells: CellMap;
  frozenRows?: number;
  frozenCols?: number;
  colWidths?: Record<number, number>;
  conditionalRules?: ConditionalRule[];
}

export interface EvaluateSheetOptions {
  allSheets?: SheetTab[];
  activeSheetName?: string;
  namedRanges?: Record<string, string>;
}

export function colIndexToLetter(col: number): string {
  let result = '';
  let n = col;
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function letterToColIndex(letters: string): number {
  let result = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    result = result * 26 + (upper.charCodeAt(i) - 64);
  }
  return result - 1;
}

export function parseCellRef(ref: string): { col: number; row: number } | null {
  const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref.trim());
  if (!match) return null;
  const col = letterToColIndex(match[1]);
  const row = parseInt(match[2], 10) - 1;
  if (col < 0 || row < 0) return null;
  return { col, row };
}

export function formatCellRef(col: number, row: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

export function parseQualifiedRef(input: string): { sheet?: string; ref: string } {
  const trimmed = input.trim();
  const bangIdx = trimmed.indexOf('!');
  if (bangIdx === -1) return { ref: trimmed };
  let sheet = trimmed.slice(0, bangIdx).trim();
  if (sheet.startsWith("'") && sheet.endsWith("'")) {
    sheet = sheet.slice(1, -1);
  }
  return { sheet, ref: trimmed.slice(bangIdx + 1).trim() };
}

export function expandRange(rangeStr: string): string[] {
  const parts = rangeStr.split(':');
  if (parts.length !== 2) return [];
  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1]);
  if (!start || !end) return [];
  const minCol = Math.min(start.col, end.col);
  const maxCol = Math.max(start.col, end.col);
  const minRow = Math.min(start.row, end.row);
  const maxRow = Math.max(start.row, end.row);
  const refs: string[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      refs.push(formatCellRef(c, r));
    }
  }
  return refs;
}

export function expandRangeMatrix(rangeStr: string): { sheet?: string; rows: string[][] } | null {
  const { sheet, ref } = parseQualifiedRef(rangeStr);
  const parts = ref.split(':');
  if (parts.length === 1) {
    const single = parseCellRef(parts[0]);
    if (!single) return null;
    return { sheet, rows: [[formatCellRef(single.col, single.row)]] };
  }
  if (parts.length !== 2) return null;
  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1]);
  if (!start || !end) return null;
  const minCol = Math.min(start.col, end.col);
  const maxCol = Math.max(start.col, end.col);
  const minRow = Math.min(start.row, end.row);
  const maxRow = Math.max(start.row, end.row);
  const rows: string[][] = [];
  for (let r = minRow; r <= maxRow; r++) {
    const rowRefs: string[] = [];
    for (let c = minCol; c <= maxCol; c++) {
      rowRefs.push(formatCellRef(c, r));
    }
    rows.push(rowRefs);
  }
  return { sheet, rows };
}

export type EvalValue = number | string | boolean;

function toNumber(v: EvalValue): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const trimmed = v.trim();
  if (!trimmed) return 0;
  const n = Number(trimmed);
  if (Number.isNaN(n)) throw new Error('#VALUE!');
  return n;
}

function isTruthy(v: EvalValue): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const upper = v.trim().toUpperCase();
  if (upper === 'TRUE') return true;
  if (upper === 'FALSE' || upper === '') return false;
  return true;
}

function splitTopLevelArgs(argsStr: string): string[] {
  const args: string[] = [];
  let current = '';
  let depth = 0;
  let inQuotes = false;
  let inSingleQuotes = false;
  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];
    if (ch === '"' && !inSingleQuotes) {
      inQuotes = !inQuotes;
      current += ch;
    } else if (ch === "'" && !inQuotes) {
      inSingleQuotes = !inSingleQuotes;
      current += ch;
    } else if (!inQuotes && !inSingleQuotes && ch === '(') {
      depth++;
      current += ch;
    } else if (!inQuotes && !inSingleQuotes && ch === ')') {
      depth--;
      current += ch;
    } else if (!inQuotes && !inSingleQuotes && depth === 0 && ch === ',') {
      args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) {
    args.push(current.trim());
  }
  return args;
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'bool'; value: boolean }
  | { type: 'ident'; value: string }
  | { type: 'sheetref'; sheet: string; ref: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' }
  | { type: 'colon' };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let str = '';
      i++;
      while (i < expr.length && expr[i] !== '"') {
        str += expr[i++];
      }
      if (i >= expr.length) throw new Error('#VALUE!');
      i++;
      tokens.push({ type: 'string', value: str });
      continue;
    }
    if (ch === "'") {
      let sheet = '';
      i++;
      while (i < expr.length && expr[i] !== "'") {
        sheet += expr[i++];
      }
      if (i >= expr.length || expr[i + 1] !== '!') throw new Error('#REF!');
      i += 2; // skip '!
      let ref = '';
      while (i < expr.length && /[A-Za-z0-9_$:]/.test(expr[i])) {
        ref += expr[i++];
      }
      tokens.push({ type: 'sheetref', sheet, ref });
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && i + 1 < expr.length && /\d/.test(expr[i + 1]))) {
      let numStr = '';
      while (i < expr.length && /[\d.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      const num = Number(numStr);
      if (Number.isNaN(num)) throw new Error('#VALUE!');
      tokens.push({ type: 'number', value: num });
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[A-Za-z0-9_$]/.test(expr[i])) {
        ident += expr[i++];
      }
      if (expr[i] === '!') {
        i++;
        let ref = '';
        while (i < expr.length && /[A-Za-z0-9_$]/.test(expr[i])) {
          ref += expr[i++];
        }
        tokens.push({ type: 'sheetref', sheet: ident, ref });
        continue;
      }
      const upper = ident.toUpperCase();
      if (upper === 'TRUE') tokens.push({ type: 'bool', value: true });
      else if (upper === 'FALSE') tokens.push({ type: 'bool', value: false });
      else tokens.push({ type: 'ident', value: upper });
      continue;
    }
    const two = expr.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>') {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    if ('+-*/^=<>'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon' });
      i++;
      continue;
    }
    throw new Error('#NAME?');
  }
  return tokens;
}

function matchesCriteria(val: EvalValue, criteriaRaw: EvalValue): boolean {
  const cStr = String(criteriaRaw).trim();
  const opMatch = /^(<=|>=|<>|=|<|>)(.*)$/.exec(cStr);
  if (opMatch) {
    const op = opMatch[1];
    const targetRaw = opMatch[2].trim();
    const targetNum = Number(targetRaw);
    const valNum = typeof val === 'number' ? val : Number(String(val).trim());
    const bothNum =
      targetRaw !== '' && !Number.isNaN(targetNum) && String(val).trim() !== '' && !Number.isNaN(valNum);
    if (op === '=') return bothNum ? valNum === targetNum : String(val).toLowerCase() === targetRaw.toLowerCase();
    if (op === '<>') return bothNum ? valNum !== targetNum : String(val).toLowerCase() !== targetRaw.toLowerCase();
    if (!bothNum) return false;
    if (op === '>') return valNum > targetNum;
    if (op === '<') return valNum < targetNum;
    if (op === '>=') return valNum >= targetNum;
    if (op === '<=') return valNum <= targetNum;
  }
  if (cStr.includes('*') || cStr.includes('?')) {
    const escaped = cStr.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    return new RegExp(`^${escaped}$`, 'i').test(String(val));
  }
  const nVal = typeof val === 'number' ? val : Number(String(val).trim());
  const nCrit = Number(cStr);
  if (cStr !== '' && String(val).trim() !== '' && !Number.isNaN(nVal) && !Number.isNaN(nCrit)) {
    return nVal === nCrit;
  }
  return String(val).toLowerCase() === cStr.toLowerCase();
}

function parseExcelDate(input: EvalValue): Date | null {
  if ((input as unknown) instanceof Date) return input as unknown as Date;
  const str = String(input).trim();
  if (!str) return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(str);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function evaluateSheet(
  cells: CellMap,
  options: EvaluateSheetOptions = {}
): Record<string, { display: string; value: EvalValue; error?: string }> {
  const namedMap: Record<string, string> = {};
  if (options.namedRanges) {
    for (const [k, v] of Object.entries(options.namedRanges)) {
      namedMap[k.trim().toUpperCase()] = v.trim();
    }
  }

  const sheetMap = new Map<string, CellMap>();
  if (options.allSheets) {
    for (const s of options.allSheets) {
      sheetMap.set(s.name.toLowerCase(), s.cells);
    }
  }
  const activeKey = (options.activeSheetName || '__ACTIVE__').toLowerCase();
  sheetMap.set(activeKey, cells);

  const cacheBySheet = new Map<string, Record<string, { display: string; value: EvalValue; error?: string }>>();
  const visiting = new Set<string>();

  function getSheetCells(sheetName?: string): { nameKey: string; map: CellMap } {
    if (!sheetName) return { nameKey: activeKey, map: cells };
    const key = sheetName.trim().toLowerCase();
    const found = sheetMap.get(key);
    if (!found) throw new Error('#REF!');
    return { nameKey: key, map: found };
  }

  function evalCell(ref: string, sheetName?: string): EvalValue {
    const { nameKey, map } = getSheetCells(sheetName);
    const key = ref.replace(/\$/g, '').toUpperCase();
    const visitKey = `${nameKey}!${key}`;

    let sheetCache = cacheBySheet.get(nameKey);
    if (!sheetCache) {
      sheetCache = {};
      cacheBySheet.set(nameKey, sheetCache);
    }
    if (sheetCache[key]) {
      if (sheetCache[key].error) throw new Error(sheetCache[key].error);
      return sheetCache[key].value;
    }
    if (visiting.has(visitKey)) throw new Error('#CYCLE!');
    const cell = map[key];
    if (!cell || cell.raw === '') {
      sheetCache[key] = { display: '', value: '' };
      return '';
    }
    const raw = cell.raw;
    if (!raw.startsWith('=')) {
      const trimmed = raw.trim();
      if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
        const num = Number(trimmed);
        sheetCache[key] = { display: formatDisplay(num, cell.numFormat), value: num };
        return num;
      }
      sheetCache[key] = { display: formatDisplay(raw, cell.numFormat), value: raw };
      return raw;
    }
    visiting.add(visitKey);
    try {
      const val = evalExpression(raw.slice(1), sheetName);
      sheetCache[key] = { display: formatDisplay(val, cell.numFormat), value: val };
      return val;
    } catch (err) {
      const msg = err instanceof Error && err.message.startsWith('#') ? err.message : '#ERROR!';
      sheetCache[key] = { display: msg, value: msg, error: msg };
      throw new Error(msg);
    } finally {
      visiting.delete(visitKey);
    }
  }

  function resolveNamedIfAny(expr: string): string {
    const trimmed = expr.trim();
    const upper = trimmed.toUpperCase();
    if (/^[A-Z_][A-Z0-9_]*$/.test(upper) && namedMap[upper]) {
      return namedMap[upper];
    }
    return trimmed;
  }

  function resolveRangeMatrixValues(argExpr: string, contextSheet?: string): EvalValue[][] {
    const resolved = resolveNamedIfAny(argExpr);
    const matrix = expandRangeMatrix(resolved);
    if (!matrix) throw new Error('#REF!');
    const targetSheet = matrix.sheet ?? contextSheet;
    return matrix.rows.map((row) => row.map((r) => evalCell(r, targetSheet)));
  }

  function resolveArgValues(argExpr: string, contextSheet?: string): EvalValue[] {
    const resolved = resolveNamedIfAny(argExpr);
    const qual = parseQualifiedRef(resolved);
    if (/^\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+$/i.test(qual.ref)) {
      const refs = expandRange(qual.ref);
      if (refs.length === 0) throw new Error('#REF!');
      const targetSheet = qual.sheet ?? contextSheet;
      return refs.map((r) => evalCell(r, targetSheet));
    }
    if (qual.sheet && /^\$?[A-Z]+\$?\d+$/i.test(qual.ref)) {
      return [evalCell(qual.ref, qual.sheet)];
    }
    return [evalExpression(resolved, contextSheet)];
  }

  function resolveNumericArgs(args: string[], contextSheet?: string): number[] {
    const nums: number[] = [];
    for (const arg of args) {
      const resolved = resolveNamedIfAny(arg);
      const qual = parseQualifiedRef(resolved);
      if (/^\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+$/i.test(qual.ref)) {
        const refs = expandRange(qual.ref);
        const targetSheet = qual.sheet ?? contextSheet;
        for (const r of refs) {
          const v = evalCell(r, targetSheet);
          if (typeof v === 'number') nums.push(v);
          else if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) nums.push(Number(v));
        }
      } else {
        const v = evalExpression(resolved, contextSheet);
        nums.push(toNumber(v));
      }
    }
    return nums;
  }

  function callFunction(name: string, rawArgsStr: string, contextSheet?: string): EvalValue {
    const args = splitTopLevelArgs(rawArgsStr);
    switch (name.toUpperCase()) {
      case 'SUM': {
        const nums = resolveNumericArgs(args, contextSheet);
        return nums.reduce((acc, n) => acc + n, 0);
      }
      case 'AVERAGE': {
        const nums = resolveNumericArgs(args, contextSheet);
        if (nums.length === 0) throw new Error('#DIV/0!');
        return nums.reduce((acc, n) => acc + n, 0) / nums.length;
      }
      case 'COUNT': {
        let count = 0;
        for (const arg of args) {
          const vals = resolveArgValues(arg, contextSheet);
          for (const v of vals) {
            if (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)))) {
              count++;
            }
          }
        }
        return count;
      }
      case 'COUNTA': {
        let count = 0;
        for (const arg of args) {
          const vals = resolveArgValues(arg, contextSheet);
          for (const v of vals) {
            if (v !== '') count++;
          }
        }
        return count;
      }
      case 'MAX': {
        const nums = resolveNumericArgs(args, contextSheet);
        return nums.length ? Math.max(...nums) : 0;
      }
      case 'MIN': {
        const nums = resolveNumericArgs(args, contextSheet);
        return nums.length ? Math.min(...nums) : 0;
      }
      case 'IF': {
        if (args.length < 2) throw new Error('#VALUE!');
        const cond = evalExpression(args[0], contextSheet);
        if (isTruthy(cond)) return evalExpression(args[1], contextSheet);
        return args[2] !== undefined ? evalExpression(args[2], contextSheet) : false;
      }
      case 'IFS': {
        if (args.length < 2 || args.length % 2 !== 0) throw new Error('#VALUE!');
        for (let i = 0; i < args.length; i += 2) {
          if (isTruthy(evalExpression(args[i], contextSheet))) {
            return evalExpression(args[i + 1], contextSheet);
          }
        }
        throw new Error('#N/A');
      }
      case 'IFERROR': {
        if (args.length < 2) throw new Error('#VALUE!');
        try {
          return evalExpression(args[0], contextSheet);
        } catch {
          return evalExpression(args[1], contextSheet);
        }
      }
      case 'AND': {
        if (args.length === 0) throw new Error('#VALUE!');
        for (const arg of args) {
          const vals = resolveArgValues(arg, contextSheet);
          for (const v of vals) {
            if (!isTruthy(v)) return false;
          }
        }
        return true;
      }
      case 'OR': {
        if (args.length === 0) throw new Error('#VALUE!');
        for (const arg of args) {
          const vals = resolveArgValues(arg, contextSheet);
          for (const v of vals) {
            if (isTruthy(v)) return true;
          }
        }
        return false;
      }
      case 'NOT': {
        if (args.length !== 1) throw new Error('#VALUE!');
        return !isTruthy(evalExpression(args[0], contextSheet));
      }
      case 'COUNTIF': {
        if (args.length !== 2) throw new Error('#VALUE!');
        const vals = resolveArgValues(args[0], contextSheet);
        const crit = evalExpression(args[1], contextSheet);
        return vals.filter((v) => matchesCriteria(v, crit)).length;
      }
      case 'SUMIF': {
        if (args.length < 2) throw new Error('#VALUE!');
        const rangeVals = resolveArgValues(args[0], contextSheet);
        const crit = evalExpression(args[1], contextSheet);
        const sumVals = args[2] ? resolveArgValues(args[2], contextSheet) : rangeVals;
        let total = 0;
        for (let i = 0; i < rangeVals.length; i++) {
          if (matchesCriteria(rangeVals[i], crit)) {
            const target = sumVals[i];
            if (typeof target === 'number') total += target;
            else if (typeof target === 'string' && target.trim() !== '' && !Number.isNaN(Number(target))) {
              total += Number(target);
            }
          }
        }
        return total;
      }
      case 'AVERAGEIF': {
        if (args.length < 2) throw new Error('#VALUE!');
        const rangeVals = resolveArgValues(args[0], contextSheet);
        const crit = evalExpression(args[1], contextSheet);
        const avgVals = args[2] ? resolveArgValues(args[2], contextSheet) : rangeVals;
        let total = 0;
        let count = 0;
        for (let i = 0; i < rangeVals.length; i++) {
          if (matchesCriteria(rangeVals[i], crit)) {
            const target = avgVals[i];
            if (typeof target === 'number') {
              total += target;
              count++;
            } else if (typeof target === 'string' && target.trim() !== '' && !Number.isNaN(Number(target))) {
              total += Number(target);
              count++;
            }
          }
        }
        if (count === 0) throw new Error('#DIV/0!');
        return total / count;
      }
      case 'ROUND': {
        if (args.length < 1) throw new Error('#VALUE!');
        const val = toNumber(evalExpression(args[0], contextSheet));
        const digits = args[1] !== undefined ? toNumber(evalExpression(args[1], contextSheet)) : 0;
        const factor = Math.pow(10, digits);
        return Math.round(val * factor) / factor;
      }
      case 'ROUNDUP': {
        if (args.length < 1) throw new Error('#VALUE!');
        const val = toNumber(evalExpression(args[0], contextSheet));
        const digits = args[1] !== undefined ? toNumber(evalExpression(args[1], contextSheet)) : 0;
        const factor = Math.pow(10, digits);
        return val >= 0 ? Math.ceil(val * factor) / factor : Math.floor(val * factor) / factor;
      }
      case 'ROUNDDOWN': {
        if (args.length < 1) throw new Error('#VALUE!');
        const val = toNumber(evalExpression(args[0], contextSheet));
        const digits = args[1] !== undefined ? toNumber(evalExpression(args[1], contextSheet)) : 0;
        const factor = Math.pow(10, digits);
        return Math.trunc(val * factor) / factor;
      }
      case 'CONCAT': {
        let out = '';
        for (const arg of args) {
          const vals = resolveArgValues(arg, contextSheet);
          for (const v of vals) out += String(v);
        }
        return out;
      }
      case 'LEN': {
        if (args.length !== 1) throw new Error('#VALUE!');
        return String(evalExpression(args[0], contextSheet)).length;
      }
      case 'LEFT': {
        if (args.length < 1) throw new Error('#VALUE!');
        const s = String(evalExpression(args[0], contextSheet));
        const n = args[1] !== undefined ? toNumber(evalExpression(args[1], contextSheet)) : 1;
        return s.slice(0, Math.max(0, Math.floor(n)));
      }
      case 'RIGHT': {
        if (args.length < 1) throw new Error('#VALUE!');
        const s = String(evalExpression(args[0], contextSheet));
        const n = args[1] !== undefined ? toNumber(evalExpression(args[1], contextSheet)) : 1;
        const count = Math.max(0, Math.floor(n));
        return count === 0 ? '' : s.slice(-count);
      }
      case 'MID': {
        if (args.length < 3) throw new Error('#VALUE!');
        const s = String(evalExpression(args[0], contextSheet));
        const start = Math.max(1, Math.floor(toNumber(evalExpression(args[1], contextSheet))));
        const count = Math.max(0, Math.floor(toNumber(evalExpression(args[2], contextSheet))));
        return s.slice(start - 1, start - 1 + count);
      }
      case 'DATE': {
        if (args.length !== 3) throw new Error('#VALUE!');
        const yr = Math.floor(toNumber(evalExpression(args[0], contextSheet)));
        const mo = Math.floor(toNumber(evalExpression(args[1], contextSheet)));
        const da = Math.floor(toNumber(evalExpression(args[2], contextSheet)));
        return formatDateIso(new Date(yr, mo - 1, da));
      }
      case 'YEAR': {
        if (args.length !== 1) throw new Error('#VALUE!');
        const d = parseExcelDate(evalExpression(args[0], contextSheet));
        if (!d) throw new Error('#VALUE!');
        return d.getFullYear();
      }
      case 'MONTH': {
        if (args.length !== 1) throw new Error('#VALUE!');
        const d = parseExcelDate(evalExpression(args[0], contextSheet));
        if (!d) throw new Error('#VALUE!');
        return d.getMonth() + 1;
      }
      case 'DAY': {
        if (args.length !== 1) throw new Error('#VALUE!');
        const d = parseExcelDate(evalExpression(args[0], contextSheet));
        if (!d) throw new Error('#VALUE!');
        return d.getDate();
      }
      case 'TODAY': {
        return new Date().toISOString().slice(0, 10);
      }
      case 'NOW': {
        return new Date().toISOString().replace('T', ' ').slice(0, 16);
      }
      case 'VLOOKUP': {
        if (args.length < 3) throw new Error('#VALUE!');
        const needle = evalExpression(args[0], contextSheet);
        const table = resolveRangeMatrixValues(args[1], contextSheet);
        const colIdx = Math.floor(toNumber(evalExpression(args[2], contextSheet)));
        const approx = args[3] !== undefined ? isTruthy(evalExpression(args[3], contextSheet)) : false;
        if (colIdx < 1 || !table[0] || colIdx > table[0].length) throw new Error('#REF!');
        if (!approx) {
          for (const row of table) {
            if (String(row[0]).toLowerCase() === String(needle).toLowerCase() || row[0] === needle) {
              return row[colIdx - 1];
            }
          }
          throw new Error('#N/A');
        } else {
          const targetNum = toNumber(needle);
          let bestRow: EvalValue[] | null = null;
          for (const row of table) {
            const cellNum = Number(row[0]);
            if (!Number.isNaN(cellNum) && cellNum <= targetNum) {
              bestRow = row;
            }
          }
          if (!bestRow) throw new Error('#N/A');
          return bestRow[colIdx - 1];
        }
      }
      case 'HLOOKUP': {
        if (args.length < 3) throw new Error('#VALUE!');
        const needle = evalExpression(args[0], contextSheet);
        const table = resolveRangeMatrixValues(args[1], contextSheet);
        const rowIdx = Math.floor(toNumber(evalExpression(args[2], contextSheet)));
        if (rowIdx < 1 || rowIdx > table.length) throw new Error('#REF!');
        const headerRow = table[0] || [];
        for (let c = 0; c < headerRow.length; c++) {
          if (String(headerRow[c]).toLowerCase() === String(needle).toLowerCase() || headerRow[c] === needle) {
            return table[rowIdx - 1][c];
          }
        }
        throw new Error('#N/A');
      }
      case 'XLOOKUP': {
        if (args.length < 3) throw new Error('#VALUE!');
        const needle = evalExpression(args[0], contextSheet);
        const lookupArr = resolveArgValues(args[1], contextSheet);
        const returnArr = resolveArgValues(args[2], contextSheet);
        for (let i = 0; i < lookupArr.length; i++) {
          if (String(lookupArr[i]).toLowerCase() === String(needle).toLowerCase() || lookupArr[i] === needle) {
            if (i >= returnArr.length) throw new Error('#REF!');
            return returnArr[i];
          }
        }
        if (args[3] !== undefined) return evalExpression(args[3], contextSheet);
        throw new Error('#N/A');
      }
      case 'INDEX': {
        if (args.length < 2) throw new Error('#VALUE!');
        const matrix = resolveRangeMatrixValues(args[0], contextSheet);
        const rowNum = Math.floor(toNumber(evalExpression(args[1], contextSheet)));
        const colNum = args[2] !== undefined ? Math.floor(toNumber(evalExpression(args[2], contextSheet))) : 1;
        if (rowNum < 1 || rowNum > matrix.length) throw new Error('#REF!');
        const targetRow = matrix[rowNum - 1];
        if (colNum < 1 || colNum > targetRow.length) throw new Error('#REF!');
        return targetRow[colNum - 1];
      }
      case 'MATCH': {
        if (args.length < 2) throw new Error('#VALUE!');
        const needle = evalExpression(args[0], contextSheet);
        const arr = resolveArgValues(args[1], contextSheet);
        const matchType = args[2] !== undefined ? Math.floor(toNumber(evalExpression(args[2], contextSheet))) : 0;
        if (matchType === 0) {
          for (let i = 0; i < arr.length; i++) {
            if (String(arr[i]).toLowerCase() === String(needle).toLowerCase() || arr[i] === needle) {
              return i + 1;
            }
          }
          throw new Error('#N/A');
        }
        const targetNum = toNumber(needle);
        let bestIdx = -1;
        for (let i = 0; i < arr.length; i++) {
          const valNum = Number(arr[i]);
          if (matchType >= 1 && !Number.isNaN(valNum) && valNum <= targetNum) bestIdx = i;
          if (matchType <= -1 && !Number.isNaN(valNum) && valNum >= targetNum) bestIdx = i;
        }
        if (bestIdx === -1) throw new Error('#N/A');
        return bestIdx + 1;
      }
      default:
        throw new Error('#NAME?');
    }
  }

  function evalExpression(expr: string, contextSheet?: string): EvalValue {
    const tokens = tokenize(expr);
    let pos = 0;

    function peek(): Token | undefined {
      return tokens[pos];
    }

    function consume(): Token {
      return tokens[pos++];
    }

    function parseComparison(): EvalValue {
      let left = parseAddSub();
      while (peek()?.type === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes((peek() as { type: 'op'; value: string }).value)) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parseAddSub();
        if (op === '=') left = left === right || String(left) === String(right);
        else if (op === '<>') left = left !== right && String(left) !== String(right);
        else {
          const lNum = toNumber(left);
          const rNum = toNumber(right);
          if (op === '<') left = lNum < rNum;
          else if (op === '>') left = lNum > rNum;
          else if (op === '<=') left = lNum <= rNum;
          else if (op === '>=') left = lNum >= rNum;
        }
      }
      return left;
    }

    function parseAddSub(): EvalValue {
      let left = parseMulDiv();
      while (peek()?.type === 'op' && ['+', '-'].includes((peek() as { type: 'op'; value: string }).value)) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parseMulDiv();
        const lNum = toNumber(left);
        const rNum = toNumber(right);
        left = op === '+' ? lNum + rNum : lNum - rNum;
      }
      return left;
    }

    function parseMulDiv(): EvalValue {
      let left = parsePower();
      while (peek()?.type === 'op' && ['*', '/'].includes((peek() as { type: 'op'; value: string }).value)) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parsePower();
        const lNum = toNumber(left);
        const rNum = toNumber(right);
        if (op === '/') {
          if (rNum === 0) throw new Error('#DIV/0!');
          left = lNum / rNum;
        } else {
          left = lNum * rNum;
        }
      }
      return left;
    }

    function parsePower(): EvalValue {
      let left = parseUnary();
      while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '^') {
        consume();
        const right = parseUnary();
        left = Math.pow(toNumber(left), toNumber(right));
      }
      return left;
    }

    function parseUnary(): EvalValue {
      if (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '-') {
        consume();
        return -toNumber(parseUnary());
      }
      if (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '+') {
        consume();
        return toNumber(parseUnary());
      }
      return parsePrimary();
    }

    function extractRawArgsFromSource(): string {
      let depth = 1;
      const parts: string[] = [];
      while (pos < tokens.length && depth > 0) {
        const t = consume();
        if (t.type === 'lparen') {
          depth++;
          parts.push('(');
        } else if (t.type === 'rparen') {
          depth--;
          if (depth > 0) parts.push(')');
        } else if (t.type === 'string') {
          parts.push(`"${t.value}"`);
        } else if (t.type === 'sheetref') {
          parts.push(`'${t.sheet}'!${t.ref}`);
        } else if (t.type === 'number' || t.type === 'bool' || t.type === 'ident' || t.type === 'op') {
          parts.push(String(t.value));
        } else if (t.type === 'comma') {
          parts.push(',');
        } else if (t.type === 'colon') {
          parts.push(':');
        }
      }
      return parts.join('');
    }

    function parsePrimary(): EvalValue {
      const tok = peek();
      if (!tok) throw new Error('#VALUE!');
      if (tok.type === 'number') {
        consume();
        return tok.value;
      }
      if (tok.type === 'string') {
        consume();
        return tok.value;
      }
      if (tok.type === 'bool') {
        consume();
        return tok.value;
      }
      if (tok.type === 'lparen') {
        consume();
        const val = parseComparison();
        if (peek()?.type !== 'rparen') throw new Error('#VALUE!');
        consume();
        return val;
      }
      if (tok.type === 'sheetref') {
        consume();
        const parsed = parseCellRef(tok.ref);
        if (!parsed) throw new Error('#REF!');
        return evalCell(tok.ref, tok.sheet);
      }
      if (tok.type === 'ident') {
        consume();
        if (peek()?.type === 'lparen') {
          consume();
          const rawArgs = extractRawArgsFromSource();
          return callFunction(tok.value, rawArgs, contextSheet);
        }
        if (namedMap[tok.value]) {
          const target = namedMap[tok.value];
          const qual = parseQualifiedRef(target);
          if (parseCellRef(qual.ref)) {
            return evalCell(qual.ref, qual.sheet ?? contextSheet);
          }
          return evalExpression(target, contextSheet);
        }
        const parsed = parseCellRef(tok.value);
        if (!parsed) throw new Error('#NAME?');
        return evalCell(tok.value, contextSheet);
      }
      throw new Error('#VALUE!');
    }

    const result = parseComparison();
    if (pos < tokens.length) throw new Error('#VALUE!');
    return result;
  }

  for (const key of Object.keys(cells)) {
    try {
      evalCell(key);
    } catch {
      // Error already recorded in cache[key]
    }
  }
  return cacheBySheet.get(activeKey) || {};
}

export function formatDisplay(val: EvalValue, numFormat?: CellData['numFormat']): string {
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (numFormat === 'date') {
    const d = parseExcelDate(val);
    if (d) return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  if (typeof val === 'number') {
    if (numFormat === 'currency') {
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
    }
    if (numFormat === 'percent') {
      return `${(val * 100).toFixed(1)}%`;
    }
    if (numFormat === 'number') {
      return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(val);
    }
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(6)));
  }
  return val;
}

export function shiftFormulaRefs(raw: string, colDelta: number, rowDelta: number): string {
  if (!raw.startsWith('=')) return raw;
  return raw.replace(/(\$?)([A-Z]+)(\$?)(\d+)/gi, (_m, cAbs, colStr, rAbs, rowStr) => {
    const col = cAbs ? letterToColIndex(colStr) : Math.max(0, letterToColIndex(colStr) + colDelta);
    const row = rAbs ? parseInt(rowStr, 10) - 1 : Math.max(0, parseInt(rowStr, 10) - 1 + rowDelta);
    return `${cAbs}${colIndexToLetter(col)}${rAbs}${row + 1}`;
  });
}

export function smartAutoFillValue(raw: string, stepOffset: number, colDelta: number, rowDelta: number): string {
  if (raw.startsWith('=')) return shiftFormulaRefs(raw, colDelta, rowDelta);
  const trimmed = raw.trim();
  if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
    return String(Number(trimmed) + stepOffset);
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]) + stepOffset);
    return formatDateIso(d);
  }
  return raw;
}

export interface PivotRow {
  group: string;
  value: number;
  count: number;
}

export function buildPivotSummary(
  evaluated: Record<string, { display: string; value: EvalValue }>,
  rowColLetter: string,
  valColLetter: string,
  agg: 'sum' | 'count' | 'avg' | 'min' | 'max',
  maxRows = 50
): PivotRow[] {
  const buckets = new Map<string, number[]>();
  const rCol = rowColLetter.toUpperCase();
  const vCol = valColLetter.toUpperCase();
  for (let r = 2; r <= maxRows; r++) {
    const gKey = String(evaluated[`${rCol}${r}`]?.display || '').trim();
    if (!gKey) continue;
    const rawVal = evaluated[`${vCol}${r}`]?.value;
    const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal);
    if (!buckets.has(gKey)) buckets.set(gKey, []);
    if (!Number.isNaN(numVal) && String(rawVal ?? '').trim() !== '') {
      buckets.get(gKey)!.push(numVal);
    }
  }
  const out: PivotRow[] = [];
  for (const [group, nums] of buckets.entries()) {
    const count = nums.length;
    let value = 0;
    if (agg === 'count') value = count;
    else if (agg === 'sum') value = nums.reduce((a, b) => a + b, 0);
    else if (agg === 'avg') value = count ? nums.reduce((a, b) => a + b, 0) / count : 0;
    else if (agg === 'min') value = count ? Math.min(...nums) : 0;
    else if (agg === 'max') value = count ? Math.max(...nums) : 0;
    out.push({ group, value: Number(value.toFixed(2)), count });
  }
  return out;
}
