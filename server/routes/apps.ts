import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import nodemailer from 'nodemailer';
import {
  db,
  getUploadsDir,
  calculateUserStorageBytes,
  logAudit,
  createNotification,
} from '../db.ts';
import { requireAuth, requireRole, type AuthedRequest } from '../auth.ts';
import { sanitizeIdentifier, validateAndRewriteUserSql } from '../../src/utils/sqlGuard.ts';
import { generatePollinationsText, generatePollinationsImage } from '../pollinations.ts';

const uploadStorage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const authed = req as AuthedRequest;
    const userDir = path.resolve(getUploadsDir(), authed.user?.id || 'anonymous');
    if (!userDir.startsWith(getUploadsDir() + path.sep)) {
      cb(new Error('Invalid upload directory'), '');
      return;
    }
    if (!fs.existsSync(userDir)) {
      fs.mkdirSync(userDir, { recursive: true });
    }
    cb(null, userDir);
  },
  filename: (_req, file, cb) => {
    const safeExt = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max single file
});

export function createAppsRouter() {
  const router = express.Router();

  // ========================
  // 1. SOUL WRITER (/docs)
  // ========================
  function mapDocRow(r: Record<string, unknown>) {
    return {
      ...r,
      columns_count: Number(r.columns_count || 1),
      page_border: Boolean(r.page_border),
      comments: JSON.parse(String(r.comments_json || '[]')),
      suggestions: JSON.parse(String(r.suggestions_json || '[]')),
    };
  }

  router.get('/docs', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM documents WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ documents: rows.map(mapDocRow) });
  });

  router.post('/docs', requireAuth, (req: AuthedRequest, res) => {
    const { title, content_html, header_text, footer_text, page_size, orientation, columns_count, page_border } = req.body || {};
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const cleanHtml = String(content_html || '<p></p>');
    const plain = cleanHtml.replace(/<[^>]+>/g, ' ').trim();
    const wc = plain ? plain.split(/\s+/).length : 0;

    db.prepare(
      `INSERT INTO documents (id, owner_id, title, content_html, header_text, footer_text, page_size, orientation, columns_count, page_border, word_count, starred, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(title || 'Untitled Document').trim(),
      cleanHtml,
      String(header_text || ''),
      String(footer_text || ''),
      String(page_size || 'letter'),
      orientation === 'landscape' ? 'landscape' : 'portrait',
      Math.min(3, Math.max(1, Number(columns_count || 1))),
      page_border ? 1 : 0,
      wc,
      now,
      now
    );

    const created = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ document: mapDocRow(created) });
  });

  router.put('/docs/:id', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT id FROM documents WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const { title, content_html, header_text, footer_text, page_size, orientation, columns_count, page_border, starred, comments, suggestions } = req.body || {};
    const now = new Date().toISOString();
    const cleanHtml = content_html !== undefined ? String(content_html) : undefined;
    const plain = cleanHtml ? cleanHtml.replace(/<[^>]+>/g, ' ').trim() : undefined;
    const wc = plain !== undefined ? (plain ? plain.split(/\s+/).length : 0) : undefined;

    db.prepare(
      `UPDATE documents SET
         title = COALESCE(?, title),
         content_html = COALESCE(?, content_html),
         header_text = COALESCE(?, header_text),
         footer_text = COALESCE(?, footer_text),
         page_size = COALESCE(?, page_size),
         orientation = COALESCE(?, orientation),
         columns_count = COALESCE(?, columns_count),
         page_border = COALESCE(?, page_border),
         word_count = COALESCE(?, word_count),
         starred = COALESCE(?, starred),
         comments_json = COALESCE(?, comments_json),
         suggestions_json = COALESCE(?, suggestions_json),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      cleanHtml !== undefined ? cleanHtml : null,
      header_text !== undefined ? String(header_text) : null,
      footer_text !== undefined ? String(footer_text) : null,
      page_size !== undefined ? String(page_size) : null,
      orientation !== undefined ? (orientation === 'landscape' ? 'landscape' : 'portrait') : null,
      columns_count !== undefined ? Math.min(3, Math.max(1, Number(columns_count))) : null,
      page_border !== undefined ? (page_border ? 1 : 0) : null,
      wc !== undefined ? wc : null,
      starred !== undefined ? (starred ? 1 : 0) : null,
      Array.isArray(comments) ? JSON.stringify(comments) : null,
      Array.isArray(suggestions) ? JSON.stringify(suggestions) : null,
      now,
      req.params.id,
      req.user!.id
    );

    const updated = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ document: mapDocRow(updated) });
  });

  router.get('/docs/:id/versions', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM document_versions WHERE document_id = ? AND owner_id = ? ORDER BY created_at DESC LIMIT 30`)
      .all(req.params.id, req.user!.id);
    res.json({ versions: rows });
  });

  router.post('/docs/:id/versions', requireAuth, (req: AuthedRequest, res) => {
    const doc = db
      .prepare(`SELECT * FROM documents WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const id = crypto.randomUUID();
    const note = String(req.body?.note || 'Manual checkpoint').slice(0, 140);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO document_versions (id, document_id, owner_id, title, content_html, word_count, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.params.id, req.user!.id, String(doc.title), String(doc.content_html), Number(doc.word_count || 0), note, now);
    const created = db.prepare(`SELECT * FROM document_versions WHERE id = ?`).get(id);
    res.status(201).json({ version: created });
  });

  router.post('/docs/:id/versions/:versionId/restore', requireAuth, (req: AuthedRequest, res) => {
    const ver = db
      .prepare(`SELECT * FROM document_versions WHERE id = ? AND document_id = ? AND owner_id = ?`)
      .get(req.params.versionId, req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!ver) {
      res.status(404).json({ error: 'Version not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE documents SET title = ?, content_html = ?, word_count = ?, updated_at = ? WHERE id = ? AND owner_id = ?`
    ).run(String(ver.title), String(ver.content_html), Number(ver.word_count || 0), now, req.params.id, req.user!.id);
    const updated = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ document: mapDocRow(updated) });
  });

  router.delete('/docs/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM documents WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 2. SOUL SHEETS (/sheets)
  // ========================
  function mapSheetRow(r: Record<string, unknown>) {
    return {
      ...r,
      sheets: JSON.parse(String(r.sheets_json || '[]')),
      namedRanges: JSON.parse(String(r.named_ranges_json || '{}')),
      protectedSheets: JSON.parse(String(r.protected_sheets_json || '[]')),
    };
  }

  router.get('/sheets', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM spreadsheets WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ spreadsheets: rows.map(mapSheetRow) });
  });

  router.post('/sheets', requireAuth, (req: AuthedRequest, res) => {
    const { title, sheets, namedRanges, protectedSheets } = req.body || {};
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const initialSheets = Array.isArray(sheets) && sheets.length > 0
      ? sheets
      : [{ id: 'sheet-1', name: 'Sheet1', cells: {}, frozenRows: 0, frozenCols: 0 }];

    db.prepare(
      `INSERT INTO spreadsheets (id, owner_id, title, sheets_json, named_ranges_json, protected_sheets_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(title || 'Untitled Workbook').trim(),
      JSON.stringify(initialSheets),
      JSON.stringify(namedRanges && typeof namedRanges === 'object' ? namedRanges : {}),
      JSON.stringify(Array.isArray(protectedSheets) ? protectedSheets : []),
      now,
      now
    );

    const row = db.prepare(`SELECT * FROM spreadsheets WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ spreadsheet: mapSheetRow(row) });
  });

  router.put('/sheets/:id', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT id FROM spreadsheets WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'Spreadsheet not found.' });
      return;
    }

    const { title, sheets, namedRanges, protectedSheets } = req.body || {};
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE spreadsheets SET
         title = COALESCE(?, title),
         sheets_json = COALESCE(?, sheets_json),
         named_ranges_json = COALESCE(?, named_ranges_json),
         protected_sheets_json = COALESCE(?, protected_sheets_json),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      Array.isArray(sheets) ? JSON.stringify(sheets) : null,
      namedRanges && typeof namedRanges === 'object' ? JSON.stringify(namedRanges) : null,
      Array.isArray(protectedSheets) ? JSON.stringify(protectedSheets) : null,
      now,
      req.params.id,
      req.user!.id
    );

    const row = db.prepare(`SELECT * FROM spreadsheets WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ spreadsheet: mapSheetRow(row) });
  });

  router.delete('/sheets/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM spreadsheets WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 3. SOUL SLIDES (/slides)
  // ========================
  function mapSlideRow(r: Record<string, unknown>) {
    return {
      ...r,
      slides: JSON.parse(String(r.slides_json || '[]')),
      master: JSON.parse(String(r.master_json || '{}')),
    };
  }

  router.get('/slides', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM presentations WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ presentations: rows.map(mapSlideRow) });
  });

  router.post('/slides', requireAuth, (req: AuthedRequest, res) => {
    const { title, theme, slides, master } = req.body || {};
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const initialSlides = Array.isArray(slides) && slides.length > 0
      ? slides
      : [
          {
            id: crypto.randomUUID(),
            layout: 'title',
            background: '#0f172a',
            transition: 'fade',
            notes: '',
            elements: [
              { id: crypto.randomUUID(), type: 'text', x: 80, y: 160, w: 720, h: 70, text: String(title || 'New Presentation'), fontSize: 38, color: '#ffffff', bold: true },
              { id: crypto.randomUUID(), type: 'text', x: 80, y: 245, w: 600, h: 42, text: 'Click to edit subtitle', fontSize: 18, color: '#93c5fd', bold: false },
            ],
          },
        ];

    db.prepare(
      `INSERT INTO presentations (id, owner_id, title, theme, slides_json, master_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(title || 'Untitled Presentation').trim(),
      String(theme || 'cobalt'),
      JSON.stringify(initialSlides),
      JSON.stringify(master && typeof master === 'object' ? master : {}),
      now,
      now
    );

    const row = db.prepare(`SELECT * FROM presentations WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ presentation: mapSlideRow(row) });
  });

  router.put('/slides/:id', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT id FROM presentations WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'Presentation not found.' });
      return;
    }

    const { title, theme, slides, master } = req.body || {};
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE presentations SET
         title = COALESCE(?, title),
         theme = COALESCE(?, theme),
         slides_json = COALESCE(?, slides_json),
         master_json = COALESCE(?, master_json),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      theme !== undefined ? String(theme) : null,
      Array.isArray(slides) ? JSON.stringify(slides) : null,
      master && typeof master === 'object' ? JSON.stringify(master) : null,
      now,
      req.params.id,
      req.user!.id
    );

    const row = db.prepare(`SELECT * FROM presentations WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ presentation: mapSlideRow(row) });
  });

  router.delete('/slides/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM presentations WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 4. SOUL DRIVE (/drive)
  // ========================
  function mapDriveRow(r: Record<string, unknown>) {
    return {
      ...r,
      shared_with: JSON.parse(String(r.shared_with_json || '[]')),
    };
  }

  router.get('/drive', requireAuth, (req: AuthedRequest, res) => {
    const items = db
      .prepare(`SELECT * FROM drive_items WHERE owner_id = ? ORDER BY item_type DESC, name ASC`)
      .all(req.user!.id) as Record<string, unknown>[];
    const storage = calculateUserStorageBytes(req.user!.id);
    res.json({ items: items.map(mapDriveRow), storage });
  });

  router.post('/drive/folder', requireAuth, (req: AuthedRequest, res) => {
    const { name, parent_id } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Folder name is required.' });
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO drive_items (id, owner_id, parent_id, name, item_type, mime_type, size_bytes, starred, trashed, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'folder', 'inode/directory', 0, 0, 0, ?, ?)`
    ).run(id, req.user!.id, parent_id || null, String(name).trim(), now, now);

    const item = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ item: mapDriveRow(item) });
  });

  router.post('/drive/upload', requireAuth, upload.single('file'), (req: AuthedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No file provided.' });
      return;
    }
    const storage = calculateUserStorageBytes(req.user!.id);
    if (storage.totalBytes + file.size > storage.quotaBytes) {
      try {
        fs.unlinkSync(file.path);
      } catch {
        // ignore cleanup failure
      }
      res.status(413).json({ error: 'Storage quota exceeded. Delete unused files or request a quota increase.' });
      return;
    }

    const parentId = req.body?.parent_id ? String(req.body.parent_id) : null;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const relPath = path.relative(getUploadsDir(), file.path);

    db.prepare(
      `INSERT INTO drive_items (id, owner_id, parent_id, name, item_type, mime_type, size_bytes, storage_path, starred, trashed, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'file', ?, ?, ?, 0, 0, ?, ?)`
    ).run(
      id,
      req.user!.id,
      parentId,
      path.basename(file.originalname),
      file.mimetype || 'application/octet-stream',
      file.size,
      relPath,
      now,
      now
    );

    db.prepare(
      `INSERT INTO drive_versions (id, drive_item_id, owner_id, version_number, size_bytes, storage_path, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?)`
    ).run(crypto.randomUUID(), id, req.user!.id, file.size, relPath, now);

    const item = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(id) as Record<string, unknown>;
    const updatedStorage = calculateUserStorageBytes(req.user!.id);
    logAudit(req.user!.id, req.user!.email, 'DRIVE_FILE_UPLOADED', 'drive_item', id, { name: file.originalname, bytes: file.size });
    res.status(201).json({ item: mapDriveRow(item), storage: updatedStorage });
  });

  router.post('/drive/:id/version', requireAuth, upload.single('file'), (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT * FROM drive_items WHERE id = ? AND owner_id = ? AND item_type = 'file'`)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    const file = req.file;
    if (!existing || !file) {
      if (file) {
        try { fs.unlinkSync(file.path); } catch { /* ignore */ }
      }
      res.status(404).json({ error: 'Target file or replacement upload not found.' });
      return;
    }
    const maxRow = db
      .prepare(`SELECT COALESCE(MAX(version_number), 0) as mv FROM drive_versions WHERE drive_item_id = ?`)
      .get(req.params.id) as { mv: number };
    const nextVer = Number(maxRow.mv || 0) + 1;
    const relPath = path.relative(getUploadsDir(), file.path);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO drive_versions (id, drive_item_id, owner_id, version_number, size_bytes, storage_path, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), req.params.id, req.user!.id, nextVer, file.size, relPath, now);

    db.prepare(
      `UPDATE drive_items SET storage_path = ?, size_bytes = ?, mime_type = ?, updated_at = ? WHERE id = ? AND owner_id = ?`
    ).run(relPath, file.size, file.mimetype || String(existing.mime_type), now, req.params.id, req.user!.id);

    const updated = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ item: mapDriveRow(updated), storage: calculateUserStorageBytes(req.user!.id) });
  });

  router.get('/drive/:id/versions', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT id, drive_item_id, version_number, size_bytes, created_at FROM drive_versions WHERE drive_item_id = ? AND owner_id = ? ORDER BY version_number DESC`)
      .all(req.params.id, req.user!.id);
    res.json({ versions: rows });
  });

  router.post('/drive/:id/versions/:versionId/restore', requireAuth, (req: AuthedRequest, res) => {
    const ver = db
      .prepare(`SELECT * FROM drive_versions WHERE id = ? AND drive_item_id = ? AND owner_id = ?`)
      .get(req.params.versionId, req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!ver) {
      res.status(404).json({ error: 'Version not found.' });
      return;
    }
    db.prepare(
      `UPDATE drive_items SET storage_path = ?, size_bytes = ?, updated_at = ? WHERE id = ? AND owner_id = ?`
    ).run(String(ver.storage_path), Number(ver.size_bytes), new Date().toISOString(), req.params.id, req.user!.id);
    const updated = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ item: mapDriveRow(updated), storage: calculateUserStorageBytes(req.user!.id) });
  });

  router.post('/drive/bulk', requireAuth, (req: AuthedRequest, res) => {
    const { ids, action, parent_id } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ error: 'No items selected.' });
      return;
    }
    const now = new Date().toISOString();
    for (const rawId of ids) {
      const id = String(rawId);
      if (action === 'trash') {
        db.prepare(`UPDATE drive_items SET trashed = 1, updated_at = ? WHERE id = ? AND owner_id = ?`).run(now, id, req.user!.id);
      } else if (action === 'restore') {
        db.prepare(`UPDATE drive_items SET trashed = 0, updated_at = ? WHERE id = ? AND owner_id = ?`).run(now, id, req.user!.id);
      } else if (action === 'move') {
        db.prepare(`UPDATE drive_items SET parent_id = ?, updated_at = ? WHERE id = ? AND owner_id = ?`).run(parent_id || null, now, id, req.user!.id);
      } else if (action === 'delete') {
        const existing = db.prepare(`SELECT storage_path FROM drive_items WHERE id = ? AND owner_id = ?`).get(id, req.user!.id) as { storage_path?: string } | undefined;
        if (existing?.storage_path) {
          const resolved = path.resolve(getUploadsDir(), String(existing.storage_path));
          if (resolved.startsWith(getUploadsDir() + path.sep) && fs.existsSync(resolved)) {
            fs.unlinkSync(resolved);
          }
        }
        db.prepare(`DELETE FROM drive_items WHERE id = ? AND owner_id = ?`).run(id, req.user!.id);
      }
    }
    res.json({ success: true, storage: calculateUserStorageBytes(req.user!.id) });
  });

  router.get('/drive/download/:id', requireAuth, (req: AuthedRequest, res) => {
    const item = db
      .prepare(`SELECT * FROM drive_items WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!item || item.item_type !== 'file' || !item.storage_path) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const resolved = path.resolve(getUploadsDir(), String(item.storage_path));
    if (!resolved.startsWith(getUploadsDir() + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File payload missing from storage.' });
      return;
    }
    res.setHeader('Content-Type', String(item.mime_type || 'application/octet-stream'));
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(String(item.name))}"`);
    fs.createReadStream(resolved).pipe(res);
  });

  router.get('/drive/shared/:token', (req, res) => {
    const item = db
      .prepare(`SELECT * FROM drive_items WHERE share_token = ? AND share_permission IN ('view','edit') AND trashed = 0`)
      .get(req.params.token) as Record<string, unknown> | undefined;
    if (!item || item.item_type !== 'file' || !item.storage_path) {
      res.status(404).json({ error: 'Shared file not found or link revoked.' });
      return;
    }
    if (item.share_expires_at && String(item.share_expires_at).trim()) {
      if (new Date(String(item.share_expires_at)).getTime() < Date.now()) {
        res.status(410).json({ error: 'This shared link has expired.' });
        return;
      }
    }
    const resolved = path.resolve(getUploadsDir(), String(item.storage_path));
    if (!resolved.startsWith(getUploadsDir() + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Shared payload missing.' });
      return;
    }
    res.setHeader('Content-Type', String(item.mime_type || 'application/octet-stream'));
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(String(item.name))}"`);
    fs.createReadStream(resolved).pipe(res);
  });

  router.patch('/drive/:id', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT * FROM drive_items WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Drive item not found.' });
      return;
    }

    const { name, parent_id, starred, trashed, share_permission, share_expires_at, shared_with } = req.body || {};
    const now = new Date().toISOString();
    let shareToken = String(existing.share_token || '');
    if (share_permission && share_permission !== 'private' && !shareToken) {
      shareToken = crypto.randomBytes(16).toString('hex');
    } else if (share_permission === 'private') {
      shareToken = '';
    }

    db.prepare(
      `UPDATE drive_items SET
         name = COALESCE(?, name),
         parent_id = ?,
         starred = COALESCE(?, starred),
         trashed = COALESCE(?, trashed),
         share_permission = COALESCE(?, share_permission),
         share_token = ?,
         share_expires_at = COALESCE(?, share_expires_at),
         shared_with_json = COALESCE(?, shared_with_json),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      name !== undefined ? String(name).trim() : null,
      parent_id !== undefined ? (parent_id || null) : existing.parent_id,
      starred !== undefined ? (starred ? 1 : 0) : null,
      trashed !== undefined ? (trashed ? 1 : 0) : null,
      share_permission !== undefined ? String(share_permission) : null,
      shareToken,
      share_expires_at !== undefined ? String(share_expires_at) : null,
      Array.isArray(shared_with) ? JSON.stringify(shared_with) : null,
      now,
      req.params.id,
      req.user!.id
    );

    const updated = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ item: mapDriveRow(updated), storage: calculateUserStorageBytes(req.user!.id) });
  });

  router.post('/drive/:id/copy', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT * FROM drive_items WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    const newId = crypto.randomUUID();
    const now = new Date().toISOString();
    let newRelPath = '';

    if (existing.item_type === 'file' && existing.storage_path) {
      const src = path.resolve(getUploadsDir(), String(existing.storage_path));
      if (src.startsWith(getUploadsDir() + path.sep) && fs.existsSync(src)) {
        const ext = path.extname(String(existing.name));
        const destFile = `${crypto.randomUUID()}${ext}`;
        const destDir = path.resolve(getUploadsDir(), req.user!.id);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
        const dest = path.resolve(destDir, destFile);
        fs.copyFileSync(src, dest);
        newRelPath = path.relative(getUploadsDir(), dest);
      }
    }

    db.prepare(
      `INSERT INTO drive_items (id, owner_id, parent_id, name, item_type, mime_type, size_bytes, storage_path, starred, trashed, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`
    ).run(
      newId,
      req.user!.id,
      existing.parent_id ? String(existing.parent_id) : null,
      `Copy of ${String(existing.name)}`,
      String(existing.item_type),
      String(existing.mime_type || ''),
      Number(existing.size_bytes || 0),
      newRelPath,
      now,
      now
    );

    const item = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(newId) as Record<string, unknown>;
    res.status(201).json({ item: mapDriveRow(item), storage: calculateUserStorageBytes(req.user!.id) });
  });

  router.delete('/drive/:id', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT * FROM drive_items WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    if (existing.storage_path) {
      const resolved = path.resolve(getUploadsDir(), String(existing.storage_path));
      if (resolved.startsWith(getUploadsDir() + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    }
    db.prepare(`DELETE FROM drive_items WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true, storage: calculateUserStorageBytes(req.user!.id) });
  });

  // ========================
  // 5. SOUL MAIL (/mail)
  // ========================
  router.get('/mail', requireAuth, (req: AuthedRequest, res) => {
    const accounts = db
      .prepare(`SELECT id, account_type, email_address, display_name, smtp_host, smtp_port, imap_host, imap_port, signature_html, configured, created_at FROM mail_accounts WHERE owner_id = ?`)
      .all(req.user!.id);
    const messages = db
      .prepare(`SELECT * FROM mail_messages WHERE owner_id = ? ORDER BY created_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    const folders = db
      .prepare(`SELECT * FROM mail_folders WHERE owner_id = ? ORDER BY created_at ASC`)
      .all(req.user!.id);
    const templates = db
      .prepare(`SELECT * FROM mail_templates WHERE owner_id = ? ORDER BY created_at DESC`)
      .all(req.user!.id);

    const envSmtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

    res.json({
      providerStatus: {
        envSmtpConfigured,
        smtpHost: process.env.SMTP_HOST || null,
        soulIdEmail: req.user!.email,
        reservedSoulAddress: `${req.user!.username}@soul.example`,
        note: 'Creating a SOUL ID does not automatically provision DNS/MX records or an external mail server. Configure SMTP/IMAP below or via server environment variables to send external mail.',
      },
      accounts,
      folders,
      templates,
      messages: messages.map((m) => ({
        ...m,
        to_addresses: JSON.parse(String(m.to_addresses || '[]')),
        cc_addresses: JSON.parse(String(m.cc_addresses || '[]')),
        bcc_addresses: JSON.parse(String(m.bcc_addresses || '[]')),
        attachments: JSON.parse(String(m.attachments_json || '[]')),
        labels: JSON.parse(String(m.labels || '[]')),
        is_read: Boolean(m.is_read),
        is_starred: Boolean(m.is_starred),
        is_important: Boolean(m.is_important),
      })),
    });
  });

  router.post('/mail/folders', requireAuth, (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Folder name required.' });
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO mail_folders (id, owner_id, name, created_at) VALUES (?, ?, ?, ?)`).run(
      id,
      req.user!.id,
      name,
      now
    );
    res.status(201).json({ folder: { id, owner_id: req.user!.id, name, created_at: now } });
  });

  router.delete('/mail/folders/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM mail_folders WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  router.post('/mail/templates', requireAuth, (req: AuthedRequest, res) => {
    const { name, subject, body_html } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Template name required.' });
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO mail_templates (id, owner_id, name, subject, body_html, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      id,
      req.user!.id,
      String(name).trim(),
      String(subject || ''),
      String(body_html || ''),
      now
    );
    res.status(201).json({ template: { id, name: String(name).trim(), subject: String(subject || ''), body_html: String(body_html || ''), created_at: now } });
  });

  router.delete('/mail/templates/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM mail_templates WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  router.post('/mail/accounts', requireAuth, (req: AuthedRequest, res) => {
    const { email_address, display_name, smtp_host, smtp_port, smtp_user, smtp_pass, imap_host, imap_port, signature_html } = req.body || {};
    if (!email_address || !smtp_host) {
      res.status(400).json({ error: 'Email address and SMTP host are required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO mail_accounts (id, owner_id, account_type, email_address, display_name, smtp_host, smtp_port, smtp_user, smtp_pass_enc, imap_host, imap_port, signature_html, configured, created_at)
       VALUES (?, ?, 'external_smtp_imap', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      id,
      req.user!.id,
      String(email_address).trim(),
      String(display_name || req.user!.display_name),
      String(smtp_host).trim(),
      Number(smtp_port || 587),
      String(smtp_user || '').trim(),
      String(smtp_pass || ''),
      String(imap_host || '').trim(),
      Number(imap_port || 993),
      String(signature_html || ''),
      new Date().toISOString()
    );
    res.status(201).json({ success: true, id });
  });

  router.patch('/mail/accounts/:id', requireAuth, (req: AuthedRequest, res) => {
    const { signature_html } = req.body || {};
    db.prepare(`UPDATE mail_accounts SET signature_html = COALESCE(?, signature_html) WHERE id = ? AND owner_id = ?`).run(
      signature_html !== undefined ? String(signature_html) : null,
      req.params.id,
      req.user!.id
    );
    res.json({ success: true });
  });

  router.delete('/mail/accounts/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM mail_accounts WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  router.post('/mail/drafts', requireAuth, (req: AuthedRequest, res) => {
    const { id, to, cc, bcc, subject, body_html, thread_id, attachments, scheduled_at } = req.body || {};
    const now = new Date().toISOString();
    const toArr = Array.isArray(to) ? to : String(to || '').split(',').map((s) => s.trim()).filter(Boolean);
    const ccArr = Array.isArray(cc) ? cc : String(cc || '').split(',').map((s) => s.trim()).filter(Boolean);
    const bccArr = Array.isArray(bcc) ? bcc : String(bcc || '').split(',').map((s) => s.trim()).filter(Boolean);
    const attArr = Array.isArray(attachments) ? attachments : [];
    const targetFolder = scheduled_at ? 'scheduled' : 'drafts';

    if (id) {
      const existing = db.prepare(`SELECT id FROM mail_messages WHERE id = ? AND owner_id = ?`).get(id, req.user!.id);
      if (existing) {
        db.prepare(
          `UPDATE mail_messages SET folder = ?, to_addresses = ?, cc_addresses = ?, bcc_addresses = ?, subject = ?, body_html = ?, attachments_json = ?, scheduled_at = ? WHERE id = ? AND owner_id = ?`
        ).run(
          targetFolder,
          JSON.stringify(toArr),
          JSON.stringify(ccArr),
          JSON.stringify(bccArr),
          String(subject || ''),
          String(body_html || ''),
          JSON.stringify(attArr),
          String(scheduled_at || ''),
          id,
          req.user!.id
        );
        res.json({ id });
        return;
      }
    }

    const msgId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO mail_messages (id, owner_id, thread_id, folder, from_address, to_addresses, cc_addresses, bcc_addresses, subject, body_html, attachments_json, scheduled_at, is_read, delivery_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      msgId,
      req.user!.id,
      String(thread_id || msgId),
      targetFolder,
      req.user!.email,
      JSON.stringify(toArr),
      JSON.stringify(ccArr),
      JSON.stringify(bccArr),
      String(subject || ''),
      String(body_html || ''),
      JSON.stringify(attArr),
      String(scheduled_at || ''),
      scheduled_at ? 'scheduled' : 'local_draft',
      now
    );
    res.status(201).json({ id: msgId });
  });

  router.post('/mail/send', requireAuth, async (req: AuthedRequest, res) => {
    const { draftId, accountId, to, cc, bcc, subject, body_html, thread_id, attachments, scheduled_at } = req.body || {};
    const toArr = Array.isArray(to) ? to : String(to || '').split(',').map((s) => s.trim()).filter(Boolean);
    const ccArr = Array.isArray(cc) ? cc : String(cc || '').split(',').map((s) => s.trim()).filter(Boolean);
    const bccArr = Array.isArray(bcc) ? bcc : String(bcc || '').split(',').map((s) => s.trim()).filter(Boolean);
    const attArr = Array.isArray(attachments) ? attachments : [];

    if (toArr.length === 0) {
      res.status(400).json({ error: 'At least one recipient email address is required.' });
      return;
    }

    if (scheduled_at && new Date(String(scheduled_at)).getTime() > Date.now() + 5000) {
      const msgId = draftId || crypto.randomUUID();
      const now = new Date().toISOString();
      if (draftId) {
        db.prepare(
          `UPDATE mail_messages SET folder = 'scheduled', delivery_status = 'scheduled', scheduled_at = ?, to_addresses = ?, cc_addresses = ?, bcc_addresses = ?, subject = ?, body_html = ?, attachments_json = ? WHERE id = ? AND owner_id = ?`
        ).run(String(scheduled_at), JSON.stringify(toArr), JSON.stringify(ccArr), JSON.stringify(bccArr), String(subject || ''), String(body_html || ''), JSON.stringify(attArr), draftId, req.user!.id);
      } else {
        db.prepare(
          `INSERT INTO mail_messages (id, owner_id, account_id, thread_id, folder, from_address, to_addresses, cc_addresses, bcc_addresses, subject, body_html, attachments_json, scheduled_at, is_read, delivery_status, created_at)
           VALUES (?, ?, ?, ?, 'scheduled', ?, ?, ?, ?, ?, ?, ?, ?, 1, 'scheduled', ?)`
        ).run(msgId, req.user!.id, accountId || null, String(thread_id || msgId), req.user!.email, JSON.stringify(toArr), JSON.stringify(ccArr), JSON.stringify(bccArr), String(subject || ''), String(body_html || ''), JSON.stringify(attArr), String(scheduled_at), now);
      }
      res.status(202).json({ scheduled: true, id: msgId, scheduled_at });
      return;
    }

    // Resolve SMTP credentials: user-configured account or server env
    let smtpConfig: { host: string; port: number; user: string; pass: string; from: string } | null = null;
    if (accountId) {
      const acc = db
        .prepare(`SELECT * FROM mail_accounts WHERE id = ? AND owner_id = ? AND configured = 1`)
        .get(accountId, req.user!.id) as Record<string, unknown> | undefined;
      if (acc && acc.smtp_host && acc.smtp_user && acc.smtp_pass_enc) {
        smtpConfig = {
          host: String(acc.smtp_host),
          port: Number(acc.smtp_port || 587),
          user: String(acc.smtp_user),
          pass: String(acc.smtp_pass_enc),
          from: String(acc.email_address),
        };
      }
    } else if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      smtpConfig = {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
      };
    }

    if (!smtpConfig) {
      const fallbackId = draftId || crypto.randomUUID();
      const now = new Date().toISOString();
      if (!draftId) {
        db.prepare(
          `INSERT INTO mail_messages (id, owner_id, thread_id, folder, from_address, to_addresses, cc_addresses, bcc_addresses, subject, body_html, attachments_json, is_read, delivery_status, created_at)
           VALUES (?, ?, ?, 'drafts', ?, ?, ?, ?, ?, ?, ?, 1, 'provider_not_configured', ?)`
        ).run(
          fallbackId,
          req.user!.id,
          String(thread_id || fallbackId),
          req.user!.email,
          JSON.stringify(toArr),
          JSON.stringify(ccArr),
          JSON.stringify(bccArr),
          String(subject || ''),
          String(body_html || ''),
          JSON.stringify(attArr),
          now
        );
      }
      res.status(503).json({
        error: 'External email provider is not configured. Message saved to Drafts — configure SMTP settings in Mail Accounts or server environment variables to send real emails.',
        savedDraftId: fallbackId,
      });
      return;
    }

    try {
      const transporter = nodemailer.createTransport({
        host: smtpConfig.host,
        port: smtpConfig.port,
        secure: smtpConfig.port === 465 || process.env.SMTP_SECURE === 'true',
        auth: { user: smtpConfig.user, pass: smtpConfig.pass },
      });

      const mailerAttachments: Array<{ filename: string; path?: string; content?: Buffer; contentType?: string }> = [];
      for (const att of attArr) {
        if (att?.driveId) {
          const item = db
            .prepare(`SELECT name, storage_path, mime_type FROM drive_items WHERE id = ? AND owner_id = ?`)
            .get(String(att.driveId), req.user!.id) as { name: string; storage_path: string; mime_type: string } | undefined;
          if (item?.storage_path) {
            const p = path.resolve(getUploadsDir(), String(item.storage_path));
            if (p.startsWith(getUploadsDir() + path.sep) && fs.existsSync(p)) {
              mailerAttachments.push({ filename: item.name, path: p, contentType: item.mime_type });
            }
          }
        } else if (att?.dataUrl && att?.name) {
          const comma = String(att.dataUrl).indexOf(',');
          if (comma > 0) {
            const b64 = String(att.dataUrl).slice(comma + 1);
            mailerAttachments.push({
              filename: String(att.name),
              content: Buffer.from(b64, 'base64'),
              contentType: att.type ? String(att.type) : undefined,
            });
          }
        }
      }

      await transporter.sendMail({
        from: smtpConfig.from,
        to: toArr.join(', '),
        cc: ccArr.length ? ccArr.join(', ') : undefined,
        bcc: bccArr.length ? bccArr.join(', ') : undefined,
        subject: String(subject || '(No subject)'),
        html: String(body_html || ''),
        attachments: mailerAttachments.length ? mailerAttachments : undefined,
      });

      const msgId = draftId || crypto.randomUUID();
      const now = new Date().toISOString();
      if (draftId) {
        db.prepare(
          `UPDATE mail_messages SET folder = 'sent', delivery_status = 'sent_via_smtp', scheduled_at = '', to_addresses = ?, cc_addresses = ?, bcc_addresses = ?, subject = ?, body_html = ?, attachments_json = ? WHERE id = ? AND owner_id = ?`
        ).run(JSON.stringify(toArr), JSON.stringify(ccArr), JSON.stringify(bccArr), String(subject || ''), String(body_html || ''), JSON.stringify(attArr), draftId, req.user!.id);
      } else {
        db.prepare(
          `INSERT INTO mail_messages (id, owner_id, account_id, thread_id, folder, from_address, to_addresses, cc_addresses, bcc_addresses, subject, body_html, attachments_json, is_read, delivery_status, created_at)
           VALUES (?, ?, ?, ?, 'sent', ?, ?, ?, ?, ?, ?, ?, 1, 'sent_via_smtp', ?)`
        ).run(
          msgId,
          req.user!.id,
          accountId || null,
          String(thread_id || msgId),
          smtpConfig.from,
          JSON.stringify(toArr),
          JSON.stringify(ccArr),
          JSON.stringify(bccArr),
          String(subject || ''),
          String(body_html || ''),
          JSON.stringify(attArr),
          now
        );
      }
      res.json({ sent: true, id: msgId });
    } catch (err) {
      res.status(502).json({
        error: `SMTP delivery failed: ${err instanceof Error ? err.message : 'Unknown transport error'}`,
      });
    }
  });

  router.patch('/mail/:id', requireAuth, (req: AuthedRequest, res) => {
    const { folder, is_read, is_starred, is_important, labels } = req.body || {};
    db.prepare(
      `UPDATE mail_messages SET
         folder = COALESCE(?, folder),
         is_read = COALESCE(?, is_read),
         is_starred = COALESCE(?, is_starred),
         is_important = COALESCE(?, is_important),
         labels = COALESCE(?, labels)
       WHERE id = ? AND owner_id = ?`
    ).run(
      folder !== undefined ? String(folder) : null,
      is_read !== undefined ? (is_read ? 1 : 0) : null,
      is_starred !== undefined ? (is_starred ? 1 : 0) : null,
      is_important !== undefined ? (is_important ? 1 : 0) : null,
      Array.isArray(labels) ? JSON.stringify(labels) : null,
      req.params.id,
      req.user!.id
    );
    res.json({ success: true });
  });

  router.post('/mail/empty-trash', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM mail_messages WHERE folder = 'trash' AND owner_id = ?`).run(req.user!.id);
    res.json({ success: true });
  });

  router.delete('/mail/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM mail_messages WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 6. SOUL CALENDAR (/calendar)
  // ========================
  router.get('/calendar', requireAuth, (req: AuthedRequest, res) => {
    const events = db
      .prepare(`SELECT * FROM calendar_events WHERE owner_id = ? ORDER BY start_iso ASC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({
      events: events.map((e) => ({
        ...e,
        calendar_name: String(e.calendar_name || 'Primary'),
        rsvp_status: String(e.rsvp_status || 'accepted'),
        attendees: JSON.parse(String(e.attendees || '[]')),
        shared_public: Boolean(e.shared_public),
      })),
    });
  });

  router.post('/calendar', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, start_iso, end_iso, color, recurrence, reminder_minutes, timezone, attendees, shared_public, calendar_name, rsvp_status } = req.body || {};
    if (!title || !start_iso || !end_iso) {
      res.status(400).json({ error: 'Title, start time, and end time are required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO calendar_events (id, owner_id, title, description, start_iso, end_iso, color, recurrence, reminder_minutes, timezone, attendees, shared_public, calendar_name, rsvp_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(title).trim(),
      String(description || ''),
      String(start_iso),
      String(end_iso),
      String(color || '#2563eb'),
      String(recurrence || 'none'),
      Number(reminder_minutes ?? 15),
      String(timezone || 'UTC'),
      JSON.stringify(Array.isArray(attendees) ? attendees : []),
      shared_public ? 1 : 0,
      String(calendar_name || 'Primary'),
      String(rsvp_status || 'accepted'),
      new Date().toISOString()
    );
    const created = db.prepare(`SELECT * FROM calendar_events WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ event: { ...created, attendees: JSON.parse(String(created.attendees || '[]')), shared_public: Boolean(created.shared_public) } });
  });

  router.put('/calendar/:id', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, start_iso, end_iso, color, recurrence, reminder_minutes, timezone, attendees, shared_public, calendar_name, rsvp_status } = req.body || {};
    db.prepare(
      `UPDATE calendar_events SET
         title = COALESCE(?, title),
         description = COALESCE(?, description),
         start_iso = COALESCE(?, start_iso),
         end_iso = COALESCE(?, end_iso),
         color = COALESCE(?, color),
         recurrence = COALESCE(?, recurrence),
         reminder_minutes = COALESCE(?, reminder_minutes),
         timezone = COALESCE(?, timezone),
         attendees = COALESCE(?, attendees),
         shared_public = COALESCE(?, shared_public),
         calendar_name = COALESCE(?, calendar_name),
         rsvp_status = COALESCE(?, rsvp_status)
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      description !== undefined ? String(description) : null,
      start_iso !== undefined ? String(start_iso) : null,
      end_iso !== undefined ? String(end_iso) : null,
      color !== undefined ? String(color) : null,
      recurrence !== undefined ? String(recurrence) : null,
      reminder_minutes !== undefined ? Number(reminder_minutes) : null,
      timezone !== undefined ? String(timezone) : null,
      Array.isArray(attendees) ? JSON.stringify(attendees) : null,
      shared_public !== undefined ? (shared_public ? 1 : 0) : null,
      calendar_name !== undefined ? String(calendar_name) : null,
      rsvp_status !== undefined ? String(rsvp_status) : null,
      req.params.id,
      req.user!.id
    );
    const updated = db.prepare(`SELECT * FROM calendar_events WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id) as Record<string, unknown>;
    res.json({ event: { ...updated, attendees: JSON.parse(String(updated.attendees || '[]')), shared_public: Boolean(updated.shared_public) } });
  });

  router.delete('/calendar/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM calendar_events WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 7. SOUL CONNECT (/connect) — with SSE Live Sync, Edit/Delete/Reactions/Pins
  // ========================
  const sseClients = new Map<string, Set<express.Response>>();
  function pushConnectEvent(userId: string, eventName: string, payload: unknown) {
    const clients = sseClients.get(userId);
    if (!clients) return;
    const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const c of clients) {
      try {
        c.write(msg);
      } catch {
        // ignore broken pipe
      }
    }
  }

  function mapConnectMessage(m: Record<string, unknown>) {
    return {
      ...m,
      deleted: Boolean(m.deleted),
      pinned: Boolean(m.pinned),
      reactions: JSON.parse(String(m.reactions_json || '{}')),
    };
  }

  router.get('/connect/stream', requireAuth, (req: AuthedRequest, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const userId = req.user!.id;
    let set = sseClients.get(userId);
    if (!set) {
      set = new Set();
      sseClients.set(userId, set);
    }
    set.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    const keepAlive = setInterval(() => {
      try { res.write(': ping\n\n'); } catch { /* ignore */ }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      set?.delete(res);
    });
  });

  router.get('/connect', requireAuth, (req: AuthedRequest, res) => {
    const channels = db
      .prepare(`SELECT * FROM connect_channels WHERE owner_id = ? ORDER BY created_at ASC`)
      .all(req.user!.id);
    const channelIds = (channels as { id: string }[]).map((c) => c.id);
    let messages: Record<string, unknown>[] = [];
    if (channelIds.length > 0) {
      const placeholders = channelIds.map(() => '?').join(',');
      messages = (db
        .prepare(`SELECT * FROM connect_messages WHERE channel_id IN (${placeholders}) AND deleted = 0 ORDER BY created_at ASC`)
        .all(...channelIds) as Record<string, unknown>[]).map(mapConnectMessage);
    }
    const members = db
      .prepare(`SELECT id, display_name, username, role, avatar_url, presence_status FROM users WHERE privacy_discoverable = 1 AND status = 'active'`)
      .all();
    res.json({ channels, messages, members });
  });

  router.post('/connect/channels', requireAuth, (req: AuthedRequest, res) => {
    const { workspace_name, name, channel_type } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Channel name is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO connect_channels (id, owner_id, workspace_name, name, channel_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(workspace_name || 'SOUL Core'),
      String(name).trim(),
      channel_type === 'dm' ? 'dm' : 'channel',
      new Date().toISOString()
    );
    const channel = db.prepare(`SELECT * FROM connect_channels WHERE id = ?`).get(id);
    pushConnectEvent(req.user!.id, 'refresh', { type: 'channel' });
    res.status(201).json({ channel });
  });

  router.post('/connect/messages', requireAuth, (req: AuthedRequest, res) => {
    const { channel_id, body, attachment_name, reply_to_id, meeting_url } = req.body || {};
    if (!channel_id || !body || !String(body).trim()) {
      res.status(400).json({ error: 'Channel and message body are required.' });
      return;
    }
    const chan = db.prepare(`SELECT id FROM connect_channels WHERE id = ? AND owner_id = ?`).get(channel_id, req.user!.id);
    if (!chan) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO connect_messages (id, channel_id, sender_id, sender_name, body, attachment_name, reply_to_id, meeting_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      channel_id,
      req.user!.id,
      req.user!.display_name,
      String(body).trim(),
      String(attachment_name || ''),
      String(reply_to_id || ''),
      String(meeting_url || ''),
      new Date().toISOString()
    );
    const message = mapConnectMessage(db.prepare(`SELECT * FROM connect_messages WHERE id = ?`).get(id) as Record<string, unknown>);
    pushConnectEvent(req.user!.id, 'message', message);
    res.status(201).json({ message });
  });

  router.patch('/connect/messages/:id', requireAuth, (req: AuthedRequest, res) => {
    const msg = db
      .prepare(`SELECT m.*, c.owner_id FROM connect_messages m JOIN connect_channels c ON c.id = m.channel_id WHERE m.id = ? AND c.owner_id = ?`)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    const { body, pinned, reaction } = req.body || {};
    if (body !== undefined && String(body).trim()) {
      db.prepare(`UPDATE connect_messages SET body = ?, edited_at = ? WHERE id = ?`).run(
        String(body).trim(),
        new Date().toISOString(),
        req.params.id
      );
    }
    if (pinned !== undefined) {
      db.prepare(`UPDATE connect_messages SET pinned = ? WHERE id = ?`).run(pinned ? 1 : 0, req.params.id);
    }
    if (reaction) {
      const reactions = JSON.parse(String(msg.reactions_json || '{}')) as Record<string, number>;
      const key = String(reaction).slice(0, 12);
      reactions[key] = (reactions[key] || 0) + 1;
      db.prepare(`UPDATE connect_messages SET reactions_json = ? WHERE id = ?`).run(JSON.stringify(reactions), req.params.id);
    }
    const updated = mapConnectMessage(db.prepare(`SELECT * FROM connect_messages WHERE id = ?`).get(req.params.id) as Record<string, unknown>);
    pushConnectEvent(req.user!.id, 'refresh', { type: 'message_updated' });
    res.json({ message: updated });
  });

  router.delete('/connect/messages/:id', requireAuth, (req: AuthedRequest, res) => {
    const msg = db
      .prepare(`SELECT m.id FROM connect_messages m JOIN connect_channels c ON c.id = m.channel_id WHERE m.id = ? AND c.owner_id = ?`)
      .get(req.params.id, req.user!.id);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    db.prepare(`UPDATE connect_messages SET deleted = 1 WHERE id = ?`).run(req.params.id);
    pushConnectEvent(req.user!.id, 'refresh', { type: 'message_deleted' });
    res.json({ success: true });
  });

  router.patch('/connect/presence', requireAuth, (req: AuthedRequest, res) => {
    const valid = ['online', 'busy', 'away', 'dnd'];
    const status = String(req.body?.status || 'online');
    if (!valid.includes(status)) {
      res.status(400).json({ error: 'Invalid presence status.' });
      return;
    }
    db.prepare(`UPDATE users SET presence_status = ?, updated_at = ? WHERE id = ?`).run(
      status,
      new Date().toISOString(),
      req.user!.id
    );
    res.json({ presence_status: status });
  });

  // ========================
  // 8. SOUL NOTES (/notes)
  // ========================
  function mapNoteRow(n: Record<string, unknown>) {
    return {
      ...n,
      checklist: JSON.parse(String(n.checklist_json || '[]')),
      tags: JSON.parse(String(n.tags_json || '[]')),
      attachments: JSON.parse(String(n.attachments_json || '[]')),
      parent_id: String(n.parent_id || ''),
      favorite: Boolean(n.favorite),
    };
  }

  router.get('/notes', requireAuth, (req: AuthedRequest, res) => {
    const notes = db
      .prepare(`SELECT * FROM notes_pages WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ notes: notes.map(mapNoteRow) });
  });

  router.post('/notes', requireAuth, (req: AuthedRequest, res) => {
    const { notebook, section, title, content_html, checklist, tags, parent_id, attachments } = req.body || {};
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO notes_pages (id, owner_id, notebook, section, title, content_html, checklist_json, tags_json, parent_id, attachments_json, favorite, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      id,
      req.user!.id,
      String(notebook || 'Personal').trim(),
      String(section || 'General').trim(),
      String(title || 'Untitled Note').trim(),
      String(content_html || ''),
      JSON.stringify(Array.isArray(checklist) ? checklist : []),
      JSON.stringify(Array.isArray(tags) ? tags : []),
      String(parent_id || ''),
      JSON.stringify(Array.isArray(attachments) ? attachments : []),
      now
    );
    const row = db.prepare(`SELECT * FROM notes_pages WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ note: mapNoteRow(row) });
  });

  router.put('/notes/:id', requireAuth, (req: AuthedRequest, res) => {
    const { notebook, section, title, content_html, checklist, favorite, tags, parent_id, attachments } = req.body || {};
    db.prepare(
      `UPDATE notes_pages SET
         notebook = COALESCE(?, notebook),
         section = COALESCE(?, section),
         title = COALESCE(?, title),
         content_html = COALESCE(?, content_html),
         checklist_json = COALESCE(?, checklist_json),
         tags_json = COALESCE(?, tags_json),
         parent_id = COALESCE(?, parent_id),
         attachments_json = COALESCE(?, attachments_json),
         favorite = COALESCE(?, favorite),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      notebook !== undefined ? String(notebook).trim() : null,
      section !== undefined ? String(section).trim() : null,
      title !== undefined ? String(title).trim() : null,
      content_html !== undefined ? String(content_html) : null,
      Array.isArray(checklist) ? JSON.stringify(checklist) : null,
      Array.isArray(tags) ? JSON.stringify(tags) : null,
      parent_id !== undefined ? String(parent_id) : null,
      Array.isArray(attachments) ? JSON.stringify(attachments) : null,
      favorite !== undefined ? (favorite ? 1 : 0) : null,
      new Date().toISOString(),
      req.params.id,
      req.user!.id
    );
    const row = db.prepare(`SELECT * FROM notes_pages WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id) as Record<string, unknown>;
    res.json({ note: mapNoteRow(row) });
  });

  router.delete('/notes/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM notes_pages WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 9. SOUL FORMS (/forms + /public/forms)
  // ========================
  router.get('/forms', requireAuth, (req: AuthedRequest, res) => {
    const forms = db
      .prepare(`SELECT * FROM forms WHERE owner_id = ? ORDER BY created_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    const enriched = forms.map((f) => {
      const responses = db
        .prepare(`SELECT * FROM form_responses WHERE form_id = ? ORDER BY submitted_at DESC`)
        .all(String(f.id)) as Record<string, unknown>[];
      return {
        ...f,
        theme_color: String(f.theme_color || '#03787C'),
        max_responses: Number(f.max_responses || 0),
        questions: JSON.parse(String(f.questions_json || '[]')),
        published: Boolean(f.published),
        responses: responses.map((r) => ({ ...r, answers: JSON.parse(String(r.answers_json || '{}')) })),
      };
    });
    res.json({ forms: enriched });
  });

  router.post('/forms', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, questions, published, theme_color, max_responses } = req.body || {};
    const id = crypto.randomUUID();
    const slug = `${String(title || 'form').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare(
      `INSERT INTO forms (id, owner_id, slug, title, description, questions_json, published, theme_color, max_responses, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      slug,
      String(title || 'Untitled Form').trim(),
      String(description || ''),
      JSON.stringify(Array.isArray(questions) ? questions : []),
      published !== false ? 1 : 0,
      String(theme_color || '#03787C'),
      Math.max(0, Number(max_responses || 0)),
      new Date().toISOString()
    );
    const created = db.prepare(`SELECT * FROM forms WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({
      form: {
        ...created,
        theme_color: String(created.theme_color || '#03787C'),
        max_responses: Number(created.max_responses || 0),
        questions: JSON.parse(String(created.questions_json)),
        published: Boolean(created.published),
        responses: [],
      },
    });
  });

  router.post('/forms/:id/duplicate', requireAuth, (req: AuthedRequest, res) => {
    const orig = db.prepare(`SELECT * FROM forms WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!orig) {
      res.status(404).json({ error: 'Form not found.' });
      return;
    }
    const id = crypto.randomUUID();
    const slug = `${String(orig.title || 'form').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare(
      `INSERT INTO forms (id, owner_id, slug, title, description, questions_json, published, theme_color, max_responses, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      slug,
      `${String(orig.title)} (Copy)`,
      String(orig.description || ''),
      String(orig.questions_json || '[]'),
      String(orig.theme_color || '#03787C'),
      Number(orig.max_responses || 0),
      new Date().toISOString()
    );
    const created = db.prepare(`SELECT * FROM forms WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ form: { ...created, questions: JSON.parse(String(created.questions_json)), published: true, responses: [] } });
  });

  router.put('/forms/:id', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, questions, published, theme_color, max_responses } = req.body || {};
    db.prepare(
      `UPDATE forms SET
         title = COALESCE(?, title),
         description = COALESCE(?, description),
         questions_json = COALESCE(?, questions_json),
         published = COALESCE(?, published),
         theme_color = COALESCE(?, theme_color),
         max_responses = COALESCE(?, max_responses)
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      description !== undefined ? String(description) : null,
      Array.isArray(questions) ? JSON.stringify(questions) : null,
      published !== undefined ? (published ? 1 : 0) : null,
      theme_color !== undefined ? String(theme_color) : null,
      max_responses !== undefined ? Math.max(0, Number(max_responses)) : null,
      req.params.id,
      req.user!.id
    );
    res.json({ success: true });
  });

  router.delete('/forms/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM forms WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  router.get('/public/forms/:slug', (req, res) => {
    const form = db
      .prepare(`SELECT id, slug, title, description, questions_json, published, theme_color, max_responses FROM forms WHERE slug = ? AND published = 1`)
      .get(req.params.slug) as Record<string, unknown> | undefined;
    if (!form) {
      res.status(404).json({ error: 'Form not found or unpublished.' });
      return;
    }
    const countRow = db.prepare(`SELECT COUNT(*) as c FROM form_responses WHERE form_id = ?`).get(String(form.id)) as { c: number };
    res.json({
      form: {
        ...form,
        questions: JSON.parse(String(form.questions_json || '[]')),
        responseCount: countRow.c,
        max_responses: Number(form.max_responses || 0),
        theme_color: String(form.theme_color || '#03787C'),
      },
    });
  });

  router.post('/public/forms/:slug/submit', (req, res) => {
    const form = db
      .prepare(`SELECT id, owner_id, title, questions_json, published, max_responses FROM forms WHERE slug = ? AND published = 1`)
      .get(req.params.slug) as Record<string, unknown> | undefined;
    if (!form) {
      res.status(404).json({ error: 'Form not found or unpublished.' });
      return;
    }
    const maxR = Number(form.max_responses || 0);
    if (maxR > 0) {
      const countRow = db.prepare(`SELECT COUNT(*) as c FROM form_responses WHERE form_id = ?`).get(String(form.id)) as { c: number };
      if (countRow.c >= maxR) {
        res.status(403).json({ error: 'This form has reached its maximum response limit.' });
        return;
      }
    }
    const answers = req.body?.answers || {};
    const questions = JSON.parse(String(form.questions_json || '[]')) as Array<{ id: string; label: string; required?: boolean }>;
    for (const q of questions) {
      if (q.required) {
        const val = answers[q.id];
        if (val === undefined || val === null || String(val).trim() === '' || (Array.isArray(val) && val.length === 0)) {
          res.status(400).json({ error: `Field "${q.label}" is required.` });
          return;
        }
      }
    }
    const id = crypto.randomUUID();
    db.prepare(`INSERT INTO form_responses (id, form_id, answers_json, submitted_at) VALUES (?, ?, ?, ?)`).run(
      id,
      String(form.id),
      JSON.stringify(answers),
      new Date().toISOString()
    );
    createNotification(String(form.owner_id), 'New Form Response', `Received response for "${form.title}"`, 'forms');
    res.status(201).json({ success: true, id });
  });

  // ========================
  // 10. SOUL TASKS (/tasks)
  // ========================
  function mapTaskRow(t: Record<string, unknown>) {
    return {
      ...t,
      category: String(t.category || 'General'),
      recurrence: String(t.recurrence || 'none'),
      reminder_at: String(t.reminder_at || ''),
      assignee: String(t.assignee || ''),
      checklist: JSON.parse(String(t.checklist_json || '[]')),
      attachments: JSON.parse(String(t.attachments_json || '[]')),
    };
  }

  router.get('/tasks', requireAuth, (req: AuthedRequest, res) => {
    const tasks = db
      .prepare(`SELECT * FROM tasks WHERE owner_id = ? ORDER BY created_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ tasks: tasks.map(mapTaskRow) });
  });

  router.post('/tasks', requireAuth, (req: AuthedRequest, res) => {
    const { project, title, description, status, priority, due_date, checklist, category, recurrence, reminder_at, assignee, attachments } = req.body || {};
    if (!title || !String(title).trim()) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO tasks (id, owner_id, project, title, description, status, priority, due_date, checklist_json, category, recurrence, reminder_at, assignee, attachments_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(project || 'General').trim(),
      String(title).trim(),
      String(description || ''),
      String(status || 'todo'),
      String(priority || 'medium'),
      String(due_date || ''),
      JSON.stringify(Array.isArray(checklist) ? checklist : []),
      String(category || 'General'),
      String(recurrence || 'none'),
      String(reminder_at || ''),
      String(assignee || ''),
      JSON.stringify(Array.isArray(attachments) ? attachments : []),
      new Date().toISOString()
    );
    const created = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ task: mapTaskRow(created) });
  });

  router.put('/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
    const prev = db.prepare(`SELECT * FROM tasks WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!prev) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const { project, title, description, status, priority, due_date, checklist, category, recurrence, reminder_at, assignee, attachments } = req.body || {};
    db.prepare(
      `UPDATE tasks SET
         project = COALESCE(?, project),
         title = COALESCE(?, title),
         description = COALESCE(?, description),
         status = COALESCE(?, status),
         priority = COALESCE(?, priority),
         due_date = COALESCE(?, due_date),
         checklist_json = COALESCE(?, checklist_json),
         category = COALESCE(?, category),
         recurrence = COALESCE(?, recurrence),
         reminder_at = COALESCE(?, reminder_at),
         assignee = COALESCE(?, assignee),
         attachments_json = COALESCE(?, attachments_json)
       WHERE id = ? AND owner_id = ?`
    ).run(
      project !== undefined ? String(project).trim() : null,
      title !== undefined ? String(title).trim() : null,
      description !== undefined ? String(description) : null,
      status !== undefined ? String(status) : null,
      priority !== undefined ? String(priority) : null,
      due_date !== undefined ? String(due_date) : null,
      Array.isArray(checklist) ? JSON.stringify(checklist) : null,
      category !== undefined ? String(category) : null,
      recurrence !== undefined ? String(recurrence) : null,
      reminder_at !== undefined ? String(reminder_at) : null,
      assignee !== undefined ? String(assignee) : null,
      Array.isArray(attachments) ? JSON.stringify(attachments) : null,
      req.params.id,
      req.user!.id
    );

    const updated = db.prepare(`SELECT * FROM tasks WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id) as Record<string, unknown>;
    // Auto-spawn next occurrence when a recurring task transitions to done
    let nextTask: Record<string, unknown> | undefined;
    if (status === 'done' && String(prev.status) !== 'done' && String(updated.recurrence || 'none') !== 'none') {
      const baseDate = updated.due_date ? new Date(`${String(updated.due_date)}T00:00:00Z`) : new Date();
      if (updated.recurrence === 'daily') baseDate.setUTCDate(baseDate.getUTCDate() + 1);
      else if (updated.recurrence === 'weekly') baseDate.setUTCDate(baseDate.getUTCDate() + 7);
      else if (updated.recurrence === 'monthly') baseDate.setUTCMonth(baseDate.getUTCMonth() + 1);
      const nextDue = baseDate.toISOString().slice(0, 10);
      const newId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO tasks (id, owner_id, project, title, description, status, priority, due_date, checklist_json, category, recurrence, assignee, created_at)
         VALUES (?, ?, ?, ?, ?, 'todo', ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId,
        req.user!.id,
        String(updated.project),
        String(updated.title),
        String(updated.description || ''),
        String(updated.priority),
        nextDue,
        String(updated.checklist_json || '[]'),
        String(updated.category || 'General'),
        String(updated.recurrence),
        String(updated.assignee || ''),
        new Date().toISOString()
      );
      nextTask = mapTaskRow(db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(newId) as Record<string, unknown>);
    }

    res.json({ task: mapTaskRow(updated), nextTask });
  });

  router.delete('/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM tasks WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 11. SOUL CONTACTS (/contacts)
  // ========================
  function mapContactRow(c: Record<string, unknown>) {
    return { ...c, favorite: Boolean(c.favorite) };
  }

  router.get('/contacts', requireAuth, (req: AuthedRequest, res) => {
    const contacts = db
      .prepare(`SELECT * FROM contacts WHERE owner_id = ? ORDER BY favorite DESC, full_name ASC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ contacts: contacts.map(mapContactRow) });
  });

  router.post('/contacts', requireAuth, (req: AuthedRequest, res) => {
    const { full_name, email, phone, company, role_title, group_name, notes, avatar_url, secondary_email, secondary_phone, address, favorite } = req.body || {};
    if (!full_name || !String(full_name).trim()) {
      res.status(400).json({ error: 'Contact name is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO contacts (id, owner_id, full_name, email, phone, company, role_title, group_name, notes, avatar_url, secondary_email, secondary_phone, address, favorite, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(full_name).trim(),
      String(email || '').trim(),
      String(phone || '').trim(),
      String(company || '').trim(),
      String(role_title || '').trim(),
      String(group_name || 'General').trim(),
      String(notes || ''),
      String(avatar_url || ''),
      String(secondary_email || '').trim(),
      String(secondary_phone || '').trim(),
      String(address || '').trim(),
      favorite ? 1 : 0,
      new Date().toISOString()
    );
    const contact = db.prepare(`SELECT * FROM contacts WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ contact: mapContactRow(contact) });
  });

  router.put('/contacts/:id', requireAuth, (req: AuthedRequest, res) => {
    const { full_name, email, phone, company, role_title, group_name, notes, avatar_url, secondary_email, secondary_phone, address, favorite } = req.body || {};
    db.prepare(
      `UPDATE contacts SET
         full_name = COALESCE(?, full_name),
         email = COALESCE(?, email),
         phone = COALESCE(?, phone),
         company = COALESCE(?, company),
         role_title = COALESCE(?, role_title),
         group_name = COALESCE(?, group_name),
         notes = COALESCE(?, notes),
         avatar_url = COALESCE(?, avatar_url),
         secondary_email = COALESCE(?, secondary_email),
         secondary_phone = COALESCE(?, secondary_phone),
         address = COALESCE(?, address),
         favorite = COALESCE(?, favorite)
       WHERE id = ? AND owner_id = ?`
    ).run(
      full_name !== undefined ? String(full_name).trim() : null,
      email !== undefined ? String(email).trim() : null,
      phone !== undefined ? String(phone).trim() : null,
      company !== undefined ? String(company).trim() : null,
      role_title !== undefined ? String(role_title).trim() : null,
      group_name !== undefined ? String(group_name).trim() : null,
      notes !== undefined ? String(notes) : null,
      avatar_url !== undefined ? String(avatar_url) : null,
      secondary_email !== undefined ? String(secondary_email).trim() : null,
      secondary_phone !== undefined ? String(secondary_phone).trim() : null,
      address !== undefined ? String(address).trim() : null,
      favorite !== undefined ? (favorite ? 1 : 0) : null,
      req.params.id,
      req.user!.id
    );
    const contact = db.prepare(`SELECT * FROM contacts WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id) as Record<string, unknown>;
    res.json({ contact: mapContactRow(contact) });
  });

  router.post('/contacts/merge', requireAuth, (req: AuthedRequest, res) => {
    const { keepId, mergeIds } = req.body || {};
    if (!keepId || !Array.isArray(mergeIds) || mergeIds.length === 0) {
      res.status(400).json({ error: 'keepId and mergeIds required.' });
      return;
    }
    const primary = db.prepare(`SELECT * FROM contacts WHERE id = ? AND owner_id = ?`).get(String(keepId), req.user!.id) as Record<string, unknown> | undefined;
    if (!primary) {
      res.status(404).json({ error: 'Primary contact not found.' });
      return;
    }
    let email = String(primary.email || '');
    let secEmail = String(primary.secondary_email || '');
    let phone = String(primary.phone || '');
    let secPhone = String(primary.secondary_phone || '');
    let notes = String(primary.notes || '');
    let address = String(primary.address || '');
    for (const mid of mergeIds) {
      if (String(mid) === String(keepId)) continue;
      const dup = db.prepare(`SELECT * FROM contacts WHERE id = ? AND owner_id = ?`).get(String(mid), req.user!.id) as Record<string, unknown> | undefined;
      if (!dup) continue;
      if (!email && dup.email) email = String(dup.email);
      else if (dup.email && String(dup.email) !== email && !secEmail) secEmail = String(dup.email);
      if (!phone && dup.phone) phone = String(dup.phone);
      else if (dup.phone && String(dup.phone) !== phone && !secPhone) secPhone = String(dup.phone);
      if (!address && dup.address) address = String(dup.address);
      if (dup.notes) notes = notes ? `${notes}\n${String(dup.notes)}` : String(dup.notes);
      db.prepare(`DELETE FROM contacts WHERE id = ? AND owner_id = ?`).run(String(mid), req.user!.id);
    }
    db.prepare(`UPDATE contacts SET email = ?, secondary_email = ?, phone = ?, secondary_phone = ?, address = ?, notes = ? WHERE id = ? AND owner_id = ?`)
      .run(email, secEmail, phone, secPhone, address, notes, String(keepId), req.user!.id);
    const updated = db.prepare(`SELECT * FROM contacts WHERE id = ?`).get(String(keepId)) as Record<string, unknown>;
    res.json({ contact: mapContactRow(updated) });
  });

  router.delete('/contacts/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM contacts WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 12. SOUL WHITEBOARD (/whiteboards)
  // ========================
  router.get('/whiteboards', requireAuth, (req: AuthedRequest, res) => {
    const boards = db
      .prepare(`SELECT * FROM whiteboards WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ whiteboards: boards.map((b) => ({ ...b, elements: JSON.parse(String(b.elements_json || '[]')) })) });
  });

  router.post('/whiteboards', requireAuth, (req: AuthedRequest, res) => {
    const { title, elements } = req.body || {};
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO whiteboards (id, owner_id, title, elements_json, updated_at) VALUES (?, ?, ?, ?, ?)`
    ).run(id, req.user!.id, String(title || 'Untitled Whiteboard').trim(), JSON.stringify(Array.isArray(elements) ? elements : []), now);
    const row = db.prepare(`SELECT * FROM whiteboards WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ whiteboard: { ...row, elements: JSON.parse(String(row.elements_json || '[]')) } });
  });

  router.put('/whiteboards/:id', requireAuth, (req: AuthedRequest, res) => {
    const { title, elements } = req.body || {};
    db.prepare(
      `UPDATE whiteboards SET title = COALESCE(?, title), elements_json = COALESCE(?, elements_json), updated_at = ? WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      Array.isArray(elements) ? JSON.stringify(elements) : null,
      new Date().toISOString(),
      req.params.id,
      req.user!.id
    );
    res.json({ success: true });
  });

  router.delete('/whiteboards/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM whiteboards WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 13. SOUL DATABASE (/databases)
  // ========================
  function getPhysicalTableName(userId: string, dbId: string, logicalName: string): string {
    const uShort = userId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
    const dShort = dbId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
    return `udb_${uShort}_${dShort}_${sanitizeIdentifier(logicalName)}`;
  }

  function mapDatabaseRow(r: Record<string, unknown>) {
    return {
      ...r,
      tables: JSON.parse(String(r.tables_json || '[]')),
      savedQueries: JSON.parse(String(r.saved_queries_json || '[]')),
      relationships: JSON.parse(String(r.relationships_json || '[]')),
    };
  }

  router.get('/databases', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM user_databases WHERE owner_id = ? ORDER BY created_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ databases: rows.map(mapDatabaseRow) });
  });

  router.post('/databases', requireAuth, (req: AuthedRequest, res) => {
    const { name, description } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Database name is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO user_databases (id, owner_id, name, description, tables_json, saved_queries_json, relationships_json, created_at) VALUES (?, ?, ?, ?, '[]', '[]', '[]', ?)`
    ).run(id, req.user!.id, String(name).trim(), String(description || ''), new Date().toISOString());
    const created = db.prepare(`SELECT * FROM user_databases WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ database: mapDatabaseRow(created) });
  });

  router.patch('/databases/:dbId/meta', requireAuth, (req: AuthedRequest, res) => {
    const { savedQueries, relationships } = req.body || {};
    db.prepare(
      `UPDATE user_databases SET saved_queries_json = COALESCE(?, saved_queries_json), relationships_json = COALESCE(?, relationships_json) WHERE id = ? AND owner_id = ?`
    ).run(
      Array.isArray(savedQueries) ? JSON.stringify(savedQueries) : null,
      Array.isArray(relationships) ? JSON.stringify(relationships) : null,
      req.params.dbId,
      req.user!.id
    );
    const updated = db.prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`).get(req.params.dbId, req.user!.id) as Record<string, unknown>;
    res.json({ database: mapDatabaseRow(updated) });
  });

  router.post('/databases/:dbId/tables', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const { tableName, columns } = req.body || {};
    if (!tableName || !Array.isArray(columns) || columns.length === 0) {
      res.status(400).json({ error: 'Table name and at least one column are required.' });
      return;
    }
    try {
      const logicalName = sanitizeIdentifier(String(tableName));
      const physicalName = getPhysicalTableName(req.user!.id, String(req.params.dbId), logicalName);
      const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{
        name: string;
        physicalName: string;
        columns: Array<{ name: string; type: string; primaryKey?: boolean; notNull?: boolean; unique?: boolean; foreignKey?: string }>;
      }>;
      if (tables.some((t) => t.name === logicalName)) {
        res.status(409).json({ error: `Table "${logicalName}" already exists.` });
        return;
      }

      const validTypes: Record<string, string> = {
        INTEGER: 'INTEGER',
        TEXT: 'TEXT',
        REAL: 'REAL',
        BOOLEAN: 'INTEGER',
        DATE: 'TEXT',
      };
      const cleanCols = columns.map((c: { name: string; type: string; primaryKey?: boolean; notNull?: boolean; unique?: boolean; foreignKey?: string }) => {
        const colName = sanitizeIdentifier(c.name);
        const colType = validTypes[String(c.type || 'TEXT').toUpperCase()] || 'TEXT';
        return {
          name: colName,
          type: String(c.type || 'TEXT').toUpperCase(),
          sqlType: colType,
          primaryKey: Boolean(c.primaryKey),
          notNull: Boolean(c.notNull),
          unique: Boolean(c.unique),
          foreignKey: c.foreignKey ? String(c.foreignKey) : '',
        };
      });

      const colDefs = cleanCols.map(
        (c) => `"${c.name}" ${c.sqlType}${c.primaryKey ? ' PRIMARY KEY' : ''}${c.notNull && !c.primaryKey ? ' NOT NULL' : ''}${c.unique && !c.primaryKey ? ' UNIQUE' : ''}`
      );
      db.exec(`CREATE TABLE IF NOT EXISTS "${physicalName}" (${colDefs.join(', ')});`);

      tables.push({
        name: logicalName,
        physicalName,
        columns: cleanCols.map(({ name, type, primaryKey, notNull, unique, foreignKey }) => ({ name, type, primaryKey, notNull, unique, foreignKey })),
      });
      db.prepare(`UPDATE user_databases SET tables_json = ? WHERE id = ?`).run(JSON.stringify(tables), req.params.dbId);
      res.status(201).json({ tables });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create table.' });
    }
  });

  router.post('/databases/:dbId/tables/:tableName/columns', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{
      name: string;
      physicalName: string;
      columns: Array<{ name: string; type: string; primaryKey?: boolean; notNull?: boolean; unique?: boolean; foreignKey?: string }>;
    }>;
    const target = tables.find((t) => t.name === String(req.params.tableName).toLowerCase());
    if (!target) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    try {
      const colName = sanitizeIdentifier(String(req.body?.name || ''));
      const rawType = String(req.body?.type || 'TEXT').toUpperCase();
      const validTypes: Record<string, string> = { INTEGER: 'INTEGER', TEXT: 'TEXT', REAL: 'REAL', BOOLEAN: 'INTEGER', DATE: 'TEXT' };
      const sqlType = validTypes[rawType] || 'TEXT';
      db.exec(`ALTER TABLE "${target.physicalName}" ADD COLUMN "${colName}" ${sqlType};`);
      target.columns.push({ name: colName, type: rawType, foreignKey: String(req.body?.foreignKey || '') });
      db.prepare(`UPDATE user_databases SET tables_json = ? WHERE id = ?`).run(JSON.stringify(tables), req.params.dbId);
      res.json({ tables });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to add column.' });
    }
  });

  router.delete('/databases/:dbId/tables/:tableName', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{ name: string; physicalName: string }>;
    const target = tables.find((t) => t.name === String(req.params.tableName).toLowerCase());
    if (!target) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    db.exec(`DROP TABLE IF EXISTS "${target.physicalName}";`);
    const nextTables = tables.filter((t) => t.name !== target.name);
    db.prepare(`UPDATE user_databases SET tables_json = ? WHERE id = ?`).run(JSON.stringify(nextTables), req.params.dbId);
    res.json({ tables: nextTables });
  });

  router.get('/databases/:dbId/tables/:tableName/rows', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{ name: string; physicalName: string }>;
    const target = tables.find((t) => t.name === String(req.params.tableName).toLowerCase());
    if (!target) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    const rows = db.prepare(`SELECT rowid as _rowid, * FROM "${target.physicalName}" LIMIT 500`).all();
    res.json({ rows });
  });

  router.post('/databases/:dbId/tables/:tableName/rows', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{
      name: string;
      physicalName: string;
      columns: Array<{ name: string; foreignKey?: string }>;
    }>;
    const target = tables.find((t) => t.name === String(req.params.tableName).toLowerCase());
    if (!target) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    const record = req.body?.record || {};
    // Validate foreign key references if declared
    for (const col of target.columns) {
      if (col.foreignKey && record[col.name] !== undefined && record[col.name] !== '') {
        const [refTable, refCol] = col.foreignKey.split('.');
        const refMeta = tables.find((t) => t.name === refTable?.trim().toLowerCase());
        if (refMeta && refCol) {
          const safeRefCol = sanitizeIdentifier(refCol.trim());
          const found = db.prepare(`SELECT 1 FROM "${refMeta.physicalName}" WHERE "${safeRefCol}" = ? LIMIT 1`).get(record[col.name]);
          if (!found) {
            res.status(400).json({ error: `Foreign key constraint failed: ${col.name} -> ${col.foreignKey} not found.` });
            return;
          }
        }
      }
    }
    const cols = target.columns.map((c) => c.name).filter((col) => record[col] !== undefined && record[col] !== '');
    if (cols.length === 0) {
      res.status(400).json({ error: 'No matching column values provided.' });
      return;
    }
    try {
      const colList = cols.map((c) => `"${c}"`).join(', ');
      const placeholders = cols.map(() => '?').join(', ');
      const vals = cols.map((c) => record[c]);
      db.prepare(`INSERT INTO "${target.physicalName}" (${colList}) VALUES (${placeholders})`).run(...vals);
      res.status(201).json({ success: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Insert failed.' });
    }
  });

  router.post('/databases/:dbId/tables/:tableName/import', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{
      name: string;
      physicalName: string;
      columns: Array<{ name: string }>;
    }>;
    const target = tables.find((t) => t.name === String(req.params.tableName).toLowerCase());
    if (!target) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    let inserted = 0;
    for (const record of rows.slice(0, 500)) {
      const cols = target.columns.map((c) => c.name).filter((col) => record[col] !== undefined && record[col] !== '');
      if (cols.length === 0) continue;
      const colList = cols.map((c) => `"${c}"`).join(', ');
      const placeholders = cols.map(() => '?').join(', ');
      try {
        db.prepare(`INSERT INTO "${target.physicalName}" (${colList}) VALUES (${placeholders})`).run(...cols.map((c) => record[c]));
        inserted++;
      } catch {
        // skip conflicting row
      }
    }
    res.json({ imported: inserted });
  });

  router.delete('/databases/:dbId/tables/:tableName/rows/:rowid', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{ name: string; physicalName: string }>;
    const target = tables.find((t) => t.name === String(req.params.tableName).toLowerCase());
    if (!target) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    db.prepare(`DELETE FROM "${target.physicalName}" WHERE rowid = ?`).run(Number(req.params.rowid));
    res.json({ success: true });
  });

  router.put('/databases/:dbId/tables/:tableName/rows/:rowid', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{
      name: string;
      physicalName: string;
      columns: Array<{ name: string }>;
    }>;
    const target = tables.find((t) => t.name === String(req.params.tableName).toLowerCase());
    if (!target) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    const record = req.body?.record || {};
    const cols = target.columns.map((c) => c.name).filter((col) => record[col] !== undefined);
    if (cols.length === 0) {
      res.status(400).json({ error: 'No column values provided.' });
      return;
    }
    const setClause = cols.map((c) => `"${c}" = ?`).join(', ');
    const vals = [...cols.map((c) => record[c]), Number(req.params.rowid)];
    db.prepare(`UPDATE "${target.physicalName}" SET ${setClause} WHERE rowid = ?`).run(...vals);
    res.json({ success: true });
  });

  router.get('/databases/:dbId/export', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{ name: string; physicalName: string; columns: Array<{ name: string; type: string; primaryKey?: boolean }> }>;
    const dump: Record<string, unknown[]> = {};
    for (const t of tables) {
      try {
        dump[t.name] = db.prepare(`SELECT * FROM "${t.physicalName}" LIMIT 1000`).all();
      } catch {
        dump[t.name] = [];
      }
    }
    res.json({
      backup: {
        name: userDb.name,
        description: userDb.description,
        tables: tables.map((t) => ({ name: t.name, columns: t.columns })),
        data: dump,
        exportedAt: new Date().toISOString(),
      },
    });
  });

  router.post('/databases/restore', requireAuth, (req: AuthedRequest, res) => {
    const backup = req.body?.backup;
    if (!backup || !backup.name || !Array.isArray(backup.tables)) {
      res.status(400).json({ error: 'Invalid database backup file.' });
      return;
    }
    const dbId = crypto.randomUUID();
    const now = new Date().toISOString();
    const restoredTables: Array<{ name: string; physicalName: string; columns: Array<{ name: string; type: string; primaryKey?: boolean }> }> = [];
    for (const t of backup.tables) {
      const logicalName = sanitizeIdentifier(String(t.name));
      const physicalName = getPhysicalTableName(req.user!.id, dbId, logicalName);
      const cols = Array.isArray(t.columns) ? t.columns : [];
      if (cols.length === 0) continue;
      const colDefs = cols.map((c: { name: string; type: string; primaryKey?: boolean }) => {
        const cn = sanitizeIdentifier(c.name);
        return `"${cn}" ${c.type === 'INTEGER' || c.type === 'BOOLEAN' ? 'INTEGER' : c.type === 'REAL' ? 'REAL' : 'TEXT'}${c.primaryKey ? ' PRIMARY KEY' : ''}`;
      });
      db.exec(`CREATE TABLE IF NOT EXISTS "${physicalName}" (${colDefs.join(', ')});`);
      const rows = Array.isArray(backup.data?.[t.name]) ? backup.data[t.name] : [];
      for (const r of rows.slice(0, 500)) {
        const keys = cols.map((c: { name: string }) => sanitizeIdentifier(c.name)).filter((k: string) => r[k] !== undefined);
        if (keys.length === 0) continue;
        try {
          db.prepare(`INSERT INTO "${physicalName}" (${keys.map((k: string) => `"${k}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k: string) => r[k]));
        } catch {
          // ignore
        }
      }
      restoredTables.push({ name: logicalName, physicalName, columns: cols });
    }
    db.prepare(`INSERT INTO user_databases (id, owner_id, name, description, tables_json, saved_queries_json, relationships_json, created_at) VALUES (?, ?, ?, ?, ?, '[]', '[]', ?)`)
      .run(dbId, req.user!.id, `${String(backup.name)} (Restored)`, String(backup.description || ''), JSON.stringify(restoredTables), now);
    const created = db.prepare(`SELECT * FROM user_databases WHERE id = ?`).get(dbId) as Record<string, unknown>;
    res.status(201).json({ database: mapDatabaseRow(created) });
  });

  router.post('/databases/:dbId/query', requireAuth, (req: AuthedRequest, res) => {
    const userDb = db
      .prepare(`SELECT * FROM user_databases WHERE id = ? AND owner_id = ?`)
      .get(req.params.dbId, req.user!.id) as Record<string, unknown> | undefined;
    if (!userDb) {
      res.status(404).json({ error: 'Database not found.' });
      return;
    }
    const tables = JSON.parse(String(userDb.tables_json || '[]')) as Array<{ name: string; physicalName: string }>;
    const tableMap: Record<string, string> = {};
    for (const t of tables) {
      tableMap[t.name.toLowerCase()] = t.physicalName;
    }
    const sql = String(req.body?.sql || '');
    const check = validateAndRewriteUserSql(sql, tableMap);
    if (!check.valid || !check.rewrittenSql) {
      res.status(400).json({ error: check.error || 'Unsafe SQL query rejected.' });
      return;
    }
    try {
      if (check.operation === 'SELECT') {
        const rows = db.prepare(check.rewrittenSql).all();
        res.json({ rows, rowCount: rows.length });
      } else {
        const info = db.prepare(check.rewrittenSql).run();
        res.json({ rows: [], changes: info.changes });
      }
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'SQL execution failed.' });
    }
  });

  // ========================
  // 14. SOUL AI (/ai/assist & /ai/image — Pollinations Zero-Key Engine)
  // ========================
  router.post('/ai/assist', requireAuth, async (req: AuthedRequest, res) => {
    const { mode, prompt, context, customInstructions, model, history } = req.body || {};
    if (!prompt || !String(prompt).trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    try {
      const result = await generatePollinationsText({
        mode: String(mode || 'chat'),
        prompt: String(prompt),
        context: context ? String(context) : '',
        customInstructions: customInstructions ? String(customInstructions) : '',
        model: model ? String(model) : 'openai',
        history: Array.isArray(history) ? history : [],
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'SOUL AI request failed.',
      });
    }
  });

  router.post('/ai/image', requireAuth, async (req: AuthedRequest, res) => {
    const { prompt, width, height, model } = req.body || {};
    if (!prompt || !String(prompt).trim()) {
      res.status(400).json({ error: 'Image prompt is required.' });
      return;
    }
    try {
      const result = await generatePollinationsImage({
        prompt: String(prompt),
        width: width ? Number(width) : 1024,
        height: height ? Number(height) : 768,
        model: model ? String(model) : 'flux',
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Pollinations image generation failed.',
      });
    }
  });

  // ========================
  // 15. SOUL ADMIN (/admin/*)
  // ========================
  router.get(
    '/admin/overview',
    requireAuth,
    requireRole(['Super Administrator', 'Workspace Administrator']),
    (_req: AuthedRequest, res) => {
      const users = db
        .prepare(`SELECT id, email, username, display_name, role, status, email_verified, storage_quota_bytes, created_at FROM users ORDER BY created_at DESC`)
        .all() as Record<string, unknown>[];

      const usersWithStorage = users.map((u) => ({
        ...u,
        email_verified: Boolean(u.email_verified),
        storage: calculateUserStorageBytes(String(u.id)),
      }));

      const totalDocs = (db.prepare(`SELECT COUNT(*) as c FROM documents`).get() as { c: number }).c;
      const totalSheets = (db.prepare(`SELECT COUNT(*) as c FROM spreadsheets`).get() as { c: number }).c;
      const totalSlides = (db.prepare(`SELECT COUNT(*) as c FROM presentations`).get() as { c: number }).c;
      const totalFiles = (db.prepare(`SELECT COUNT(*) as c FROM drive_items WHERE item_type = 'file'`).get() as { c: number }).c;
      const totalBytes = (db.prepare(`SELECT COALESCE(SUM(size_bytes), 0) as s FROM drive_items`).get() as { s: number }).s;

      const auditLogs = db
        .prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100`)
        .all();

      const disabledRow = db
        .prepare(`SELECT value FROM system_settings WHERE key = 'disabled_apps'`)
        .get() as { value: string } | undefined;
      const workspaceRow = db
        .prepare(`SELECT value FROM system_settings WHERE key = 'workspace_name'`)
        .get() as { value: string } | undefined;

      res.json({
        users: usersWithStorage,
        stats: {
          userCount: users.length,
          totalDocs,
          totalSheets,
          totalSlides,
          totalFiles,
          totalDriveBytes: totalBytes,
        },
        auditLogs,
        systemConfig: {
          workspaceName: workspaceRow?.value || 'Soumadip Orbit Universal Labs',
          disabledApps: disabledRow ? JSON.parse(disabledRow.value) : [],
        },
      });
    }
  );

  router.patch(
    '/admin/users/:id',
    requireAuth,
    requireRole(['Super Administrator', 'Workspace Administrator']),
    (req: AuthedRequest, res) => {
      const { role, status, storage_quota_bytes } = req.body || {};
      const target = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (role === 'Super Administrator' && req.user!.role !== 'Super Administrator') {
        res.status(403).json({ error: 'Only Super Administrators can assign Super Administrator role.' });
        return;
      }
      if (req.params.id === req.user!.id && status === 'suspended') {
        res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
        return;
      }
      const validRoles = ['Super Administrator', 'Workspace Administrator', 'Member', 'Guest'];
      if (role && !validRoles.includes(role)) {
        res.status(400).json({ error: 'Invalid role.' });
        return;
      }
      db.prepare(
        `UPDATE users SET
           role = COALESCE(?, role),
           status = COALESCE(?, status),
           storage_quota_bytes = COALESCE(?, storage_quota_bytes),
           updated_at = ?
         WHERE id = ?`
      ).run(
        role || null,
        status === 'active' || status === 'suspended' ? status : null,
        storage_quota_bytes ? Number(storage_quota_bytes) : null,
        new Date().toISOString(),
        req.params.id
      );
      logAudit(req.user!.id, req.user!.email, 'ADMIN_USER_UPDATED', 'user', String(req.params.id), { role, status });
      res.json({ success: true });
    }
  );

  router.put(
    '/admin/config',
    requireAuth,
    requireRole(['Super Administrator']),
    (req: AuthedRequest, res) => {
      const { workspaceName, disabledApps } = req.body || {};
      const now = new Date().toISOString();
      if (workspaceName !== undefined) {
        db.prepare(`INSERT INTO system_settings (key, value, updated_at) VALUES ('workspace_name', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(
          String(workspaceName).trim(),
          now
        );
      }
      if (Array.isArray(disabledApps)) {
        db.prepare(`INSERT INTO system_settings (key, value, updated_at) VALUES ('disabled_apps', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(
          JSON.stringify(disabledApps),
          now
        );
      }
      logAudit(req.user!.id, req.user!.email, 'ADMIN_SYSTEM_CONFIG_UPDATED', 'system', 'settings', { workspaceName, disabledApps });
      res.json({ success: true });
    }
  );

  router.get(
    '/admin/backup',
    requireAuth,
    requireRole(['Super Administrator']),
    (_req: AuthedRequest, res) => {
      const summary = {
        exportedAt: new Date().toISOString(),
        users: db.prepare(`SELECT id, email, username, display_name, role, status, email_verified, created_at FROM users`).all(),
        system_settings: db.prepare(`SELECT * FROM system_settings`).all(),
        documentsCount: (db.prepare(`SELECT COUNT(*) as c FROM documents`).get() as { c: number }).c,
        spreadsheetsCount: (db.prepare(`SELECT COUNT(*) as c FROM spreadsheets`).get() as { c: number }).c,
        presentationsCount: (db.prepare(`SELECT COUNT(*) as c FROM presentations`).get() as { c: number }).c,
        driveItemsCount: (db.prepare(`SELECT COUNT(*) as c FROM drive_items`).get() as { c: number }).c,
        auditLogs: db.prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 250`).all(),
      };
      logAudit(_req.user!.id, _req.user!.email, 'ADMIN_BACKUP_EXPORTED', 'system', 'backup', {});
      res.json({ backup: summary });
    }
  );

  return router;
}
