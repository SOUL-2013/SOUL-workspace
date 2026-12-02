import express from 'express';
import { db, calculateUserStorageBytes } from '../db.ts';
import { requireAuth, type AuthedRequest } from '../auth.ts';

export function createWorkspaceRouter() {
  const router = express.Router();

  router.get('/system/config', (_req, res) => {
    const disabledRow = db
      .prepare(`SELECT value FROM system_settings WHERE key = 'disabled_apps'`)
      .get() as { value: string } | undefined;
    const nameRow = db
      .prepare(`SELECT value FROM system_settings WHERE key = 'workspace_name'`)
      .get() as { value: string } | undefined;

    res.json({
      workspaceName: nameRow?.value || 'Soumadip Orbit Universal Labs',
      disabledApps: disabledRow ? JSON.parse(disabledRow.value) : [],
      capabilities: {
        pollinationsEnabled: true,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
        supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
        postgresConfigured: Boolean(process.env.DATABASE_URL),
      },
    });
  });

  router.get('/workspace/overview', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;

    const docs = db
      .prepare(`SELECT id, title, word_count, starred, updated_at FROM documents WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 6`)
      .all(userId);
    const sheets = db
      .prepare(`SELECT id, title, updated_at FROM spreadsheets WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 4`)
      .all(userId);
    const slides = db
      .prepare(`SELECT id, title, updated_at FROM presentations WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 4`)
      .all(userId);
    const files = db
      .prepare(`SELECT id, name, item_type, size_bytes, updated_at FROM drive_items WHERE owner_id = ? AND trashed = 0 ORDER BY updated_at DESC LIMIT 6`)
      .all(userId);
    const tasks = db
      .prepare(`SELECT id, title, status, priority, due_date FROM tasks WHERE owner_id = ? AND status != 'done' ORDER BY created_at DESC LIMIT 5`)
      .all(userId);
    const events = db
      .prepare(`SELECT id, title, start_iso, end_iso, color FROM calendar_events WHERE owner_id = ? ORDER BY start_iso ASC LIMIT 5`)
      .all(userId);
    const notifications = db
      .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`)
      .all(userId);
    const storage = calculateUserStorageBytes(userId);

    res.json({
      recentDocuments: [
        ...(docs as Record<string, unknown>[]).map((d) => ({ ...d, app: 'writer', updated_at: String(d.updated_at || '') })),
        ...(sheets as Record<string, unknown>[]).map((s) => ({ ...s, app: 'sheets', updated_at: String(s.updated_at || '') })),
        ...(slides as Record<string, unknown>[]).map((p) => ({ ...p, app: 'slides', updated_at: String(p.updated_at || '') })),
      ].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 8),
      recentFiles: files,
      upcomingTasks: tasks,
      upcomingEvents: events,
      notifications,
      storage,
    });
  });

  router.put('/workspace/preferences', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const { theme, pinnedApps, appOrder, recentApps, notificationPrefs, favoriteDocs, activeWorkspace } = req.body || {};
    const now = new Date().toISOString();

    const existing = db
      .prepare(`SELECT * FROM user_app_preferences WHERE user_id = ?`)
      .get(userId) as Record<string, unknown> | undefined;

    const nextTheme = theme === 'light' || theme === 'dark' ? theme : existing ? String(existing.theme) : 'dark';
    const nextPinned = Array.isArray(pinnedApps)
      ? JSON.stringify(pinnedApps)
      : existing
      ? String(existing.pinned_apps)
      : '["mail","writer","sheets","slides","drive","calendar","tasks","ai"]';
    const nextOrder = Array.isArray(appOrder)
      ? JSON.stringify(appOrder)
      : existing
      ? String(existing.app_order)
      : '["mail","writer","sheets","slides","database","drive","calendar","connect","notes","forms","tasks","pdf","contacts","whiteboard","ai"]';
    const nextRecent = Array.isArray(recentApps)
      ? JSON.stringify(recentApps.slice(0, 8))
      : existing
      ? String(existing.recent_apps)
      : '[]';
    const nextNotif = notificationPrefs && typeof notificationPrefs === 'object'
      ? JSON.stringify(notificationPrefs)
      : existing
      ? String(existing.notification_prefs)
      : '{"email":true,"tasks":true,"calendar":true,"connect":true}';
    const nextFavDocs = Array.isArray(favoriteDocs)
      ? JSON.stringify(favoriteDocs.slice(0, 40))
      : existing?.favorite_docs
      ? String(existing.favorite_docs)
      : '[]';
    const nextWorkspace = typeof activeWorkspace === 'string' && activeWorkspace.trim()
      ? activeWorkspace.trim()
      : existing?.active_workspace
      ? String(existing.active_workspace)
      : 'SOUL Core';

    db.prepare(
      `INSERT INTO user_app_preferences (user_id, theme, pinned_apps, app_order, recent_apps, notification_prefs, favorite_docs, active_workspace, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         theme = excluded.theme,
         pinned_apps = excluded.pinned_apps,
         app_order = excluded.app_order,
         recent_apps = excluded.recent_apps,
         notification_prefs = excluded.notification_prefs,
         favorite_docs = excluded.favorite_docs,
         active_workspace = excluded.active_workspace,
         updated_at = excluded.updated_at`
    ).run(userId, nextTheme, nextPinned, nextOrder, nextRecent, nextNotif, nextFavDocs, nextWorkspace, now);

    res.json({
      theme: nextTheme,
      pinnedApps: JSON.parse(nextPinned),
      appOrder: JSON.parse(nextOrder),
      recentApps: JSON.parse(nextRecent),
      notificationPrefs: JSON.parse(nextNotif),
      favoriteDocs: JSON.parse(nextFavDocs),
      activeWorkspace: nextWorkspace,
    });
  });

  router.get('/workspace/shared-files', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const driveFiles = db
      .prepare(`SELECT id, name, mime_type, size_bytes, updated_at FROM drive_items WHERE owner_id = ? AND item_type = 'file' AND trashed = 0 ORDER BY updated_at DESC LIMIT 60`)
      .all(userId) as Record<string, unknown>[];
    const docs = db
      .prepare(`SELECT id, title, word_count, content_html, updated_at FROM documents WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 30`)
      .all(userId) as Record<string, unknown>[];
    const sheets = db
      .prepare(`SELECT id, title, updated_at FROM spreadsheets WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 20`)
      .all(userId) as Record<string, unknown>[];
    const notes = db
      .prepare(`SELECT id, title, notebook, content_html, updated_at FROM notes_pages WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 30`)
      .all(userId) as Record<string, unknown>[];

    res.json({
      items: [
        ...driveFiles.map((f) => ({
          id: String(f.id),
          source: 'drive' as const,
          name: String(f.name),
          mimeType: String(f.mime_type || 'application/octet-stream'),
          sizeBytes: Number(f.size_bytes || 0),
          updatedAt: String(f.updated_at),
          previewText: '',
        })),
        ...docs.map((d) => ({
          id: String(d.id),
          source: 'writer' as const,
          name: `${String(d.title)}.docx`,
          mimeType: 'text/html',
          sizeBytes: Number(d.word_count || 0) * 6,
          updatedAt: String(d.updated_at),
          previewText: String(d.content_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 3500),
        })),
        ...sheets.map((s) => ({
          id: String(s.id),
          source: 'sheets' as const,
          name: `${String(s.title)}.xlsx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: 0,
          updatedAt: String(s.updated_at),
          previewText: '',
        })),
        ...notes.map((n) => ({
          id: String(n.id),
          source: 'notes' as const,
          name: `${String(n.title)} (${String(n.notebook)})`,
          mimeType: 'text/plain',
          sizeBytes: String(n.content_html || '').length,
          updatedAt: String(n.updated_at),
          previewText: String(n.content_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 3500),
        })),
      ],
    });
  });

  router.get('/workspace/search', requireAuth, (req: AuthedRequest, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ results: [] });
      return;
    }
    const pattern = `%${q}%`;
    const userId = req.user!.id;

    const docs = db
      .prepare(`SELECT id, title, updated_at FROM documents WHERE owner_id = ? AND (title LIKE ? OR content_html LIKE ?) LIMIT 8`)
      .all(userId, pattern, pattern) as Record<string, unknown>[];
    const sheets = db
      .prepare(`SELECT id, title, updated_at FROM spreadsheets WHERE owner_id = ? AND title LIKE ? LIMIT 6`)
      .all(userId, pattern) as Record<string, unknown>[];
    const slides = db
      .prepare(`SELECT id, title, updated_at FROM presentations WHERE owner_id = ? AND title LIKE ? LIMIT 6`)
      .all(userId, pattern) as Record<string, unknown>[];
    const files = db
      .prepare(`SELECT id, name as title, updated_at FROM drive_items WHERE owner_id = ? AND trashed = 0 AND name LIKE ? LIMIT 8`)
      .all(userId, pattern) as Record<string, unknown>[];
    const emails = db
      .prepare(`SELECT id, subject as title, from_address as subtitle, created_at as updated_at FROM mail_messages WHERE owner_id = ? AND (subject LIKE ? OR body_html LIKE ? OR from_address LIKE ?) LIMIT 8`)
      .all(userId, pattern, pattern, pattern) as Record<string, unknown>[];
    const tasks = db
      .prepare(`SELECT id, title, status as subtitle, created_at as updated_at FROM tasks WHERE owner_id = ? AND (title LIKE ? OR description LIKE ?) LIMIT 8`)
      .all(userId, pattern, pattern) as Record<string, unknown>[];
    const contacts = db
      .prepare(`SELECT id, full_name as title, email as subtitle, created_at as updated_at FROM contacts WHERE owner_id = ? AND (full_name LIKE ? OR email LIKE ? OR company LIKE ?) LIMIT 8`)
      .all(userId, pattern, pattern, pattern) as Record<string, unknown>[];
    const notes = db
      .prepare(`SELECT id, title, notebook as subtitle, updated_at FROM notes_pages WHERE owner_id = ? AND (title LIKE ? OR content_html LIKE ?) LIMIT 6`)
      .all(userId, pattern, pattern) as Record<string, unknown>[];

    const results = [
      ...docs.map((r) => ({ id: r.id, title: r.title, subtitle: 'SOUL Writer Document', app: 'writer', updated_at: r.updated_at })),
      ...sheets.map((r) => ({ id: r.id, title: r.title, subtitle: 'SOUL Sheets Workbook', app: 'sheets', updated_at: r.updated_at })),
      ...slides.map((r) => ({ id: r.id, title: r.title, subtitle: 'SOUL Slides Deck', app: 'slides', updated_at: r.updated_at })),
      ...files.map((r) => ({ id: r.id, title: r.title, subtitle: 'SOUL Drive File', app: 'drive', updated_at: r.updated_at })),
      ...emails.map((r) => ({ id: r.id, title: r.title || '(No subject)', subtitle: `Mail · ${r.subtitle}`, app: 'mail', updated_at: r.updated_at })),
      ...tasks.map((r) => ({ id: r.id, title: r.title, subtitle: `Task · ${r.subtitle}`, app: 'tasks', updated_at: r.updated_at })),
      ...contacts.map((r) => ({ id: r.id, title: r.title, subtitle: `Contact · ${r.subtitle}`, app: 'contacts', updated_at: r.updated_at })),
      ...notes.map((r) => ({ id: r.id, title: r.title, subtitle: `Note · ${r.subtitle}`, app: 'notes', updated_at: r.updated_at })),
    ];

    res.json({ results });
  });

  router.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`)
      .all(req.user!.id);
    res.json({ notifications: rows });
  });

  router.patch('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(
      req.params.id,
      req.user!.id
    );
    res.json({ success: true });
  });

  router.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.id);
    res.json({ success: true });
  });

  return router;
}
