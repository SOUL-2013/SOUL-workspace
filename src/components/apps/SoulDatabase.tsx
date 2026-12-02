import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Database,
  Plus,
  Table,
  Play,
  Trash2,
  Download,
  Upload,
  Pencil,
  X,
  BarChart2,
  FileSpreadsheet,
  GitBranch,
  Bookmark,
  ArrowUpDown,
  Search,
  KeyRound,
  Link2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface DbColumn {
  name: string;
  type: string;
  primaryKey?: boolean;
  notNull?: boolean;
  unique?: boolean;
  foreignKey?: string;
}

interface DbTable {
  name: string;
  physicalName: string;
  columns: DbColumn[];
}

interface SavedQuery {
  id: string;
  name: string;
  sql: string;
}

interface DbRelationship {
  id: string;
  fromTable: string;
  fromCol: string;
  toTable: string;
  toCol: string;
}

interface UserDatabase {
  id: string;
  name: string;
  description: string;
  tables: DbTable[];
  savedQueries?: SavedQuery[];
  relationships?: DbRelationship[];
}

type ViewTab = 'data' | 'form' | 'sql' | 'design' | 'relations' | 'report';

function parseCsvRows(text: string): Array<Record<string, string>> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let curr = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          curr += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(curr.trim());
        curr = '';
      } else {
        curr += ch;
      }
    }
    out.push(curr.trim());
    return out;
  };
  const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]+/g, '_'));
  const result: Array<Record<string, string>> = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = splitLine(lines[i]);
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) rec[h] = vals[idx] ?? '';
    });
    result.push(rec);
  }
  return result;
}

