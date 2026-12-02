import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR =
  process.env.SOUL_DATA_DIR ||
  (process.env.VERCEL
    ? path.join('/tmp', 'soul_workspace_data')
    : path.resolve(process.cwd(), 'data'));
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.resolve(DATA_DIR, 'soul_workspace.db');
export const db = new DatabaseSync(DB_PATH);

// Enable WAL and foreign keys
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function getUploadsDir(): string {
  return UPLOADS_DIR;
}

export function getStorageQuotaBytes(): number {
  const raw = Number(process.env.SOUL_STORAGE_QUOTA_BYTES || '1073741824');
  return Number.isFinite(raw) && raw > 0 ? raw : 1073741824; // 1 GiB default
}

export function initDatabaseSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'Member',
      status TEXT NOT NULL DEFAULT 'active',
      email_verified INTEGER NOT NULL DEFAULT 0,
      privacy_discoverable INTEGER NOT NULL DEFAULT 1,
      privacy_read_receipts INTEGER NOT NULL DEFAULT 1,
      storage_quota_bytes INTEGER NOT NULL DEFAULT 1073741824,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      user_agent TEXT DEFAULT '',
      ip_address TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_active_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_verifications (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_app_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      theme TEXT NOT NULL DEFAULT 'dark',
      pinned_apps TEXT NOT NULL DEFAULT '["mail","writer","sheets","slides","drive","calendar","tasks","ai"]',
      app_order TEXT NOT NULL DEFAULT '["mail","writer","sheets","slides","database","drive","calendar","connect","notes","forms","tasks","pdf","contacts","whiteboard","ai"]',
      recent_apps TEXT NOT NULL DEFAULT '[]',
      notification_prefs TEXT NOT NULL DEFAULT '{"email":true,"tasks":true,"calendar":true,"connect":true}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content_html TEXT NOT NULL DEFAULT '',
      header_text TEXT NOT NULL DEFAULT '',
      footer_text TEXT NOT NULL DEFAULT '',
      page_size TEXT NOT NULL DEFAULT 'letter',
      word_count INTEGER NOT NULL DEFAULT 0,
      starred INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS spreadsheets (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      sheets_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS presentations (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      theme TEXT NOT NULL DEFAULT 'cobalt',
      slides_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS drive_items (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      parent_id TEXT,
      name TEXT NOT NULL,
      item_type TEXT NOT NULL,
      mime_type TEXT DEFAULT '',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      storage_path TEXT DEFAULT '',
      starred INTEGER NOT NULL DEFAULT 0,
      trashed INTEGER NOT NULL DEFAULT 0,
      share_token TEXT DEFAULT '',
      share_permission TEXT NOT NULL DEFAULT 'private',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mail_accounts (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_type TEXT NOT NULL,
      email_address TEXT NOT NULL,
      display_name TEXT NOT NULL,
      smtp_host TEXT DEFAULT '',
      smtp_port INTEGER DEFAULT 587,
      smtp_user TEXT DEFAULT '',
      smtp_pass_enc TEXT DEFAULT '',
      imap_host TEXT DEFAULT '',
      imap_port INTEGER DEFAULT 993,
      signature_html TEXT DEFAULT '',
      configured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mail_messages (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id TEXT,
      thread_id TEXT NOT NULL,
      folder TEXT NOT NULL DEFAULT 'inbox',
      from_address TEXT NOT NULL,
      to_addresses TEXT NOT NULL DEFAULT '[]',
      cc_addresses TEXT NOT NULL DEFAULT '[]',
      bcc_addresses TEXT NOT NULL DEFAULT '[]',
      subject TEXT NOT NULL DEFAULT '',
      body_html TEXT NOT NULL DEFAULT '',
      attachments_json TEXT NOT NULL DEFAULT '[]',
      labels TEXT NOT NULL DEFAULT '[]',
      is_read INTEGER NOT NULL DEFAULT 0,
      is_starred INTEGER NOT NULL DEFAULT 0,
      is_important INTEGER NOT NULL DEFAULT 0,
      delivery_status TEXT NOT NULL DEFAULT 'local_draft',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      start_iso TEXT NOT NULL,
      end_iso TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#2563eb',
      recurrence TEXT NOT NULL DEFAULT 'none',
      reminder_minutes INTEGER DEFAULT 15,
      timezone TEXT NOT NULL DEFAULT 'UTC',
      attendees TEXT NOT NULL DEFAULT '[]',
      shared_public INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connect_channels (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      workspace_name TEXT NOT NULL DEFAULT 'SOUL Core',
      name TEXT NOT NULL,
      channel_type TEXT NOT NULL DEFAULT 'channel',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connect_messages (
      id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL REFERENCES connect_channels(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      attachment_name TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes_pages (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      notebook TEXT NOT NULL,
      section TEXT NOT NULL,
      title TEXT NOT NULL,
      content_html TEXT NOT NULL DEFAULT '',
      checklist_json TEXT NOT NULL DEFAULT '[]',
      favorite INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS forms (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      questions_json TEXT NOT NULL DEFAULT '[]',
      published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS form_responses (
      id TEXT PRIMARY KEY,
      form_id TEXT NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
      answers_json TEXT NOT NULL DEFAULT '{}',
      submitted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project TEXT NOT NULL DEFAULT 'General',
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'medium',
      due_date TEXT DEFAULT '',
      checklist_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      company TEXT DEFAULT '',
      role_title TEXT DEFAULT '',
      group_name TEXT NOT NULL DEFAULT 'General',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whiteboards (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      elements_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_databases (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      tables_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      app_id TEXT NOT NULL DEFAULT 'workspace',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_email TEXT DEFAULT '',
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT DEFAULT '',
      details TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content_html TEXT NOT NULL,
      word_count INTEGER NOT NULL DEFAULT 0,
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS drive_versions (
      id TEXT PRIMARY KEY,
      drive_item_id TEXT NOT NULL REFERENCES drive_items(id) ON DELETE CASCADE,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      storage_path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mail_folders (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mail_templates (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      body_html TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  const safeAddColumn = (table: string, column: string, definition: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
  };

  safeAddColumn('users', 'presence_status', `TEXT NOT NULL DEFAULT 'online'`);
  safeAddColumn('user_app_preferences', 'favorite_docs', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('user_app_preferences', 'active_workspace', `TEXT NOT NULL DEFAULT 'SOUL Core'`);
  safeAddColumn('documents', 'orientation', `TEXT NOT NULL DEFAULT 'portrait'`);
  safeAddColumn('documents', 'columns_count', `INTEGER NOT NULL DEFAULT 1`);
  safeAddColumn('documents', 'page_border', `INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn('documents', 'comments_json', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('documents', 'suggestions_json', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('spreadsheets', 'named_ranges_json', `TEXT NOT NULL DEFAULT '{}'`);
  safeAddColumn('spreadsheets', 'protected_sheets_json', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('presentations', 'master_json', `TEXT NOT NULL DEFAULT '{}'`);
  safeAddColumn('drive_items', 'share_expires_at', `TEXT DEFAULT ''`);
  safeAddColumn('drive_items', 'shared_with_json', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('mail_messages', 'scheduled_at', `TEXT DEFAULT ''`);
  safeAddColumn('calendar_events', 'calendar_name', `TEXT NOT NULL DEFAULT 'Primary'`);
  safeAddColumn('calendar_events', 'rsvp_status', `TEXT NOT NULL DEFAULT 'accepted'`);
  safeAddColumn('connect_messages', 'edited_at', `TEXT DEFAULT ''`);
  safeAddColumn('connect_messages', 'deleted', `INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn('connect_messages', 'reactions_json', `TEXT NOT NULL DEFAULT '{}'`);
  safeAddColumn('connect_messages', 'pinned', `INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn('connect_messages', 'reply_to_id', `TEXT DEFAULT ''`);
  safeAddColumn('connect_messages', 'meeting_url', `TEXT DEFAULT ''`);
  safeAddColumn('notes_pages', 'tags_json', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('notes_pages', 'parent_id', `TEXT DEFAULT ''`);
  safeAddColumn('notes_pages', 'attachments_json', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('forms', 'theme_color', `TEXT NOT NULL DEFAULT '#03787C'`);
  safeAddColumn('forms', 'max_responses', `INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn('tasks', 'category', `TEXT NOT NULL DEFAULT 'General'`);
  safeAddColumn('tasks', 'recurrence', `TEXT NOT NULL DEFAULT 'none'`);
  safeAddColumn('tasks', 'reminder_at', `TEXT DEFAULT ''`);
  safeAddColumn('tasks', 'assignee', `TEXT DEFAULT ''`);
  safeAddColumn('tasks', 'attachments_json', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('contacts', 'avatar_url', `TEXT DEFAULT ''`);
  safeAddColumn('contacts', 'secondary_email', `TEXT DEFAULT ''`);
  safeAddColumn('contacts', 'secondary_phone', `TEXT DEFAULT ''`);
  safeAddColumn('contacts', 'address', `TEXT DEFAULT ''`);
  safeAddColumn('contacts', 'favorite', `INTEGER NOT NULL DEFAULT 0`);
  safeAddColumn('user_databases', 'saved_queries_json', `TEXT NOT NULL DEFAULT '[]'`);
  safeAddColumn('user_databases', 'relationships_json', `TEXT NOT NULL DEFAULT '[]'`);

  const now = new Date().toISOString();
  const defaultAppsStmt = db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)`
  );
  defaultAppsStmt.run(
    'disabled_apps',
    '[]',
    now
  );
  defaultAppsStmt.run(
    'workspace_name',
    'Soumadip Orbit Universal Labs',
    now
  );
}

export function logAudit(
  actorId: string | null,
  actorEmail: string,
  action: string,
  targetType: string,
  targetId = '',
  details: Record<string, unknown> = {}
): void {
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, target_type, target_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, actorId, actorEmail, action, targetType, targetId, JSON.stringify(details), new Date().toISOString());
}

export function createNotification(
  userId: string,
  title: string,
  body: string,
  appId = 'workspace'
): void {
  db.prepare(
    `INSERT INTO notifications (id, user_id, title, body, app_id, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(crypto.randomUUID(), userId, title, body, appId, new Date().toISOString());
}

export function calculateUserStorageBytes(userId: string): {
  driveBytes: number;
  docsBytes: number;
  totalBytes: number;
  quotaBytes: number;
} {
  const userRow = db.prepare(`SELECT storage_quota_bytes FROM users WHERE id = ?`).get(userId) as
    | { storage_quota_bytes: number }
    | undefined;
  const driveRow = db
    .prepare(`SELECT COALESCE(SUM(size_bytes), 0) as total FROM drive_items WHERE owner_id = ?`)
    .get(userId) as { total: number };
  const docRow = db
    .prepare(`SELECT COALESCE(SUM(LENGTH(content_html)), 0) as total FROM documents WHERE owner_id = ?`)
    .get(userId) as { total: number };
  const sheetRow = db
    .prepare(`SELECT COALESCE(SUM(LENGTH(sheets_json)), 0) as total FROM spreadsheets WHERE owner_id = ?`)
    .get(userId) as { total: number };
  const slideRow = db
    .prepare(`SELECT COALESCE(SUM(LENGTH(slides_json)), 0) as total FROM presentations WHERE owner_id = ?`)
    .get(userId) as { total: number };

  const driveBytes = Number(driveRow?.total || 0);
  const docsBytes = Number(docRow?.total || 0) + Number(sheetRow?.total || 0) + Number(slideRow?.total || 0);
  const quotaBytes = Number(userRow?.storage_quota_bytes || getStorageQuotaBytes());
  return {
    driveBytes,
    docsBytes,
    totalBytes: driveBytes + docsBytes,
    quotaBytes,
  };
}

export function seedStarterWorkspaceForUser(userId: string, displayName: string, email: string): void {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  db.prepare(
    `INSERT OR IGNORE INTO user_app_preferences (user_id, updated_at) VALUES (?, ?)`
  ).run(userId, now);

  // Starter Writer Document
  db.prepare(
    `INSERT INTO documents (id, owner_id, title, content_html, header_text, footer_text, page_size, word_count, starred, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'letter', 42, 1, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    'Q4 Orbit Architecture Brief',
    `<h1>Q4 Orbit Architecture Brief</h1><p>Welcome to <strong>SOUL Writer</strong>, ${displayName}. This document is persisted directly in your SOUL WORKSPACE database and supports full rich-text formatting, tables, headers, footers, and DOCX/PDF/TXT export.</p><ul><li>Unified SOUL ID authentication</li><li>Real-time formula spreadsheets in SOUL Sheets</li><li>PostgreSQL-ready relational design</li></ul>`,
    'Soumadip Orbit Universal Labs — Confidential',
    'SOUL WORKSPACE',
    now,
    now
  );

  // Starter Spreadsheet with live formulas
  const starterSheets = [
    {
      id: 'sheet-1',
      name: 'Budget Overview',
      frozenRows: 1,
      frozenCols: 0,
      cells: {
        A1: { raw: 'Department', bold: true, bg: '#1e293b', color: '#f8fafc' },
        B1: { raw: 'Allocated ($)', bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' },
        C1: { raw: 'Spent ($)', bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' },
        D1: { raw: 'Remaining ($)', bold: true, bg: '#1e293b', color: '#f8fafc', align: 'right' },
        E1: { raw: 'Status', bold: true, bg: '#1e293b', color: '#f8fafc', align: 'center' },
        A2: { raw: 'Core Platform' },
        B2: { raw: '45000', numFormat: 'currency' },
        C2: { raw: '31200', numFormat: 'currency' },
        D2: { raw: '=B2-C2', numFormat: 'currency' },
        E2: { raw: '=IF(D2>5000,"Healthy","Watch")', align: 'center' },
        A3: { raw: 'Research Labs' },
        B3: { raw: '28000', numFormat: 'currency' },
        C3: { raw: '24900', numFormat: 'currency' },
        D3: { raw: '=B3-C3', numFormat: 'currency' },
        E3: { raw: '=IF(D3>5000,"Healthy","Watch")', align: 'center' },
        A4: { raw: 'Cloud Infrastructure' },
        B4: { raw: '18500', numFormat: 'currency' },
        C4: { raw: '11400', numFormat: 'currency' },
        D4: { raw: '=B4-C4', numFormat: 'currency' },
        E4: { raw: '=IF(D4>5000,"Healthy","Watch")', align: 'center' },
        A5: { raw: 'Total', bold: true },
        B5: { raw: '=SUM(B2:B4)', bold: true, numFormat: 'currency' },
        C5: { raw: '=SUM(C2:C4)', bold: true, numFormat: 'currency' },
        D5: { raw: '=SUM(D2:D4)', bold: true, numFormat: 'currency' },
        E5: { raw: '=CONCAT("Avg: ", ROUND(AVERAGE(D2:D4), 0))', bold: true, align: 'center' },
      },
    },
  ];
  db.prepare(
    `INSERT INTO spreadsheets (id, owner_id, title, sheets_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, 'Quarterly Operations Ledger', JSON.stringify(starterSheets), now, now);

  // Starter Presentation
  const starterSlides = [
    {
      id: 'slide-1',
      layout: 'title',
      background: '#0f172a',
      transition: 'fade',
      notes: 'Open with the unified SOUL WORKSPACE vision.',
      elements: [
        { id: 'el-1', type: 'text', x: 80, y: 150, w: 720, h: 80, text: 'SOUL WORKSPACE Ecosystem', fontSize: 40, color: '#ffffff', bold: true },
        { id: 'el-2', type: 'text', x: 80, y: 245, w: 780, h: 80, text: 'Where ideas meet advanced ecosystem — Soumadip Orbit Universal Labs', fontSize: 18, color: '#93c5fd', bold: false },
      ],
    },
    {
      id: 'slide-2',
      layout: 'content',
      background: '#1e293b',
      transition: 'slide',
      notes: 'Highlight integrated modules and SOUL ID single sign-on.',
      elements: [
        { id: 'el-3', type: 'text', x: 70, y: 60, w: 680, h: 52, text: 'Core Productivity Pillars', fontSize: 28, color: '#ffffff', bold: true },
        { id: 'el-4', type: 'shape', shape: 'rect', x: 70, y: 140, w: 230, h: 170, fill: '#1d4ed8', text: 'SOUL Writer & Sheets\nReal-time editing & formulas', color: '#ffffff' },
        { id: 'el-5', type: 'shape', shape: 'rect', x: 330, y: 140, w: 230, h: 170, fill: '#0369a1', text: 'SOUL Drive & Database\nReal files & SQL studio', color: '#ffffff' },
        { id: 'el-6', type: 'shape', shape: 'rect', x: 590, y: 140, w: 230, h: 170, fill: '#334155', text: 'SOUL AI & Connect\nGemini-assisted workflows', color: '#ffffff' },
      ],
    },
  ];
  db.prepare(
    `INSERT INTO presentations (id, owner_id, title, theme, slides_json, created_at, updated_at)
     VALUES (?, ?, ?, 'cobalt', ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, 'SOUL Platform Overview', JSON.stringify(starterSlides), now, now);

  // Starter Drive Folder
  db.prepare(
    `INSERT INTO drive_items (id, owner_id, parent_id, name, item_type, mime_type, size_bytes, starred, trashed, created_at, updated_at)
     VALUES (?, ?, NULL, 'Project Assets', 'folder', 'inode/directory', 0, 1, 0, ?, ?)`
  ).run(crypto.randomUUID(), userId, now, now);

  // Starter Calendar Event
  db.prepare(
    `INSERT INTO calendar_events (id, owner_id, title, description, start_iso, end_iso, color, recurrence, reminder_minutes, timezone, attendees, created_at)
     VALUES (?, ?, ?, ?, ?, ?, '#2563eb', 'none', 15, 'UTC', ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    'SOUL Ecosystem Planning Sync',
    'Review Q4 milestones across Writer, Sheets, and Drive.',
    `${today}T10:00:00.000Z`,
    `${today}T11:00:00.000Z`,
    JSON.stringify([email]),
    now
  );

  // Starter Connect Channel
  const chanId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO connect_channels (id, owner_id, workspace_name, name, channel_type, created_at)
     VALUES (?, ?, 'SOUL Core', 'general', 'channel', ?)`
  ).run(chanId, userId, now);
  db.prepare(
    `INSERT INTO connect_messages (id, channel_id, sender_id, sender_name, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), chanId, userId, displayName, 'Workspace initialized. Welcome to SOUL Connect.', now);

  // Starter Note
  db.prepare(
    `INSERT INTO notes_pages (id, owner_id, notebook, section, title, content_html, checklist_json, favorite, updated_at)
     VALUES (?, ?, 'Engineering', 'Architecture', 'Workspace Setup Checklist', '<p>Verify environment configuration before production deployment.</p>', ?, 1, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    JSON.stringify([
      { id: 'c1', text: 'Configure Supabase PostgreSQL & Storage keys', done: false },
      { id: 'c2', text: 'Verify GEMINI_API_KEY for SOUL AI', done: Boolean(process.env.GEMINI_API_KEY) },
      { id: 'c3', text: 'Configure SMTP credentials in SOUL Mail if sending external email', done: Boolean(process.env.SMTP_HOST) },
    ]),
    now
  );

  // Starter Tasks
  const taskStmt = db.prepare(
    `INSERT INTO tasks (id, owner_id, project, title, description, status, priority, due_date, checklist_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  taskStmt.run(
    crypto.randomUUID(),
    userId,
    'Platform Launch',
    'Review SOUL ID security policies',
    'Audit session management and password reset flows.',
    'in_progress',
    'high',
    today,
    JSON.stringify([{ id: 't1', text: 'Confirm scrypt password hashing', done: true }]),
    now
  );
  taskStmt.run(
    crypto.randomUUID(),
    userId,
    'Platform Launch',
    'Configure external SMTP relay for SOUL Mail',
    'Connect an external SMTP provider to enable live outbound mail delivery.',
    'todo',
    'medium',
    today,
    '[]',
    now
  );

  // Starter Contact
  db.prepare(
    `INSERT INTO contacts (id, owner_id, full_name, email, phone, company, role_title, group_name, notes, created_at)
     VALUES (?, ?, ?, ?, ?, 'Soumadip Orbit Universal Labs', 'Workspace Owner', 'Leadership', 'Primary SOUL ID account.', ?)`
  ).run(crypto.randomUUID(), userId, displayName, email, '+1 (555) 010-2400', now);

  // Starter Whiteboard
  db.prepare(
    `INSERT INTO whiteboards (id, owner_id, title, elements_json, updated_at)
     VALUES (?, ?, 'System Topology', ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    JSON.stringify([
      { id: 'wb-1', type: 'sticky', x: 80, y: 80, w: 190, h: 130, text: 'SOUL ID Auth\nSingle identity across 16 apps', color: '#fef08a' },
      { id: 'wb-2', type: 'rect', x: 340, y: 95, w: 180, h: 100, text: 'API & Storage Layer', color: '#2563eb' },
      { id: 'wb-3', type: 'arrow', x1: 270, y1: 145, x2: 340, y2: 145, color: '#64748b' },
    ]),
    now
  );

  // Starter Mail Welcome Brief (Honest local welcome, does not claim external SMTP delivery)
  const mailId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO mail_messages (id, owner_id, thread_id, folder, from_address, to_addresses, cc_addresses, bcc_addresses, subject, body_html, labels, is_read, is_starred, is_important, delivery_status, created_at)
     VALUES (?, ?, ?, 'inbox', 'workspace-system@soul.local', ?, '[]', '[]', ?, ?, '["Workspace"]', 0, 1, 1, 'local_system_notice', ?)`
  ).run(
    mailId,
    userId,
    mailId,
    JSON.stringify([email]),
    'Welcome to SOUL Mail — Configure Your External SMTP Mailbox',
    `Hello ${displayName},\n\nYour SOUL ID (${email}) is active across all 16 SOUL WORKSPACE applications.\n\nImportant Email Architecture Note:\n1. Your SOUL ID login email is "${email}".\n2. Your reserved workspace alias is "${email.split('@')[0]}@soul.example" (hosting external MX/DNS mailboxes requires configuring mail server infrastructure).\n3. To send real outbound emails from SOUL Mail, open Mail Accounts and connect an SMTP server (or set SMTP_HOST / SMTP_USER / SMTP_PASS on your server).\n\nUntil SMTP is configured, composing and sending safely saves drafts locally without pretending delivery occurred.`,
    now
  );

  // Starter Published Form
  const formId = crypto.randomUUID();
  const formSlug = `pulse-${crypto.randomBytes(3).toString('hex')}`;
  db.prepare(
    `INSERT INTO forms (id, owner_id, slug, title, description, questions_json, published, created_at)
     VALUES (?, ?, ?, 'Workspace Experience Pulse', 'Collect quick team feedback across SOUL WORKSPACE.', ?, 1, ?)`
  ).run(
    formId,
    userId,
    formSlug,
    JSON.stringify([
      { id: 'q1', label: 'Your Name or Team', type: 'short_text', required: true },
      { id: 'q2', label: 'Which SOUL app do you use most?', type: 'choice', required: true, options: ['SOUL Writer', 'SOUL Sheets', 'SOUL Slides', 'SOUL Drive'] },
      { id: 'q3', label: 'Overall Rating (1-5)', type: 'rating', required: true },
      { id: 'q4', label: 'Suggestions & Notes', type: 'long_text', required: false },
    ]),
    now
  );

  // Starter Relational Database with sample table & rows
  const userDbId = crypto.randomUUID();
  const uShort = userId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  const dShort = userDbId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
  const physProjects = `udb_${uShort}_${dShort}_projects`;
  db.exec(`CREATE TABLE IF NOT EXISTS "${physProjects}" ("id" INTEGER PRIMARY KEY, "name" TEXT, "owner" TEXT, "budget" REAL, "status" TEXT);`);
  db.prepare(`INSERT INTO "${physProjects}" ("id", "name", "owner", "budget", "status") VALUES (1, 'Orbit Core v2', ?, 45000, 'Active')`).run(displayName);
  db.prepare(`INSERT INTO "${physProjects}" ("id", "name", "owner", "budget", "status") VALUES (2, 'Vercel Edge Gateway', 'Platform Team', 22500, 'In Review')`).run();
  db.prepare(`INSERT INTO "${physProjects}" ("id", "name", "owner", "budget", "status") VALUES (3, 'Supabase Sync Bridge', 'Data Ops', 31000, 'Planned')`).run();
  db.prepare(
    `INSERT INTO user_databases (id, owner_id, name, description, tables_json, created_at)
     VALUES (?, ?, 'SOUL Operations DB', 'Starter relational database with projects ledger.', ?, ?)`
  ).run(
    userDbId,
    userId,
    JSON.stringify([
      {
        name: 'projects',
        physicalName: physProjects,
        columns: [
          { name: 'id', type: 'INTEGER', primaryKey: true },
          { name: 'name', type: 'TEXT' },
          { name: 'owner', type: 'TEXT' },
          { name: 'budget', type: 'REAL' },
          { name: 'status', type: 'TEXT' },
        ],
      },
    ]),
    now
  );

  // Starter Notification
  createNotification(
    userId,
    'Welcome to SOUL WORKSPACE',
    'Your SOUL ID account and all 16 productivity apps are ready.',
    'workspace'
  );
}
