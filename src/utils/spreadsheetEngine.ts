export interface CellData {
  raw: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bg?: string;
  border?: boolean;
  numFormat?: 'general' | 'currency' | 'percent' | 'number';
  colSpan?: number;
  rowSpan?: number;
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
  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (!inQuotes && ch === '(') {
      depth++;
      current += ch;
    } else if (!inQuotes && ch === ')') {
      depth--;
      current += ch;
    } else if (!inQuotes && depth === 0 && ch === ',') {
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

export function evaluateSheet(cells: CellMap): Record<string, { display: string; value: EvalValue; error?: string }> {
  const cache: Record<string, { display: string; value: EvalValue; error?: string }> = {};
  const visiting = new Set<string>();

  function evalCell(ref: string): EvalValue {
    const key = ref.replace(/\$/g, '').toUpperCase();
    if (cache[key]) {
      if (cache[key].error) throw new Error(cache[key].error);
      return cache[key].value;
    }
    if (visiting.has(key)) throw new Error('#CYCLE!');
    const cell = cells[key];
    if (!cell || cell.raw === '') {
      cache[key] = { display: '', value: '' };
      return '';
    }
    const raw = cell.raw;
    if (!raw.startsWith('=')) {
      const trimmed = raw.trim();
      if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
        const num = Number(trimmed);
        cache[key] = { display: formatDisplay(num, cell.numFormat), value: num };
        return num;
      }
      cache[key] = { display: raw, value: raw };
      return raw;
    }
    visiting.add(key);
    try {
      const val = evalExpression(raw.slice(1));
      cache[key] = { display: formatDisplay(val, cell.numFormat), value: val };
      return val;
    } catch (err) {
      const msg = err instanceof Error && err.message.startsWith('#') ? err.message : '#ERROR!';
      cache[key] = { display: msg, value: msg, error: msg };
      throw new Error(msg);
    } finally {
      visiting.delete(key);
    }
  }

  function resolveArgValues(argExpr: string): EvalValue[] {
    const trimmed = argExpr.trim();
    if (/^\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+$/i.test(trimmed)) {
      const refs = expandRange(trimmed);
      if (refs.length === 0) throw new Error('#REF!');
      return refs.map((r) => evalCell(r));
    }
    return [evalExpression(trimmed)];
  }

  function resolveNumericArgs(args: string[]): number[] {
    const nums: number[] = [];
    for (const arg of args) {
      const trimmed = arg.trim();
      if (/^\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+$/i.test(trimmed)) {
        const refs = expandRange(trimmed);
        for (const r of refs) {
          const v = evalCell(r);
          if (typeof v === 'number') nums.push(v);
          else if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) nums.push(Number(v));
        }
      } else {
        const v = evalExpression(trimmed);
        nums.push(toNumber(v));
      }
    }
    return nums;
  }

  function callFunction(name: string, rawArgsStr: string): EvalValue {
    const args = splitTopLevelArgs(rawArgsStr);
    switch (name.toUpperCase()) {
      case 'SUM': {
        const nums = resolveNumericArgs(args);
        return nums.reduce((acc, n) => acc + n, 0);
      }
      case 'AVERAGE': {
        const nums = resolveNumericArgs(args);
        if (nums.length === 0) throw new Error('#DIV/0!');
        return nums.reduce((acc, n) => acc + n, 0) / nums.length;
      }
      case 'COUNT': {
        let count = 0;
        for (const arg of args) {
          const vals = resolveArgValues(arg);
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
          const vals = resolveArgValues(arg);
          for (const v of vals) {
            if (v !== '') count++;
          }
        }
        return count;
      }
      case 'MAX': {
        const nums = resolveNumericArgs(args);
        return nums.length ? Math.max(...nums) : 0;
      }
      case 'MIN': {
        const nums = resolveNumericArgs(args);
        return nums.length ? Math.min(...nums) : 0;
      }
      case 'IF': {
        if (args.length < 2) throw new Error('#VALUE!');
        const cond = evalExpression(args[0]);
        if (isTruthy(cond)) return evalExpression(args[1]);
        return args[2] !== undefined ? evalExpression(args[2]) : false;
      }
      case 'AND': {
        if (args.length === 0) throw new Error('#VALUE!');
        for (const arg of args) {
          const vals = resolveArgValues(arg);
          for (const v of vals) {
            if (!isTruthy(v)) return false;
          }
        }
        return true;
      }
      case 'OR': {
        if (args.length === 0) throw new Error('#VALUE!');
        for (const arg of args) {
          const vals = resolveArgValues(arg);
          for (const v of vals) {
            if (isTruthy(v)) return true;
          }
        }
        return false;
      }
      case 'ROUND': {
        if (args.length < 1) throw new Error('#VALUE!');
        const val = toNumber(evalExpression(args[0]));
        const digits = args[1] !== undefined ? toNumber(evalExpression(args[1])) : 0;
        const factor = Math.pow(10, digits);
        return Math.round(val * factor) / factor;
      }
      case 'CONCAT': {
        let out = '';
        for (const arg of args) {
          const vals = resolveArgValues(arg);
          for (const v of vals) out += String(v);
        }
        return out;
      }
      case 'LEN': {
        if (args.length !== 1) throw new Error('#VALUE!');
        return String(evalExpression(args[0])).length;
      }
      case 'LEFT': {
        if (args.length < 1) throw new Error('#VALUE!');
        const s = String(evalExpression(args[0]));
        const n = args[1] !== undefined ? toNumber(evalExpression(args[1])) : 1;
        return s.slice(0, Math.max(0, Math.floor(n)));
      }
      case 'RIGHT': {
        if (args.length < 1) throw new Error('#VALUE!');
        const s = String(evalExpression(args[0]));
        const n = args[1] !== undefined ? toNumber(evalExpression(args[1])) : 1;
        const count = Math.max(0, Math.floor(n));
        return count === 0 ? '' : s.slice(-count);
      }
      case 'TODAY': {
        return new Date().toISOString().slice(0, 10);
      }
      case 'NOW': {
        return new Date().toISOString().replace('T', ' ').slice(0, 16);
      }
      default:
        throw new Error('#NAME?');
    }
  }

  function evalExpression(expr: string): EvalValue {
    // Pre-pass: resolve function calls from innermost/top-level by recursive parser over tokens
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
      // Find matching parenthesis directly in expr? Even simpler: parse sub-expressions from tokens!
      //Wait: since range arguments like B2:B5 contain colons, collecting raw string from tokens or recursive args works cleanly:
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
      if (tok.type === 'ident') {
        consume();
        if (peek()?.type === 'lparen') {
          consume();
          const rawArgs = extractRawArgsFromSource();
          return callFunction(tok.value, rawArgs);
        }
        const parsed = parseCellRef(tok.value);
        if (!parsed) throw new Error('#NAME?');
        return evalCell(tok.value);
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
  return cache;
}

export function formatDisplay(val: EvalValue, numFormat?: CellData['numFormat']): string {
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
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