export function SoulDatabase() {
  const [databases, setDatabases] = useState<UserDatabase[]>([]);
  const [activeDbId, setActiveDbId] = useState('');
  const [activeTable, setActiveTable] = useState('');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [viewMode, setViewMode] = useState<ViewTab>('data');

  const [newDbName, setNewDbName] = useState('');
  const [newTableName, setNewTableName] = useState('');
  const [newColumns, setNewColumns] = useState<DbColumn[]>([
    { name: 'id', type: 'INTEGER', primaryKey: true },
    { name: 'name', type: 'TEXT', notNull: true },
    { name: 'amount', type: 'REAL' },
  ]);

  // Add column to existing table
  const [addColName, setAddColName] = useState('');
  const [addColType, setAddColType] = useState('TEXT');
  const [addColFk, setAddColFk] = useState('');
  const [confirmDropTable, setConfirmDropTable] = useState<string | null>(null);

  // Datasheet filter / sort
  const [dataSearch, setDataSearch] = useState('');
  const [sortCol, setSortCol] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [newRecord, setNewRecord] = useState<Record<string, string>>({});
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, string>>({});
  const [formIndex, setFormIndex] = useState(0);

  // SQL & Saved Queries
  const [sqlText, setSqlText] = useState('');
  const [sqlResult, setSqlResult] = useState<Array<Record<string, unknown>>>([]);
  const [sqlError, setSqlError] = useState('');
  const [sqlInfo, setSqlInfo] = useState('');
  const [saveQueryName, setSaveQueryName] = useState('');

  // Custom relationship builder
  const [relFromTable, setRelFromTable] = useState('');
  const [relFromCol, setRelFromCol] = useState('');
  const [relToTable, setRelToTable] = useState('');
  const [relToCol, setRelToCol] = useState('');

  const csvImportRef = useRef<HTMLInputElement>(null);
  const backupRestoreRef = useRef<HTMLInputElement>(null);

  const loadDatabases = async (selectDbId?: string, selectTable?: string) => {
    const res = await apiFetch<{ databases: UserDatabase[] }>('/api/databases');
    setDatabases(res.databases);
    const target =
      (selectDbId && res.databases.find((d) => d.id === selectDbId)) || res.databases[0];
    if (target) {
      setActiveDbId(target.id);
      const chosenTable =
        (selectTable && target.tables.find((t) => t.name === selectTable)?.name) ||
        target.tables[0]?.name ||
        '';
      setActiveTable(chosenTable);
      if (chosenTable) {
        loadRows(target.id, chosenTable);
        setSqlText(`SELECT * FROM ${chosenTable} LIMIT 50`);
      } else {
        setRows([]);
      }
    }
  };

  const loadRows = async (dbId: string, tbl: string) => {
    const res = await apiFetch<{ rows: Array<Record<string, unknown>> }>(
      `/api/databases/${dbId}/tables/${tbl}/rows`
    );
    setRows(res.rows);
    setFormIndex(0);
  };

  useEffect(() => {
    loadDatabases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentDb = databases.find((d) => d.id === activeDbId);
  const currentTableObj = currentDb?.tables.find((t) => t.name === activeTable);

  const availableForeignKeys = useMemo(() => {
    if (!currentDb) return [];
    const list: string[] = [];
    for (const t of currentDb.tables) {
      for (const c of t.columns) {
        list.push(`${t.name}.${c.name}`);
      }
    }
    return list;
  }, [currentDb]);

  const handleCreateDb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDbName.trim()) return;
    const res = await apiFetch<{ database: UserDatabase }>('/api/databases', {
      method: 'POST',
      body: JSON.stringify({ name: newDbName }),
    });
    setNewDbName('');
    loadDatabases(res.database.id);
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDbId || !newTableName.trim()) return;
    setSqlError('');
    try {
      await apiFetch(`/api/databases/${activeDbId}/tables`, {
        method: 'POST',
        body: JSON.stringify({ tableName: newTableName, columns: newColumns }),
      });
      const createdLogical = newTableName.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
      setNewTableName('');
      await loadDatabases(activeDbId, createdLogical);
      setViewMode('data');
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Failed to create table.');
    }
  };

  const handleAddColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDbId || !activeTable || !addColName.trim()) return;
    setSqlError('');
    try {
      await apiFetch(`/api/databases/${activeDbId}/tables/${activeTable}/columns`, {
        method: 'POST',
        body: JSON.stringify({
          name: addColName.trim(),
          type: addColType,
          foreignKey: addColFk,
        }),
      });
      setAddColName('');
      setAddColFk('');
      await loadDatabases(activeDbId, activeTable);
      setSqlInfo(`Column "${addColName.trim()}" added to ${activeTable}.`);
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Failed to add column.');
    }
  };

  const handleDropTable = async (tblName: string) => {
    if (!activeDbId) return;
    await apiFetch(`/api/databases/${activeDbId}/tables/${tblName}`, { method: 'DELETE' });
    setConfirmDropTable(null);
    await loadDatabases(activeDbId);
  };

  const handleInsertRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDbId || !activeTable) return;
    setSqlError('');
    try {
      await apiFetch(`/api/databases/${activeDbId}/tables/${activeTable}/rows`, {
        method: 'POST',
        body: JSON.stringify({ record: newRecord }),
      });
      setNewRecord({});
      loadRows(activeDbId, activeTable);
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Insert failed.');
    }
  };

  const openEditRowModal = (row: Record<string, unknown>) => {
    setEditingRow(row);
    const initial: Record<string, string> = {};
    currentTableObj?.columns.forEach((c) => {
      initial[c.name] = String(row[c.name] ?? '');
    });
    setEditDraft(initial);
  };

  const handleSaveEditRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow || !activeDbId || !activeTable) return;
    await apiFetch(`/api/databases/${activeDbId}/tables/${activeTable}/rows/${editingRow._rowid}`, {
      method: 'PUT',
      body: JSON.stringify({ record: editDraft }),
    });
    setEditingRow(null);
    loadRows(activeDbId, activeTable);
  };

  const handleDeleteRow = async (rowid: unknown) => {
    await apiFetch(`/api/databases/${activeDbId}/tables/${activeTable}/rows/${rowid}`, {
      method: 'DELETE',
    });
    loadRows(activeDbId, activeTable);
  };

  const handleRunSql = async (overrideSql?: string) => {
    if (!activeDbId) return;
    const queryToRun = overrideSql ?? sqlText;
    setSqlError('');
    setSqlInfo('');
    try {
      const res = await apiFetch<{ rows: Array<Record<string, unknown>>; changes?: number }>(
        `/api/databases/${activeDbId}/query`,
        {
          method: 'POST',
          body: JSON.stringify({ sql: queryToRun }),
        }
      );
      setSqlResult(res.rows || []);
      setSqlInfo(
        res.changes !== undefined
          ? `Query succeeded (${res.changes} rows affected).`
          : `Returned ${res.rows?.length || 0} rows.`
      );
      if (activeTable) loadRows(activeDbId, activeTable);
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Query failed.');
    }
  };

  const handleSaveQuery = async () => {
    if (!currentDb || !saveQueryName.trim() || !sqlText.trim()) return;
    const nextQueries: SavedQuery[] = [
      ...(currentDb.savedQueries || []),
      { id: crypto.randomUUID(), name: saveQueryName.trim(), sql: sqlText.trim() },
    ];
    const res = await apiFetch<{ database: UserDatabase }>(`/api/databases/${currentDb.id}/meta`, {
      method: 'PATCH',
      body: JSON.stringify({ savedQueries: nextQueries }),
    });
    setDatabases((prev) => prev.map((d) => (d.id === currentDb.id ? res.database : d)));
    setSaveQueryName('');
  };

  const handleDeleteSavedQuery = async (qid: string) => {
    if (!currentDb) return;
    const nextQueries = (currentDb.savedQueries || []).filter((q) => q.id !== qid);
    const res = await apiFetch<{ database: UserDatabase }>(`/api/databases/${currentDb.id}/meta`, {
      method: 'PATCH',
      body: JSON.stringify({ savedQueries: nextQueries }),
    });
    setDatabases((prev) => prev.map((d) => (d.id === currentDb.id ? res.database : d)));
  };

  const handleAddRelationship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDb || !relFromTable || !relFromCol || !relToTable || !relToCol) return;
    const nextRels: DbRelationship[] = [
      ...(currentDb.relationships || []),
      { id: crypto.randomUUID(), fromTable: relFromTable, fromCol: relFromCol, toTable: relToTable, toCol: relToCol },
    ];
    const res = await apiFetch<{ database: UserDatabase }>(`/api/databases/${currentDb.id}/meta`, {
      method: 'PATCH',
      body: JSON.stringify({ relationships: nextRels }),
    });
    setDatabases((prev) => prev.map((d) => (d.id === currentDb.id ? res.database : d)));
  };

  const handleDeleteRelationship = async (rid: string) => {
    if (!currentDb) return;
    const nextRels = (currentDb.relationships || []).filter((r) => r.id !== rid);
    const res = await apiFetch<{ database: UserDatabase }>(`/api/databases/${currentDb.id}/meta`, {
      method: 'PATCH',
      body: JSON.stringify({ relationships: nextRels }),
    });
    setDatabases((prev) => prev.map((d) => (d.id === currentDb.id ? res.database : d)));
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeDbId || !activeTable) return;
    const text = await file.text();
    const parsed = parseCsvRows(text);
    e.target.value = '';
    if (parsed.length === 0) {
      setSqlError('CSV has no data rows matching columns.');
      return;
    }
    const res = await apiFetch<{ imported: number }>(
      `/api/databases/${activeDbId}/tables/${activeTable}/import`,
      {
        method: 'POST',
        body: JSON.stringify({ rows: parsed }),
      }
    );
    setSqlInfo(`Imported ${res.imported} CSV rows into ${activeTable}.`);
    loadRows(activeDbId, activeTable);
  };

  const handleExportBackup = async () => {
    if (!activeDbId || !currentDb) return;
    const res = await apiFetch<{ backup: unknown }>(`/api/databases/${activeDbId}/export`);
    const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${currentDb.name.replace(/[^a-z0-9-_]+/gi, '_')}-backup.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const backup = parsed.backup || parsed;
      const res = await apiFetch<{ database: UserDatabase }>('/api/databases/restore', {
        method: 'POST',
        body: JSON.stringify({ backup }),
      });
      setSqlInfo(`Restored database "${res.database.name}".`);
      await loadDatabases(res.database.id);
    } catch (err) {
      setSqlError(err instanceof Error ? err.message : 'Invalid backup JSON file.');
    }
    e.target.value = '';
  };

  const handleExportDdl = () => {
    if (!currentDb) return;
    const ddl = currentDb.tables
      .map((t) => {
        const cols = t.columns.map((c) => {
          const pgType =
            c.type === 'INTEGER'
              ? 'INTEGER'
              : c.type === 'REAL'
              ? 'DOUBLE PRECISION'
              : c.type === 'BOOLEAN'
              ? 'BOOLEAN'
              : c.type === 'DATE'
              ? 'DATE'
              : 'TEXT';
          const parts = [
            `  "${c.name}" ${pgType}`,
            c.primaryKey ? 'PRIMARY KEY' : '',
            c.notNull && !c.primaryKey ? 'NOT NULL' : '',
            c.unique && !c.primaryKey ? 'UNIQUE' : '',
            c.foreignKey && c.foreignKey.includes('.')
              ? `REFERENCES "${c.foreignKey.split('.')[0]}"("${c.foreignKey.split('.')[1]}")`
              : '',
          ].filter(Boolean);
          return parts.join(' ');
        });
        return `CREATE TABLE "${t.name}" (\n${cols.join(',\n')}\n);`;
      })
      .join('\n\n');
    const blob = new Blob([ddl], { type: 'text/sql;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${currentDb.name.replace(/[^a-z0-9-_]+/gi, '_')}-schema.sql`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleExportCsv = () => {
    if (!currentTableObj || rows.length === 0) return;
    const cols = currentTableObj.columns.map((c) => c.name);
    const csv = [
      cols.join(','),
      ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeTable}.csv`;
    a.click();
  };

  const handleExportJson = () => {
    if (!currentTableObj || rows.length === 0) return;
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeTable}.json`;
    a.click();
  };

  const filteredAndSortedRows = useMemo(() => {
    let list = [...rows];
    if (dataSearch.trim()) {
      const q = dataSearch.toLowerCase();
      list = list.filter((r) =>
        Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))
      );
    }
    if (sortCol) {
      list.sort((a, b) => {
        const av = a[sortCol] ?? '';
        const bv = b[sortCol] ?? '';
        const an = Number(av);
        const bn = Number(bv);
        const cmp =
          !Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== ''
            ? an - bn
            : String(av).localeCompare(String(bv));
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return list;
  }, [rows, dataSearch, sortCol, sortDir]);

  const numericSummaries = useMemo(() => {
    if (!currentTableObj || rows.length === 0) return [];
    return currentTableObj.columns
      .filter((c) => c.type === 'INTEGER' || c.type === 'REAL')
      .map((col) => {
        const vals = rows.map((r) => Number(r[col.name])).filter((n) => !Number.isNaN(n));
        if (vals.length === 0) return null;
        const sum = vals.reduce((a, b) => a + b, 0);
        return {
          name: col.name,
          count: vals.length,
          sum,
          avg: sum / vals.length,
          min: Math.min(...vals),
          max: Math.max(...vals),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [currentTableObj, rows]);

  const derivedRelationships = useMemo(() => {
    if (!currentDb) return [];
    const list: DbRelationship[] = [...(currentDb.relationships || [])];
    for (const t of currentDb.tables) {
      for (const c of t.columns) {
        if (c.foreignKey && c.foreignKey.includes('.')) {
          const [toTable, toCol] = c.foreignKey.split('.');
          list.push({
            id: `fk-${t.name}-${c.name}`,
            fromTable: t.name,
            fromCol: c.name,
            toTable,
            toCol,
          });
        }
      }
    }
    return list;
  }, [currentDb]);

  const activeFormRow = rows[formIndex];

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Access Object Navigator */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-col gap-3 shrink-0">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded bg-[#A4373A] text-white flex items-center justify-center">
              <Database className="w-3 h-3" />
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              SQL & Access Studio
            </span>
          </div>
          <button
            type="button"
            title="Restore database from JSON backup"
            onClick={() => backupRestoreRef.current?.click()}
            className="text-[11px] text-[#A4373A] dark:text-rose-400 hover:underline flex items-center gap-1"
          >
            <Upload className="w-3 h-3" /> Restore
          </button>
          <input ref={backupRestoreRef} type="file" accept=".json,application/json" className="hidden" onChange={handleRestoreBackup} />
        </div>

        <form onSubmit={handleCreateDb} className="flex gap-1.5">
          <input
            type="text"
            placeholder="New database..."
            value={newDbName}
            onChange={(e) => setNewDbName(e.target.value)}
            className="flex-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
          />
          <button type="submit" aria-label="Create database" className="p-1.5 rounded-md bg-[#A4373A] text-white">
            <Plus className="w-4 h-4" />
          </button>
        </form>

        <div className="space-y-2 flex-1 overflow-y-auto">
          {databases.map((dbItem) => (
            <div key={dbItem.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2">
              <button
                type="button"
                onClick={() => {
                  setActiveDbId(dbItem.id);
                  if (dbItem.tables[0]) {
                    setActiveTable(dbItem.tables[0].name);
                    loadRows(dbItem.id, dbItem.tables[0].name);
                    setSqlText(`SELECT * FROM ${dbItem.tables[0].name} LIMIT 50`);
                  } else {
                    setActiveTable('');
                    setRows([]);
                  }
                }}
                className={`w-full flex items-center gap-2 text-xs font-semibold text-left ${
                  activeDbId === dbItem.id ? 'text-[#A4373A] dark:text-rose-400' : ''
                }`}
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{dbItem.name}</span>
              </button>

              {activeDbId === dbItem.id && (
                <div className="mt-2 pl-2 space-y-1">
                  {dbItem.tables.map((t) => (
                    <div key={t.name} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTable(t.name);
                          loadRows(dbItem.id, t.name);
                          setSqlText(`SELECT * FROM ${t.name} LIMIT 50`);
                        }}
                        className={`flex-1 flex items-center gap-1.5 px-2 py-1 rounded text-xs text-left min-w-0 ${
                          activeTable === t.name
                            ? 'bg-rose-50 text-[#A4373A] dark:bg-rose-950/40 dark:text-rose-300 font-semibold'
                            : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <Table className="w-3 h-3 shrink-0" />
                        <span className="truncate">{t.name}</span>
                      </button>
                      {confirmDropTable === t.name ? (
                        <div className="flex items-center gap-1 text-[10px]">
                          <button type="button" onClick={() => handleDropTable(t.name)} className="text-red-600 font-bold">Drop</button>
                          <button type="button" onClick={() => setConfirmDropTable(null)} className="text-slate-400">No</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Drop table ${t.name}`}
                          onClick={() => setConfirmDropTable(t.name)}
                          className="p-1 text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setViewMode('design')}
                    className="text-[11px] text-[#A4373A] dark:text-rose-400 hover:underline pl-2 pt-1 block"
                  >
                    + New Table
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {currentDb && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={handleExportBackup}
              className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
            >
              <Download className="w-3 h-3" /> Backup
            </button>
            <button
              type="button"
              onClick={handleExportDdl}
              className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1"
            >
              <Download className="w-3 h-3" /> SQL DDL
            </button>
          </div>
        )}
      </aside>

      {/* Main Studio */}
      <div className="flex-1 flex flex-col min-w-0 p-6 overflow-y-auto space-y-4">
        {!currentDb ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-sm text-slate-500">
            Create a database on the left to design tables, insert records, and run safe SQL queries.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-xl font-bold">{currentDb.name}</h1>
                <p className="text-xs text-slate-500">
                  {currentDb.tables.length} tables · {activeTable ? `Active: ${activeTable} (${rows.length} rows)` : 'No table selected'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#141821] border border-slate-200 dark:border-slate-800 text-xs">
                {(
                  [
                    { id: 'data', label: 'Datasheet' },
                    { id: 'form', label: 'Form Entry' },
                    { id: 'sql', label: 'SQL Studio' },
                    { id: 'design', label: 'Table Designer' },
                    { id: 'relations', label: 'Relationships' },
                    { id: 'report', label: 'Summary Report' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap ${
                      viewMode === m.id ? 'bg-white dark:bg-slate-800 text-[#A4373A] dark:text-rose-300 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {sqlError && (
              <div className="p-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs">
                {sqlError}
              </div>
            )}
            {sqlInfo && viewMode !== 'sql' && (
              <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs">
                {sqlInfo}
              </div>
            )}

            {viewMode === 'design' && (
              <div className="space-y-4">
                <form onSubmit={handleCreateTable} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 space-y-4">
                  <h2 className="font-display text-base font-semibold">Create New Table</h2>
                  <input
                    type="text"
                    required
                    placeholder="Table name (e.g. orders)"
                    value={newTableName}
                    onChange={(e) => setNewTableName(e.target.value)}
                    className="w-full max-w-sm px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
                  />
                  <div className="space-y-2">
                    {newColumns.map((col, idx) => (
                      <div key={idx} className="flex flex-wrap items-center gap-2 text-xs">
                        <input
                          type="text"
                          required
                          placeholder="Column name"
                          value={col.name}
                          onChange={(e) =>
                            setNewColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)))
                          }
                          className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono"
                        />
                        <select
                          value={col.type}
                          onChange={(e) =>
                            setNewColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, type: e.target.value } : c)))
                          }
                          className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                        >
                          <option value="INTEGER">INTEGER</option>
                          <option value="TEXT">TEXT</option>
                          <option value="REAL">REAL</option>
                          <option value="DATE">DATE</option>
                          <option value="BOOLEAN">BOOLEAN</option>
                        </select>
                        <select
                          aria-label="Foreign Key reference"
                          value={col.foreignKey || ''}
                          onChange={(e) =>
                            setNewColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, foreignKey: e.target.value } : c)))
                          }
                          className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                        >
                          <option value="">No Foreign Key</option>
                          {availableForeignKeys.map((fk) => (
                            <option key={fk} value={fk}>FK -&gt; {fk}</option>
                          ))}
                        </select>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(col.primaryKey)}
                            onChange={(e) =>
                              setNewColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, primaryKey: e.target.checked } : c)))
                            }
                          />
                          PK
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(col.notNull)}
                            onChange={(e) =>
                              setNewColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, notNull: e.target.checked } : c)))
                            }
                          />
                          NOT NULL
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(col.unique)}
                            onChange={(e) =>
                              setNewColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, unique: e.target.checked } : c)))
                            }
                          />
                          UNIQUE
                        </label>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setNewColumns((prev) => [...prev, { name: '', type: 'TEXT' }])}
                      className="text-xs text-[#A4373A] dark:text-rose-400 hover:underline"
                    >
                      + Add Column
                    </button>
                  </div>
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#A4373A] text-white text-xs font-medium">
                    Create Table
                  </button>
                </form>

                {currentTableObj && (
                  <form onSubmit={handleAddColumn} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 space-y-3 text-xs">
                    <h2 className="font-display text-sm font-semibold">Alter Table: {currentTableObj.name}</h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        required
                        placeholder="New column name"
                        value={addColName}
                        onChange={(e) => setAddColName(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono"
                      />
                      <select
                        value={addColType}
                        onChange={(e) => setAddColType(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                      >
                        <option value="TEXT">TEXT</option>
                        <option value="INTEGER">INTEGER</option>
                        <option value="REAL">REAL</option>
                        <option value="DATE">DATE</option>
                        <option value="BOOLEAN">BOOLEAN</option>
                      </select>
                      <select
                        value={addColFk}
                        onChange={(e) => setAddColFk(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                      >
                        <option value="">No Foreign Key</option>
                        {availableForeignKeys.filter((fk) => !fk.startsWith(`${currentTableObj.name}.`)).map((fk) => (
                          <option key={fk} value={fk}>FK -&gt; {fk}</option>
                        ))}
                      </select>
                      <button type="submit" className="px-3.5 py-1.5 rounded bg-[#A4373A] text-white font-medium">
                        Add Column
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {viewMode === 'data' && currentTableObj && (
              <div className="space-y-4">
                <form onSubmit={handleInsertRow} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 flex flex-wrap items-end gap-3">
                  {currentTableObj.columns.map((col) => (
                    <div key={col.name} className="min-w-[130px] flex-1">
                      <label className="block text-[11px] font-mono text-slate-500 mb-1">
                        {col.name} ({col.type}){col.foreignKey ? ` -> ${col.foreignKey}` : ''}
                      </label>
                      <input
                        type="text"
                        value={newRecord[col.name] || ''}
                        onChange={(e) => setNewRecord((prev) => ({ ...prev, [col.name]: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
                      />
                    </div>
                  ))}
                  <button type="submit" className="px-3.5 py-1.5 rounded-md bg-[#A4373A] text-white text-xs font-medium whitespace-nowrap">
                    Insert Row
                  </button>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="relative min-w-[200px] flex-1 max-w-sm">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={dataSearch}
                      onChange={(e) => setDataSearch(e.target.value)}
                      placeholder={`Filter ${currentTableObj.name} rows...`}
                      className="w-full pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => csvImportRef.current?.click()}
                      className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] flex items-center gap-1"
                    >
                      <Upload className="w-3.5 h-3.5" /> Import CSV
                    </button>
                    <input ref={csvImportRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCsv} />
                    <button type="button" onClick={handleExportCsv} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] flex items-center gap-1">
                      <Download className="w-3.5 h-3.5" /> CSV
                    </button>
                    <button type="button" onClick={handleExportJson} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] flex items-center gap-1">
                      <Download className="w-3.5 h-3.5" /> JSON
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 dark:bg-[#181C26] border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        {currentTableObj.columns.map((c) => (
                          <th key={c.name} className="px-3.5 py-2.5 font-mono font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                if (sortCol === c.name) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                                else {
                                  setSortCol(c.name);
                                  setSortDir('asc');
                                }
                              }}
                              className="inline-flex items-center gap-1 hover:text-[#A4373A]"
                            >
                              {c.primaryKey && <KeyRound className="w-3 h-3 text-amber-500" />}
                              {c.foreignKey && <Link2 className="w-3 h-3 text-[#0078D4]" />}
                              <span>{c.name}</span>
                              <ArrowUpDown className="w-3 h-3 opacity-50" />
                            </button>
                          </th>
                        ))}
                        <th className="px-3.5 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredAndSortedRows.length === 0 ? (
                        <tr>
                          <td colSpan={currentTableObj.columns.length + 1} className="px-4 py-6 text-center text-slate-500">
                            No matching records in {currentTableObj.name}.
                          </td>
                        </tr>
                      ) : (
                        filteredAndSortedRows.map((r, i) => (
                          <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            {currentTableObj.columns.map((c) => (
                              <td key={c.name} className="px-3.5 py-2 tabular-nums">
                                {String(r[c.name] ?? '')}
                              </td>
                            ))}
                            <td className="px-3.5 py-2 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  aria-label="Edit row"
                                  onClick={() => openEditRowModal(r)}
                                  className="text-slate-400 hover:text-[#A4373A]"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete row"
                                  onClick={() => handleDeleteRow(r._rowid)}
                                  className="text-slate-400 hover:text-red-500"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {viewMode === 'form' && currentTableObj && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 max-w-xl space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-[#A4373A]" /> Record Navigator ({rows.length ? `${formIndex + 1} of ${rows.length}` : '0 records'})
                  </span>
                  <div className="flex gap-1.5">
                    <button type="button" disabled={formIndex <= 0} onClick={() => setFormIndex((i) => Math.max(0, i - 1))} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40">Prev</button>
                    <button type="button" disabled={formIndex >= rows.length - 1} onClick={() => setFormIndex((i) => Math.min(rows.length - 1, i + 1))} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40">Next</button>
                  </div>
                </div>
                {activeFormRow ? (
                  <div className="space-y-2.5 text-xs">
                    {currentTableObj.columns.map((c) => (
                      <div key={c.name} className="grid grid-cols-3 gap-2 items-center border-b border-slate-100 dark:border-slate-800 pb-2">
                        <span className="font-mono text-slate-500">{c.name}</span>
                        <span className="col-span-2 font-medium tabular-nums">{String(activeFormRow[c.name] ?? '')}</span>
                      </div>
                    ))}
                    <button type="button" onClick={() => openEditRowModal(activeFormRow)} className="px-3.5 py-1.5 rounded bg-[#A4373A] text-white font-medium">
                      Edit This Record
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">No records yet. Insert a row in Datasheet view first.</div>
                )}
              </div>
            )}

            {viewMode === 'sql' && (
              <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
                <div className="xl:col-span-3 space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400">Templates:</span>
                      {activeTable && (
                        <>
                          <button type="button" onClick={() => setSqlText(`SELECT * FROM ${activeTable} LIMIT 50`)} className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-mono">SELECT *</button>
                          <button type="button" onClick={() => setSqlText(`SELECT COUNT(*) AS total_rows FROM ${activeTable}`)} className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-mono">COUNT(*)</button>
                          {currentTableObj?.columns[1] && (
                            <>
                              <button type="button" onClick={() => setSqlText(`SELECT ${currentTableObj.columns[1].name}, COUNT(*) AS cnt FROM ${activeTable} GROUP BY ${currentTableObj.columns[1].name}`)} className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-mono">GROUP BY</button>
                              <button type="button" onClick={() => setSqlText(`SELECT * FROM ${activeTable} ORDER BY ${currentTableObj.columns[1].name} ASC LIMIT 25`)} className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-mono">ORDER BY</button>
                            </>
                          )}
                          {currentDb.tables.length >= 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                const t1 = currentDb.tables[0];
                                const t2 = currentDb.tables[1];
                                setSqlText(`SELECT a.*, b.* FROM ${t1.name} a JOIN ${t2.name} b ON a.${t1.columns[0]?.name || 'id'} = b.${t2.columns[0]?.name || 'id'} LIMIT 25`);
                              }}
                              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-mono"
                            >
                              JOIN
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    <textarea
                      rows={4}
                      value={sqlText}
                      onChange={(e) => setSqlText(e.target.value)}
                      placeholder="SELECT * FROM projects LIMIT 50"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">{sqlInfo || 'Supports safe SELECT, JOIN, INSERT, UPDATE, DELETE on your database tables.'}</span>
                      <div className="flex items-center gap-2 text-xs">
                        <input
                          type="text"
                          value={saveQueryName}
                          onChange={(e) => setSaveQueryName(e.target.value)}
                          placeholder="Query label..."
                          className="w-32 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                        />
                        <button
                          type="button"
                          onClick={handleSaveQuery}
                          className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
                        >
                          <Bookmark className="w-3 h-3" /> Save
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRunSql()}
                          className="px-4 py-1.5 rounded-md bg-[#A4373A] text-white font-medium flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" /> Run Query
                        </button>
                      </div>
                    </div>
                  </div>

                  {sqlResult.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-[#181C26]">
                          <tr>
                            {Object.keys(sqlResult[0]).map((k) => (
                              <th key={k} className="px-3.5 py-2 font-mono">{k}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {sqlResult.map((row, idx) => (
                            <tr key={idx}>
                              {Object.values(row).map((val, j) => (
                                <td key={j} className="px-3.5 py-2 tabular-nums">{String(val ?? '')}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Saved Queries Drawer */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-2 text-xs h-fit">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-[#A4373A]" /> Saved Queries
                  </div>
                  {(currentDb.savedQueries || []).length === 0 ? (
                    <p className="text-slate-400">No saved queries yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {(currentDb.savedQueries || []).map((q) => (
                        <div key={q.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1017] space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold truncate">{q.name}</span>
                            <button type="button" aria-label={`Delete query ${q.name}`} onClick={() => handleDeleteSavedQuery(q.id)} className="text-slate-400 hover:text-red-500">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 truncate">{q.sql}</div>
                          <button
                            type="button"
                            onClick={() => {
                              setSqlText(q.sql);
                              handleRunSql(q.sql);
                            }}
                            className="text-[11px] text-[#A4373A] dark:text-rose-400 font-medium hover:underline"
                          >
                            Load & Run
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {viewMode === 'relations' && (
              <div className="space-y-4">
                <form onSubmit={handleAddRelationship} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 flex flex-wrap items-end gap-2 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">From Table</label>
                    <select value={relFromTable} onChange={(e) => setRelFromTable(e.target.value)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                      <option value="">Select...</option>
                      {currentDb.tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">From Column</label>
                    <select value={relFromCol} onChange={(e) => setRelFromCol(e.target.value)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                      <option value="">Select...</option>
                      {(currentDb.tables.find((t) => t.name === relFromTable)?.columns || []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <span className="pb-2 text-slate-400 font-bold">-&gt;</span>
                  <div>
                    <label className="block text-slate-400 mb-1">Target Table</label>
                    <select value={relToTable} onChange={(e) => setRelToTable(e.target.value)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                      <option value="">Select...</option>
                      {currentDb.tables.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Target Column</label>
                    <select value={relToCol} onChange={(e) => setRelToCol(e.target.value)} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                      <option value="">Select...</option>
                      {(currentDb.tables.find((t) => t.name === relToTable)?.columns || []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <button type="submit" className="px-3.5 py-1.5 rounded bg-[#A4373A] text-white font-medium">
                    Link Relation
                  </button>
                </form>

                {/* Schema Diagram Cards + Relations List */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <GitBranch className="w-4 h-4 text-[#A4373A]" />
                    <span>Entity Schema & Relationships ({currentDb.tables.length} tables · {derivedRelationships.length} links)</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {currentDb.tables.map((tbl) => (
                      <div key={tbl.name} className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden text-xs">
                        <div className="px-3 py-2 bg-slate-50 dark:bg-[#181C26] font-mono font-bold border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                          <span>{tbl.name}</span>
                          <span className="text-[10px] font-normal text-slate-400">{tbl.columns.length} cols</span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {tbl.columns.map((c) => (
                            <div key={c.name} className="px-3 py-1.5 flex items-center justify-between gap-2">
                              <span className="font-mono flex items-center gap-1">
                                {c.primaryKey && <KeyRound className="w-3 h-3 text-amber-500" />}
                                {c.foreignKey && <Link2 className="w-3 h-3 text-[#0078D4]" />}
                                {c.name}
                              </span>
                              <span className="text-[10px] text-slate-400">{c.type}{c.foreignKey ? ` -> ${c.foreignKey}` : ''}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {derivedRelationships.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                      <div className="font-semibold text-slate-500">Active Foreign Keys & Links</div>
                      {derivedRelationships.map((rel) => (
                        <div key={rel.id} className="flex items-center justify-between px-3 py-1.5 rounded bg-slate-50 dark:bg-[#0D1017] font-mono">
                          <span>{rel.fromTable}.{rel.fromCol} -&gt; {rel.toTable}.{rel.toCol}</span>
                          {!rel.id.startsWith('fk-') && (
                            <button type="button" onClick={() => handleDeleteRelationship(rel.id)} className="text-red-500 hover:underline font-sans">
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {viewMode === 'report' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 space-y-4">
                <div className="flex items-center gap-2 font-display font-bold text-sm">
                  <BarChart2 className="w-4 h-4 text-[#A4373A]" />
                  <span>Numeric Aggregation Report — {activeTable}</span>
                </div>
                {numericSummaries.length === 0 ? (
                  <div className="text-xs text-slate-500">No numeric columns with data found in {activeTable}.</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {numericSummaries.map((s) => (
                      <div key={s.name} className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
                        <div className="font-mono font-bold text-[#A4373A] dark:text-rose-400">{s.name}</div>
                        <div className="grid grid-cols-2 gap-2 tabular-nums">
                          <div><span className="text-slate-400">Sum:</span> <strong>{s.sum.toLocaleString()}</strong></div>
                          <div><span className="text-slate-400">Avg:</span> <strong>{s.avg.toFixed(2)}</strong></div>
                          <div><span className="text-slate-400">Min:</span> <strong>{s.min}</strong></div>
                          <div><span className="text-slate-400">Max:</span> <strong>{s.max}</strong></div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Inline Row Edit Modal */}
      {editingRow && currentTableObj && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <form onSubmit={handleSaveEditRow} className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">Edit Record #{String(editingRow._rowid)}</h3>
              <button type="button" onClick={() => setEditingRow(null)} aria-label="Close edit row"><X className="w-4 h-4" /></button>
            </div>
            {currentTableObj.columns.map((c) => (
              <div key={c.name}>
                <label className="block font-mono text-slate-500 mb-1">{c.name} ({c.type})</label>
                <input
                  type="text"
                  value={editDraft[c.name] ?? ''}
                  onChange={(e) => setEditDraft((prev) => ({ ...prev, [c.name]: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingRow(null)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#A4373A] text-white font-medium">Update Record</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
