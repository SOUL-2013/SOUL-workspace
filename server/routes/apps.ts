import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import nodemailer from 'nodemailer';
import { GoogleGenAI } from '@google/genai';
import {
  db,
  getUploadsDir,
  calculateUserStorageBytes,
  logAudit,
  createNotification,
} from '../db.ts';
import { requireAuth, requireRole, type AuthedRequest } from '../auth.ts';
import { sanitizeIdentifier, validateAndRewriteUserSql } from '../../src/utils/sqlGuard.ts';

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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function createAppsRouter() {
  const router = express.Router();

  // ========================
  // 1. SOUL WRITER (/docs)
  // ========================
  router.get('/docs', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM documents WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id);
    res.json({ documents: rows });
  });

  router.post('/docs', requireAuth, (req: AuthedRequest, res) => {
    const { title, content_html, header_text, footer_text, page_size } = req.body || {};
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const cleanHtml = String(content_html || '<p></p>');
    const plain = cleanHtml.replace(/<[^>]+>/g, ' ').trim();
    const wc = plain ? plain.split(/\s+/).length : 0;

    db.prepare(
      `INSERT INTO documents (id, owner_id, title, content_html, header_text, footer_text, page_size, word_count, starred, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      id,
      req.user!.id,
      String(title || 'Untitled Document').trim(),
      cleanHtml,
      String(header_text || ''),
      String(footer_text || ''),
      String(page_size || 'letter'),
      wc,
      now,
      now
    );

    const created = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(id);
    res.status(201).json({ document: created });
  });

  router.put('/docs/:id', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT id FROM documents WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const { title, content_html, header_text, footer_text, page_size, starred } = req.body || {};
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
         word_count = COALESCE(?, word_count),
         starred = COALESCE(?, starred),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      cleanHtml !== undefined ? cleanHtml : null,
      header_text !== undefined ? String(header_text) : null,
      footer_text !== undefined ? String(footer_text) : null,
      page_size !== undefined ? String(page_size) : null,
      wc !== undefined ? wc : null,
      starred !== undefined ? (starred ? 1 : 0) : null,
      now,
      req.params.id,
      req.user!.id
    );

    const updated = db.prepare(`SELECT * FROM documents WHERE id = ?`).get(req.params.id);
    res.json({ document: updated });
  });

  router.delete('/docs/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM documents WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 2. SOUL SHEETS (/sheets)
  // ========================
  router.get('/sheets', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM spreadsheets WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({
      spreadsheets: rows.map((r) => ({ ...r, sheets: JSON.parse(String(r.sheets_json || '[]')) })),
    });
  });

  router.post('/sheets', requireAuth, (req: AuthedRequest, res) => {
    const { title, sheets } = req.body || {};
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const initialSheets = Array.isArray(sheets) && sheets.length > 0
      ? sheets
      : [{ id: 'sheet-1', name: 'Sheet1', cells: {}, frozenRows: 0, frozenCols: 0 }];

    db.prepare(
      `INSERT INTO spreadsheets (id, owner_id, title, sheets_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, req.user!.id, String(title || 'Untitled Workbook').trim(), JSON.stringify(initialSheets), now, now);

    const row = db.prepare(`SELECT * FROM spreadsheets WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ spreadsheet: { ...row, sheets: JSON.parse(String(row.sheets_json)) } });
  });

  router.put('/sheets/:id', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT id FROM spreadsheets WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'Spreadsheet not found.' });
      return;
    }

    const { title, sheets } = req.body || {};
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE spreadsheets SET
         title = COALESCE(?, title),
         sheets_json = COALESCE(?, sheets_json),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      Array.isArray(sheets) ? JSON.stringify(sheets) : null,
      now,
      req.params.id,
      req.user!.id
    );

    const row = db.prepare(`SELECT * FROM spreadsheets WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ spreadsheet: { ...row, sheets: JSON.parse(String(row.sheets_json)) } });
  });

  router.delete('/sheets/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM spreadsheets WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 3. SOUL SLIDES (/slides)
  // ========================
  router.get('/slides', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM presentations WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({
      presentations: rows.map((r) => ({ ...r, slides: JSON.parse(String(r.slides_json || '[]')) })),
    });
  });

  router.post('/slides', requireAuth, (req: AuthedRequest, res) => {
    const { title, theme, slides } = req.body || {};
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
      `INSERT INTO presentations (id, owner_id, title, theme, slides_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.user!.id, String(title || 'Untitled Presentation').trim(), String(theme || 'cobalt'), JSON.stringify(initialSlides), now, now);

    const row = db.prepare(`SELECT * FROM presentations WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ presentation: { ...row, slides: JSON.parse(String(row.slides_json)) } });
  });

  router.put('/slides/:id', requireAuth, (req: AuthedRequest, res) => {
    const existing = db
      .prepare(`SELECT id FROM presentations WHERE id = ? AND owner_id = ?`)
      .get(req.params.id, req.user!.id);
    if (!existing) {
      res.status(404).json({ error: 'Presentation not found.' });
      return;
    }

    const { title, theme, slides } = req.body || {};
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE presentations SET
         title = COALESCE(?, title),
         theme = COALESCE(?, theme),
         slides_json = COALESCE(?, slides_json),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      theme !== undefined ? String(theme) : null,
      Array.isArray(slides) ? JSON.stringify(slides) : null,
      now,
      req.params.id,
      req.user!.id
    );

    const row = db.prepare(`SELECT * FROM presentations WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ presentation: { ...row, slides: JSON.parse(String(row.slides_json)) } });
  });

  router.delete('/slides/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM presentations WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 4. SOUL DRIVE (/drive)
  // ========================
  router.get('/drive', requireAuth, (req: AuthedRequest, res) => {
    const items = db
      .prepare(`SELECT * FROM drive_items WHERE owner_id = ? ORDER BY item_type DESC, name ASC`)
      .all(req.user!.id);
    const storage = calculateUserStorageBytes(req.user!.id);
    res.json({ items, storage });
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

    const item = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(id);
    res.status(201).json({ item });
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

    const item = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(id);
    const updatedStorage = calculateUserStorageBytes(req.user!.id);
    logAudit(req.user!.id, req.user!.email, 'DRIVE_FILE_UPLOADED', 'drive_item', id, { name: file.originalname, bytes: file.size });
    res.status(201).json({ item, storage: updatedStorage });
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
      .prepare(`SELECT * FROM drive_items WHERE share_token = ? AND share_permission = 'view' AND trashed = 0`)
      .get(req.params.token) as Record<string, unknown> | undefined;
    if (!item || item.item_type !== 'file' || !item.storage_path) {
      res.status(404).json({ error: 'Shared file not found or link revoked.' });
      return;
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

    const { name, parent_id, starred, trashed, share_permission } = req.body || {};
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
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      name !== undefined ? String(name).trim() : null,
      parent_id !== undefined ? (parent_id || null) : existing.parent_id,
      starred !== undefined ? (starred ? 1 : 0) : null,
      trashed !== undefined ? (trashed ? 1 : 0) : null,
      share_permission !== undefined ? String(share_permission) : null,
      shareToken,
      now,
      req.params.id,
      req.user!.id
    );

    const updated = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(req.params.id);
    res.json({ item: updated, storage: calculateUserStorageBytes(req.user!.id) });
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

    const item = db.prepare(`SELECT * FROM drive_items WHERE id = ?`).get(newId);
    res.status(201).json({ item, storage: calculateUserStorageBytes(req.user!.id) });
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

  router.post('/mail/drafts', requireAuth, (req: AuthedRequest, res) => {
    const { id, to, cc, bcc, subject, body_html, thread_id } = req.body || {};
    const now = new Date().toISOString();
    const toArr = Array.isArray(to) ? to : String(to || '').split(',').map((s) => s.trim()).filter(Boolean);
    const ccArr = Array.isArray(cc) ? cc : String(cc || '').split(',').map((s) => s.trim()).filter(Boolean);
    const bccArr = Array.isArray(bcc) ? bcc : String(bcc || '').split(',').map((s) => s.trim()).filter(Boolean);

    if (id) {
      const existing = db.prepare(`SELECT id FROM mail_messages WHERE id = ? AND owner_id = ?`).get(id, req.user!.id);
      if (existing) {
        db.prepare(
          `UPDATE mail_messages SET to_addresses = ?, cc_addresses = ?, bcc_addresses = ?, subject = ?, body_html = ? WHERE id = ? AND owner_id = ?`
        ).run(JSON.stringify(toArr), JSON.stringify(ccArr), JSON.stringify(bccArr), String(subject || ''), String(body_html || ''), id, req.user!.id);
        res.json({ id });
        return;
      }
    }

    const msgId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO mail_messages (id, owner_id, thread_id, folder, from_address, to_addresses, cc_addresses, bcc_addresses, subject, body_html, is_read, delivery_status, created_at)
       VALUES (?, ?, ?, 'drafts', ?, ?, ?, ?, ?, ?, 1, 'local_draft', ?)`
    ).run(
      msgId,
      req.user!.id,
      String(thread_id || msgId),
      req.user!.email,
      JSON.stringify(toArr),
      JSON.stringify(ccArr),
      JSON.stringify(bccArr),
      String(subject || ''),
      String(body_html || ''),
      now
    );
    res.status(201).json({ id: msgId });
  });

  router.post('/mail/send', requireAuth, async (req: AuthedRequest, res) => {
    const { draftId, accountId, to, cc, bcc, subject, body_html, thread_id } = req.body || {};
    const toArr = Array.isArray(to) ? to : String(to || '').split(',').map((s) => s.trim()).filter(Boolean);
    const ccArr = Array.isArray(cc) ? cc : String(cc || '').split(',').map((s) => s.trim()).filter(Boolean);
    const bccArr = Array.isArray(bcc) ? bcc : String(bcc || '').split(',').map((s) => s.trim()).filter(Boolean);

    if (toArr.length === 0) {
      res.status(400).json({ error: 'At least one recipient email address is required.' });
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
      // Save as draft instead of pretending delivery occurred!
      const fallbackId = draftId || crypto.randomUUID();
      const now = new Date().toISOString();
      if (!draftId) {
        db.prepare(
          `INSERT INTO mail_messages (id, owner_id, thread_id, folder, from_address, to_addresses, cc_addresses, bcc_addresses, subject, body_html, is_read, delivery_status, created_at)
           VALUES (?, ?, ?, 'drafts', ?, ?, ?, ?, ?, ?, 1, 'provider_not_configured', ?)`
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

      await transporter.sendMail({
        from: smtpConfig.from,
        to: toArr.join(', '),
        cc: ccArr.length ? ccArr.join(', ') : undefined,
        bcc: bccArr.length ? bccArr.join(', ') : undefined,
        subject: String(subject || '(No subject)'),
        html: String(body_html || ''),
      });

      const msgId = draftId || crypto.randomUUID();
      const now = new Date().toISOString();
      if (draftId) {
        db.prepare(
          `UPDATE mail_messages SET folder = 'sent', delivery_status = 'sent_via_smtp', to_addresses = ?, cc_addresses = ?, bcc_addresses = ?, subject = ?, body_html = ? WHERE id = ? AND owner_id = ?`
        ).run(JSON.stringify(toArr), JSON.stringify(ccArr), JSON.stringify(bccArr), String(subject || ''), String(body_html || ''), draftId, req.user!.id);
      } else {
        db.prepare(
          `INSERT INTO mail_messages (id, owner_id, account_id, thread_id, folder, from_address, to_addresses, cc_addresses, bcc_addresses, subject, body_html, is_read, delivery_status, created_at)
           VALUES (?, ?, ?, ?, 'sent', ?, ?, ?, ?, ?, ?, 1, 'sent_via_smtp', ?)`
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
        attendees: JSON.parse(String(e.attendees || '[]')),
        shared_public: Boolean(e.shared_public),
      })),
    });
  });

  router.post('/calendar', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, start_iso, end_iso, color, recurrence, reminder_minutes, timezone, attendees, shared_public } = req.body || {};
    if (!title || !start_iso || !end_iso) {
      res.status(400).json({ error: 'Title, start time, and end time are required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO calendar_events (id, owner_id, title, description, start_iso, end_iso, color, recurrence, reminder_minutes, timezone, attendees, shared_public, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      new Date().toISOString()
    );
    const created = db.prepare(`SELECT * FROM calendar_events WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ event: { ...created, attendees: JSON.parse(String(created.attendees || '[]')) } });
  });

  router.put('/calendar/:id', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, start_iso, end_iso, color, recurrence, reminder_minutes, timezone, attendees, shared_public } = req.body || {};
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
         shared_public = COALESCE(?, shared_public)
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
      req.params.id,
      req.user!.id
    );
    const updated = db.prepare(`SELECT * FROM calendar_events WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id);
    res.json({ event: updated });
  });

  router.delete('/calendar/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM calendar_events WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 7. SOUL CONNECT (/connect)
  // ========================
  router.get('/connect', requireAuth, (req: AuthedRequest, res) => {
    const channels = db
      .prepare(`SELECT * FROM connect_channels WHERE owner_id = ? ORDER BY created_at ASC`)
      .all(req.user!.id);
    const channelIds = (channels as { id: string }[]).map((c) => c.id);
    let messages: unknown[] = [];
    if (channelIds.length > 0) {
      const placeholders = channelIds.map(() => '?').join(',');
      messages = db
        .prepare(`SELECT * FROM connect_messages WHERE channel_id IN (${placeholders}) ORDER BY created_at ASC`)
        .all(...channelIds);
    }
    const members = db
      .prepare(`SELECT id, display_name, username, role, avatar_url FROM users WHERE privacy_discoverable = 1 AND status = 'active'`)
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
    res.status(201).json({ channel });
  });

  router.post('/connect/messages', requireAuth, (req: AuthedRequest, res) => {
    const { channel_id, body, attachment_name } = req.body || {};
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
      `INSERT INTO connect_messages (id, channel_id, sender_id, sender_name, body, attachment_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, channel_id, req.user!.id, req.user!.display_name, String(body).trim(), String(attachment_name || ''), new Date().toISOString());
    const message = db.prepare(`SELECT * FROM connect_messages WHERE id = ?`).get(id);
    res.status(201).json({ message });
  });

  // ========================
  // 8. SOUL NOTES (/notes)
  // ========================
  router.get('/notes', requireAuth, (req: AuthedRequest, res) => {
    const notes = db
      .prepare(`SELECT * FROM notes_pages WHERE owner_id = ? ORDER BY updated_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({
      notes: notes.map((n) => ({
        ...n,
        checklist: JSON.parse(String(n.checklist_json || '[]')),
        favorite: Boolean(n.favorite),
      })),
    });
  });

  router.post('/notes', requireAuth, (req: AuthedRequest, res) => {
    const { notebook, section, title, content_html, checklist } = req.body || {};
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO notes_pages (id, owner_id, notebook, section, title, content_html, checklist_json, favorite, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      id,
      req.user!.id,
      String(notebook || 'Personal').trim(),
      String(section || 'General').trim(),
      String(title || 'Untitled Note').trim(),
      String(content_html || ''),
      JSON.stringify(Array.isArray(checklist) ? checklist : []),
      now
    );
    const row = db.prepare(`SELECT * FROM notes_pages WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ note: { ...row, checklist: JSON.parse(String(row.checklist_json || '[]')), favorite: Boolean(row.favorite) } });
  });

  router.put('/notes/:id', requireAuth, (req: AuthedRequest, res) => {
    const { notebook, section, title, content_html, checklist, favorite } = req.body || {};
    db.prepare(
      `UPDATE notes_pages SET
         notebook = COALESCE(?, notebook),
         section = COALESCE(?, section),
         title = COALESCE(?, title),
         content_html = COALESCE(?, content_html),
         checklist_json = COALESCE(?, checklist_json),
         favorite = COALESCE(?, favorite),
         updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      notebook !== undefined ? String(notebook).trim() : null,
      section !== undefined ? String(section).trim() : null,
      title !== undefined ? String(title).trim() : null,
      content_html !== undefined ? String(content_html) : null,
      Array.isArray(checklist) ? JSON.stringify(checklist) : null,
      favorite !== undefined ? (favorite ? 1 : 0) : null,
      new Date().toISOString(),
      req.params.id,
      req.user!.id
    );
    const row = db.prepare(`SELECT * FROM notes_pages WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id) as Record<string, unknown>;
    res.json({ note: { ...row, checklist: JSON.parse(String(row.checklist_json || '[]')), favorite: Boolean(row.favorite) } });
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
        questions: JSON.parse(String(f.questions_json || '[]')),
        published: Boolean(f.published),
        responses: responses.map((r) => ({ ...r, answers: JSON.parse(String(r.answers_json || '{}')) })),
      };
    });
    res.json({ forms: enriched });
  });

  router.post('/forms', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, questions, published } = req.body || {};
    const id = crypto.randomUUID();
    const slug = `${String(title || 'form').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}-${crypto.randomBytes(3).toString('hex')}`;
    db.prepare(
      `INSERT INTO forms (id, owner_id, slug, title, description, questions_json, published, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      slug,
      String(title || 'Untitled Form').trim(),
      String(description || ''),
      JSON.stringify(Array.isArray(questions) ? questions : []),
      published !== false ? 1 : 0,
      new Date().toISOString()
    );
    const created = db.prepare(`SELECT * FROM forms WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ form: { ...created, questions: JSON.parse(String(created.questions_json)), published: Boolean(created.published), responses: [] } });
  });

  router.put('/forms/:id', requireAuth, (req: AuthedRequest, res) => {
    const { title, description, questions, published } = req.body || {};
    db.prepare(
      `UPDATE forms SET
         title = COALESCE(?, title),
         description = COALESCE(?, description),
         questions_json = COALESCE(?, questions_json),
         published = COALESCE(?, published)
       WHERE id = ? AND owner_id = ?`
    ).run(
      title !== undefined ? String(title).trim() : null,
      description !== undefined ? String(description) : null,
      Array.isArray(questions) ? JSON.stringify(questions) : null,
      published !== undefined ? (published ? 1 : 0) : null,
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
      .prepare(`SELECT id, slug, title, description, questions_json, published FROM forms WHERE slug = ? AND published = 1`)
      .get(req.params.slug) as Record<string, unknown> | undefined;
    if (!form) {
      res.status(404).json({ error: 'Form not found or unpublished.' });
      return;
    }
    res.json({ form: { ...form, questions: JSON.parse(String(form.questions_json || '[]')) } });
  });

  router.post('/public/forms/:slug/submit', (req, res) => {
    const form = db
      .prepare(`SELECT id, owner_id, title, questions_json, published FROM forms WHERE slug = ? AND published = 1`)
      .get(req.params.slug) as Record<string, unknown> | undefined;
    if (!form) {
      res.status(404).json({ error: 'Form not found or unpublished.' });
      return;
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
  router.get('/tasks', requireAuth, (req: AuthedRequest, res) => {
    const tasks = db
      .prepare(`SELECT * FROM tasks WHERE owner_id = ? ORDER BY created_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ tasks: tasks.map((t) => ({ ...t, checklist: JSON.parse(String(t.checklist_json || '[]')) })) });
  });

  router.post('/tasks', requireAuth, (req: AuthedRequest, res) => {
    const { project, title, description, status, priority, due_date, checklist } = req.body || {};
    if (!title || !String(title).trim()) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO tasks (id, owner_id, project, title, description, status, priority, due_date, checklist_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      new Date().toISOString()
    );
    const created = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ task: { ...created, checklist: JSON.parse(String(created.checklist_json || '[]')) } });
  });

  router.put('/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
    const { project, title, description, status, priority, due_date, checklist } = req.body || {};
    db.prepare(
      `UPDATE tasks SET
         project = COALESCE(?, project),
         title = COALESCE(?, title),
         description = COALESCE(?, description),
         status = COALESCE(?, status),
         priority = COALESCE(?, priority),
         due_date = COALESCE(?, due_date),
         checklist_json = COALESCE(?, checklist_json)
       WHERE id = ? AND owner_id = ?`
    ).run(
      project !== undefined ? String(project).trim() : null,
      title !== undefined ? String(title).trim() : null,
      description !== undefined ? String(description) : null,
      status !== undefined ? String(status) : null,
      priority !== undefined ? String(priority) : null,
      due_date !== undefined ? String(due_date) : null,
      Array.isArray(checklist) ? JSON.stringify(checklist) : null,
      req.params.id,
      req.user!.id
    );
    const updated = db.prepare(`SELECT * FROM tasks WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id) as Record<string, unknown>;
    res.json({ task: { ...updated, checklist: JSON.parse(String(updated.checklist_json || '[]')) } });
  });

  router.delete('/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM tasks WHERE id = ? AND owner_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  // ========================
  // 11. SOUL CONTACTS (/contacts)
  // ========================
  router.get('/contacts', requireAuth, (req: AuthedRequest, res) => {
    const contacts = db
      .prepare(`SELECT * FROM contacts WHERE owner_id = ? ORDER BY full_name ASC`)
      .all(req.user!.id);
    res.json({ contacts });
  });

  router.post('/contacts', requireAuth, (req: AuthedRequest, res) => {
    const { full_name, email, phone, company, role_title, group_name, notes } = req.body || {};
    if (!full_name || !String(full_name).trim()) {
      res.status(400).json({ error: 'Contact name is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO contacts (id, owner_id, full_name, email, phone, company, role_title, group_name, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      new Date().toISOString()
    );
    const contact = db.prepare(`SELECT * FROM contacts WHERE id = ?`).get(id);
    res.status(201).json({ contact });
  });

  router.put('/contacts/:id', requireAuth, (req: AuthedRequest, res) => {
    const { full_name, email, phone, company, role_title, group_name, notes } = req.body || {};
    db.prepare(
      `UPDATE contacts SET
         full_name = COALESCE(?, full_name),
         email = COALESCE(?, email),
         phone = COALESCE(?, phone),
         company = COALESCE(?, company),
         role_title = COALESCE(?, role_title),
         group_name = COALESCE(?, group_name),
         notes = COALESCE(?, notes)
       WHERE id = ? AND owner_id = ?`
    ).run(
      full_name !== undefined ? String(full_name).trim() : null,
      email !== undefined ? String(email).trim() : null,
      phone !== undefined ? String(phone).trim() : null,
      company !== undefined ? String(company).trim() : null,
      role_title !== undefined ? String(role_title).trim() : null,
      group_name !== undefined ? String(group_name).trim() : null,
      notes !== undefined ? String(notes) : null,
      req.params.id,
      req.user!.id
    );
    const contact = db.prepare(`SELECT * FROM contacts WHERE id = ? AND owner_id = ?`).get(req.params.id, req.user!.id);
    res.json({ contact });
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

  router.get('/databases', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`SELECT * FROM user_databases WHERE owner_id = ? ORDER BY created_at DESC`)
      .all(req.user!.id) as Record<string, unknown>[];
    res.json({ databases: rows.map((r) => ({ ...r, tables: JSON.parse(String(r.tables_json || '[]')) })) });
  });

  router.post('/databases', requireAuth, (req: AuthedRequest, res) => {
    const { name, description } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Database name is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO user_databases (id, owner_id, name, description, tables_json, created_at) VALUES (?, ?, ?, ?, '[]', ?)`
    ).run(id, req.user!.id, String(name).trim(), String(description || ''), new Date().toISOString());
    const created = db.prepare(`SELECT * FROM user_databases WHERE id = ?`).get(id) as Record<string, unknown>;
    res.status(201).json({ database: { ...created, tables: [] } });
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
        columns: Array<{ name: string; type: string; primaryKey?: boolean; foreignKey?: string }>;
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
      const cleanCols = columns.map((c: { name: string; type: string; primaryKey?: boolean; foreignKey?: string }) => {
        const colName = sanitizeIdentifier(c.name);
        const colType = validTypes[String(c.type || 'TEXT').toUpperCase()] || 'TEXT';
        return {
          name: colName,
          type: String(c.type || 'TEXT').toUpperCase(),
          sqlType: colType,
          primaryKey: Boolean(c.primaryKey),
          foreignKey: c.foreignKey ? String(c.foreignKey) : '',
        };
      });

      const colDefs = cleanCols.map((c) => `"${c.name}" ${c.sqlType}${c.primaryKey ? ' PRIMARY KEY' : ''}`);
      db.exec(`CREATE TABLE IF NOT EXISTS "${physicalName}" (${colDefs.join(', ')});`);

      tables.push({
        name: logicalName,
        physicalName,
        columns: cleanCols.map(({ name, type, primaryKey, foreignKey }) => ({ name, type, primaryKey, foreignKey })),
      });
      db.prepare(`UPDATE user_databases SET tables_json = ? WHERE id = ?`).run(JSON.stringify(tables), req.params.dbId);
      res.status(201).json({ tables });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create table.' });
    }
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
      res.status(400).json({ error: 'No matching column values provided.' });
      return;
    }
    const colList = cols.map((c) => `"${c}"`).join(', ');
    const placeholders = cols.map(() => '?').join(', ');
    const vals = cols.map((c) => record[c]);
    db.prepare(`INSERT INTO "${target.physicalName}" (${colList}) VALUES (${placeholders})`).run(...vals);
    res.status(201).json({ success: true });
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
  // 14. SOUL AI (/ai/assist)
  // ========================
  router.post('/ai/assist', requireAuth, async (req: AuthedRequest, res) => {
    const { mode, prompt, context } = req.body || {};
    if (!prompt || !String(prompt).trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'SOUL AI requires a configured GEMINI_API_KEY on the server. Add GEMINI_API_KEY in Settings -> Secrets to enable live Gemini responses.',
      });
      return;
    }

    const modeInstructions: Record<string, string> = {
      write: 'You are SOUL Writer Assistant. Produce crisp, well-structured prose or outlines ready to insert into a document.',
      summarize: 'You are SOUL Summarizer. Provide concise executive bullet summaries and key takeaways.',
      formula: 'You are SOUL Sheets Formula Specialist. Provide exact Excel/SOUL Sheets formulas using SUM, AVERAGE, COUNT, COUNTA, MAX, MIN, IF, AND, OR, ROUND, CONCAT, LEN, LEFT, RIGHT, TODAY, NOW with clear explanations.',
      slides: 'You are SOUL Slides Architect. Generate structured slide-by-slide outlines with concise titles, bullets, and speaker notes.',
      email: 'You are SOUL Mail Composer. Draft polished, clear professional emails with subject line and body.',
      chat: 'You are SOUL AI, the integrated workspace assistant for Soumadip Orbit Universal Labs.',
    };

    const sysInst = modeInstructions[String(mode || 'chat')] || modeInstructions.chat;
    const fullPrompt = context
      ? `Context:\n${String(context).slice(0, 6000)}\n\nRequest:\n${String(prompt)}`
      : String(prompt);

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: fullPrompt,
        config: {
          systemInstruction: sysInst,
        },
      });
      res.json({ text: response.text || '' });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Gemini request failed.',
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

  return router;
}
