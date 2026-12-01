import crypto from 'node:crypto';
import type { Request, Response, NextFunction, Router } from 'express';
import express from 'express';
import { db, initDatabaseSchema, logAudit, seedStarterWorkspaceForUser, getStorageQuotaBytes, calculateUserStorageBytes } from './db.ts';

const SESSION_COOKIE_NAME = 'soul_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
let cachedSecret: string | null = null;

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET) {
    return process.env.SESSION_SECRET;
  }
  if (cachedSecret) {
    return cachedSecret;
  }
  try {
    initDatabaseSchema();
    const row = db
      .prepare(`SELECT value FROM system_settings WHERE key = 'session_secret'`)
      .get() as { value: string } | undefined;
    if (row?.value) {
      cachedSecret = row.value;
      return cachedSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    db.prepare(
      `INSERT OR IGNORE INTO system_settings (key, value, updated_at) VALUES ('session_secret', ?, ?)`
    ).run(generated, new Date().toISOString());
    const persisted = db
      .prepare(`SELECT value FROM system_settings WHERE key = 'session_secret'`)
      .get() as { value: string } | undefined;
    cachedSecret = persisted?.value || generated;
    return cachedSecret;
  } catch {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    return cachedSecret;
  }
}

export function normalizeLoginIdentifier(raw: string): { primary: string; fallbackUsername: string } {
  const primary = String(raw || '').trim().toLowerCase().replace(/^@+/, '');
  const fallbackUsername = primary.replace(/[^a-z0-9_.-]/g, '');
  return { primary, fallbackUsername };
}

export function normalizeUsernameInput(raw: string): string {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_.-]/g, '');
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  username: string;
  display_name: string;
  avatar_url: string;
  role: 'Super Administrator' | 'Workspace Administrator' | 'Member' | 'Guest';
  status: 'active' | 'suspended';
  email_verified: boolean;
  privacy_discoverable: boolean;
  privacy_read_receipts: boolean;
  storage_quota_bytes: number;
  created_at: string;
}

export interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
  sessionId?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function hashToken(token: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(token).digest('hex');
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function isRequestHttps(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto.includes('https');
}

function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const isHttps = isRequestHttps(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = isRequestHttps(req);
  const attrs = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function createSession(req: Request, res: Response, userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const ua = String(req.headers['user-agent'] || '').slice(0, 200);
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').slice(0, 64);

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_address, expires_at, created_at, last_active_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(sessionId, userId, tokenHash, ua, ip, expiresAt, now.toISOString(), now.toISOString());

  setSessionCookie(req, res, rawToken);
  return rawToken;
}

function mapUserRow(row: Record<string, unknown>): AuthenticatedUser {
  return {
    id: String(row.id),
    email: String(row.email),
    username: String(row.username),
    display_name: String(row.display_name),
    avatar_url: String(row.avatar_url || ''),
    role: row.role as AuthenticatedUser['role'],
    status: row.status as AuthenticatedUser['status'],
    email_verified: Boolean(row.email_verified),
    privacy_discoverable: Boolean(row.privacy_discoverable),
    privacy_read_receipts: Boolean(row.privacy_read_receipts),
    storage_quota_bytes: Number(row.storage_quota_bytes || getStorageQuotaBytes()),
    created_at: String(row.created_at),
  };
}

function getUserPreferencesAndStorage(userId: string) {
  const prefsRow = db
    .prepare(`SELECT * FROM user_app_preferences WHERE user_id = ?`)
    .get(userId) as Record<string, unknown> | undefined;
  const storage = calculateUserStorageBytes(userId);
  return {
    preferences: prefsRow
      ? {
          theme: String(prefsRow.theme),
          pinnedApps: JSON.parse(String(prefsRow.pinned_apps)),
          appOrder: JSON.parse(String(prefsRow.app_order)),
          recentApps: JSON.parse(String(prefsRow.recent_apps)),
          notificationPrefs: JSON.parse(String(prefsRow.notification_prefs)),
        }
      : {
          theme: 'dark',
          pinnedApps: ['mail', 'writer', 'sheets', 'slides', 'drive', 'calendar', 'tasks', 'ai'],
          appOrder: ['mail', 'writer', 'sheets', 'slides', 'database', 'drive', 'calendar', 'connect', 'notes', 'forms', 'tasks', 'pdf', 'contacts', 'whiteboard', 'ai'],
          recentApps: [],
          notificationPrefs: { email: true, tasks: true, calendar: true, connect: true },
        },
    storage,
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let rawToken = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    rawToken = cookies[SESSION_COOKIE_NAME] || '';
  }

  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required. Please sign in with SOUL ID.' });
    return;
  }

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.id as session_id, s.expires_at, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  if (new Date(String(row.expires_at)).getTime() < Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE id = ?`).run(String(row.session_id));
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  if (row.status === 'suspended') {
    res.status(403).json({ error: 'This SOUL ID account is currently suspended.' });
    return;
  }

  db.prepare(`UPDATE sessions SET last_active_at = ? WHERE id = ?`).run(
    new Date().toISOString(),
    String(row.session_id)
  );

  req.user = mapUserRow(row);
  req.sessionId = String(row.session_id);
  next();
}

export function requireRole(allowedRoles: AuthenticatedUser['role'][]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient SOUL Workspace privileges for this action.' });
      return;
    }
    next();
  };
}

export function csrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    // Public form submission or custom header / same-origin check
    const xrw = req.headers['x-requested-with'];
    const authHeader = req.headers.authorization;
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;

    if (xrw === 'SoulWorkspace' || (authHeader && authHeader.startsWith('Bearer '))) {
      next();
      return;
    }
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost === String(host)) {
          next();
          return;
        }
      } catch {
        // reject below
      }
    }
    // Allow if no cookies were sent on login/register/bootstrap/public forms
    if (!req.headers.cookie) {
      next();
      return;
    }
    res.status(403).json({ error: 'CSRF validation failed.' });
    return;
  }
  next();
}

export function createAuthRouter(): Router {
  const router = express.Router();

  router.get('/bootstrap-status', (_req, res) => {
    const row = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
    res.json({ needsBootstrap: row.cnt === 0, userCount: row.cnt });
  });

  router.post('/bootstrap', (req, res) => {
    const countRow = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
    if (countRow.cnt > 0) {
      res.status(409).json({ error: 'Workspace administrator has already been claimed.' });
      return;
    }

    const { email, username, displayName, password } = req.body || {};
    if (!email || !username || !displayName || !password || String(password).length < 8) {
      res.status(400).json({ error: 'Valid email, username, display name, and password (8+ chars) are required.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanUsername = normalizeUsernameInput(String(username));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanUsername.length < 3) {
      res.status(400).json({ error: 'Invalid email address or username (minimum 3 alphanumeric characters).' });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(String(password));

    db.prepare(
      `INSERT INTO users (id, email, username, display_name, password_hash, role, status, email_verified, storage_quota_bytes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Super Administrator', 'active', 1, ?, ?, ?)`
    ).run(id, cleanEmail, cleanUsername, String(displayName).trim(), passwordHash, getStorageQuotaBytes(), now, now);

    seedStarterWorkspaceForUser(id, String(displayName).trim(), cleanEmail);
    logAudit(id, cleanEmail, 'WORKSPACE_BOOTSTRAPPED', 'user', id, { role: 'Super Administrator' });

    const token = createSession(req, res, id);
    const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown>;
    const extras = getUserPreferencesAndStorage(id);
    res.status(201).json({ token, user: mapUserRow(userRow), ...extras });
  });

  router.post('/register', (req, res) => {
    const { email, username, displayName, password } = req.body || {};
    if (!email || !username || !displayName || !password || String(password).length < 8) {
      res.status(400).json({ error: 'Email, username, display name, and a password of at least 8 characters are required.' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanUsername = normalizeUsernameInput(String(username));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanUsername.length < 3) {
      res.status(400).json({ error: 'Please provide a valid email and username (3+ letters/numbers).' });
      return;
    }

    const existing = db
      .prepare(`SELECT id FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?`)
      .get(cleanEmail, cleanUsername);
    if (existing) {
      res.status(409).json({ error: 'An account with that email or username already exists. Try signing in.' });
      return;
    }

    // First user automatically becomes Super Administrator if bootstrap wasn't called separately
    const countRow = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
    const assignedRole = countRow.cnt === 0 ? 'Super Administrator' : 'Member';

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(String(password));

    db.prepare(
      `INSERT INTO users (id, email, username, display_name, password_hash, role, status, email_verified, storage_quota_bytes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', 0, ?, ?, ?)`
    ).run(id, cleanEmail, cleanUsername, String(displayName).trim(), passwordHash, assignedRole, getStorageQuotaBytes(), now, now);

    const verifyToken = crypto.randomBytes(24).toString('hex');
    const verifyExp = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString();
    db.prepare(`INSERT INTO email_verifications (token, user_id, expires_at, used) VALUES (?, ?, ?, 0)`).run(
      verifyToken,
      id,
      verifyExp
    );

    seedStarterWorkspaceForUser(id, String(displayName).trim(), cleanEmail);
    logAudit(id, cleanEmail, 'SOUL_ID_REGISTERED', 'user', id, { role: assignedRole });

    const token = createSession(req, res, id);
    const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown>;
    const extras = getUserPreferencesAndStorage(id);
    res.status(201).json({
      token,
      user: mapUserRow(userRow),
      ...extras,
      verificationPendingToken: verifyToken,
    });
  });

  router.post('/login', (req, res) => {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) {
      res.status(400).json({ error: 'Email or username and password are required.' });
      return;
    }

    const { primary, fallbackUsername } = normalizeLoginIdentifier(String(identifier));
    const row = db
      .prepare(`SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? OR LOWER(username) = ?`)
      .get(primary, primary, fallbackUsername) as Record<string, unknown> | undefined;

    if (!row) {
      const countRow = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
      if (countRow.cnt === 0) {
        res.status(401).json({
          error: 'No SOUL ID accounts exist yet on this server. Create a SOUL ID or initialize Workspace Admin first.',
          needsBootstrap: true,
        });
        return;
      }
      res.status(401).json({
        error: 'No SOUL ID found for that email or username. Check your spelling or switch to Create SOUL ID.',
      });
      return;
    }

    if (!verifyPassword(String(password), String(row.password_hash))) {
      res.status(401).json({
        error: 'Incorrect password for this SOUL ID. Check Caps Lock or use Reset Password.',
      });
      return;
    }

    if (row.status === 'suspended') {
      res.status(403).json({ error: 'This SOUL ID account is suspended by an administrator.' });
      return;
    }

    const token = createSession(req, res, String(row.id));
    logAudit(String(row.id), String(row.email), 'SOUL_ID_LOGIN', 'session', '', {});
    const user = mapUserRow(row);
    const extras = getUserPreferencesAndStorage(user.id);
    res.json({ token, user, ...extras });
  });

  router.post('/guest', (req, res) => {
    const suffix = crypto.randomBytes(4).toString('hex');
    const id = crypto.randomUUID();
    const cleanEmail = `guest_${suffix}@workspace.local`;
    const cleanUsername = `guest_${suffix}`;
    const displayName = 'Guest Workspace';
    const now = new Date().toISOString();
    const passwordHash = hashPassword(crypto.randomBytes(24).toString('hex'));

    db.prepare(
      `INSERT INTO users (id, email, username, display_name, password_hash, role, status, email_verified, storage_quota_bytes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Guest', 'active', 1, ?, ?, ?)`
    ).run(id, cleanEmail, cleanUsername, displayName, passwordHash, getStorageQuotaBytes(), now, now);

    seedStarterWorkspaceForUser(id, displayName, cleanEmail);
    logAudit(id, cleanEmail, 'GUEST_SESSION_CREATED', 'user', id, { role: 'Guest' });

    const token = createSession(req, res, id);
    const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown>;
    const extras = getUserPreferencesAndStorage(id);
    res.status(201).json({ token, user: mapUserRow(userRow), ...extras });
  });

  router.post('/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.sessionId) {
      db.prepare(`DELETE FROM sessions WHERE id = ?`).run(req.sessionId);
    }
    clearSessionCookie(req, res);
    res.json({ success: true });
  });

  router.get('/session', (req, res) => {
    const authHeader = req.headers.authorization;
    let rawToken = '';
    if (authHeader && authHeader.startsWith('Bearer ')) {
      rawToken = authHeader.slice(7).trim();
    } else {
      const cookies = parseCookies(req.headers.cookie);
      rawToken = cookies[SESSION_COOKIE_NAME] || '';
    }
    if (!rawToken) {
      res.json({ authenticated: false, user: null });
      return;
    }
    const tokenHash = hashToken(rawToken);
    const row = db
      .prepare(
        `SELECT s.id as session_id, s.expires_at, u.*
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row || new Date(String(row.expires_at)).getTime() < Date.now() || row.status === 'suspended') {
      res.json({ authenticated: false, user: null });
      return;
    }
    const user = mapUserRow(row);
    const prefsRow = db
      .prepare(`SELECT * FROM user_app_preferences WHERE user_id = ?`)
      .get(user.id) as Record<string, unknown> | undefined;
    const storage = calculateUserStorageBytes(user.id);
    res.json({
      authenticated: true,
      user,
      preferences: prefsRow
        ? {
            theme: String(prefsRow.theme),
            pinnedApps: JSON.parse(String(prefsRow.pinned_apps)),
            appOrder: JSON.parse(String(prefsRow.app_order)),
            recentApps: JSON.parse(String(prefsRow.recent_apps)),
            notificationPrefs: JSON.parse(String(prefsRow.notification_prefs)),
          }
        : {
            theme: 'dark',
            pinnedApps: ['mail', 'writer', 'sheets', 'slides', 'drive', 'calendar', 'tasks', 'ai'],
            appOrder: ['mail', 'writer', 'sheets', 'slides', 'database', 'drive', 'calendar', 'connect', 'notes', 'forms', 'tasks', 'pdf', 'contacts', 'whiteboard', 'ai'],
            recentApps: [],
            notificationPrefs: { email: true, tasks: true, calendar: true, connect: true },
          },
      storage,
    });
  });

  router.get('/me', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const prefsRow = db
      .prepare(`SELECT * FROM user_app_preferences WHERE user_id = ?`)
      .get(user.id) as Record<string, unknown> | undefined;
    const storage = calculateUserStorageBytes(user.id);

    res.json({
      user,
      preferences: prefsRow
        ? {
            theme: String(prefsRow.theme),
            pinnedApps: JSON.parse(String(prefsRow.pinned_apps)),
            appOrder: JSON.parse(String(prefsRow.app_order)),
            recentApps: JSON.parse(String(prefsRow.recent_apps)),
            notificationPrefs: JSON.parse(String(prefsRow.notification_prefs)),
          }
        : {
            theme: 'dark',
            pinnedApps: ['mail', 'writer', 'sheets', 'slides', 'drive', 'calendar', 'tasks', 'ai'],
            appOrder: ['mail', 'writer', 'sheets', 'slides', 'database', 'drive', 'calendar', 'connect', 'notes', 'forms', 'tasks', 'pdf', 'contacts', 'whiteboard', 'ai'],
            recentApps: [],
            notificationPrefs: { email: true, tasks: true, calendar: true, connect: true },
          },
      storage,
    });
  });

  router.post('/verify-email/request', requireAuth, (req: AuthedRequest, res) => {
    const token = crypto.randomBytes(24).toString('hex');
    const exp = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString();
    db.prepare(`INSERT INTO email_verifications (token, user_id, expires_at, used) VALUES (?, ?, ?, 0)`).run(
      token,
      req.user!.id,
      exp
    );
    res.json({
      message: 'Verification token generated. Confirm with token below or configure SMTP for automated email delivery.',
      verificationToken: token,
      smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
    });
  });

  router.post('/verify-email/confirm', (req, res) => {
    const { token } = req.body || {};
    if (!token) {
      res.status(400).json({ error: 'Verification token is required.' });
      return;
    }
    const row = db
      .prepare(`SELECT * FROM email_verifications WHERE token = ? AND used = 0`)
      .get(String(token)) as { token: string; user_id: string; expires_at: string } | undefined;
    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Verification token is invalid or expired.' });
      return;
    }
    db.prepare(`UPDATE email_verifications SET used = 1 WHERE token = ?`).run(row.token);
    db.prepare(`UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      row.user_id
    );
    res.json({ verified: true });
  });

  router.post('/password-reset/request', (req, res) => {
    const { email } = req.body || {};
    if (!email) {
      res.status(400).json({ error: 'Email is required.' });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const userRow = db.prepare(`SELECT id FROM users WHERE email = ?`).get(cleanEmail) as { id: string } | undefined;
    if (!userRow) {
      // Do not leak user existence except indicating reset flow status honestly
      res.json({
        message: 'If a matching SOUL ID exists, a password reset token has been generated.',
        smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
      });
      return;
    }
    const token = crypto.randomBytes(20).toString('hex');
    const exp = new Date(Date.now() + 1000 * 60 * 30).toISOString();
    db.prepare(`INSERT INTO password_resets (token, user_id, expires_at, used) VALUES (?, ?, ?, 0)`).run(
      token,
      userRow.id,
      exp
    );
    res.json({
      message: 'Password reset token generated. Enter the token below to set a new password.',
      resetToken: process.env.SMTP_HOST ? undefined : token,
      smtpConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
    });
  });

  router.post('/password-reset/confirm', (req, res) => {
    const { token, newPassword } = req.body || {};
    if (!token || !newPassword || String(newPassword).length < 8) {
      res.status(400).json({ error: 'Valid reset token and new password (8+ chars) are required.' });
      return;
    }
    const row = db
      .prepare(`SELECT * FROM password_resets WHERE token = ? AND used = 0`)
      .get(String(token)) as { token: string; user_id: string; expires_at: string } | undefined;
    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }
    const newHash = hashPassword(String(newPassword));
    db.prepare(`UPDATE password_resets SET used = 1 WHERE token = ?`).run(row.token);
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
      newHash,
      new Date().toISOString(),
      row.user_id
    );
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(row.user_id);
    logAudit(row.user_id, '', 'PASSWORD_RESET', 'user', row.user_id, {});
    res.json({ success: true });
  });

  router.patch('/profile', requireAuth, (req: AuthedRequest, res) => {
    const { display_name, username, avatar_url, privacy_discoverable, privacy_read_receipts } = req.body || {};
    const userId = req.user!.id;

    if (username !== undefined) {
      const cleanU = String(username).trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      if (cleanU.length < 3) {
        res.status(400).json({ error: 'Username must be at least 3 characters.' });
        return;
      }
      const conflict = db
        .prepare(`SELECT id FROM users WHERE username = ? AND id != ?`)
        .get(cleanU, userId);
      if (conflict) {
        res.status(409).json({ error: 'Username is already taken.' });
        return;
      }
      db.prepare(`UPDATE users SET username = ? WHERE id = ?`).run(cleanU, userId);
    }

    if (display_name !== undefined && String(display_name).trim().length > 0) {
      db.prepare(`UPDATE users SET display_name = ? WHERE id = ?`).run(String(display_name).trim(), userId);
    }
    if (avatar_url !== undefined) {
      const safeAvatar = String(avatar_url).trim();
      if (safeAvatar && !safeAvatar.startsWith('/') && !safeAvatar.startsWith('https://') && !safeAvatar.startsWith('data:image/')) {
        res.status(400).json({ error: 'Invalid avatar URL scheme.' });
        return;
      }
      db.prepare(`UPDATE users SET avatar_url = ? WHERE id = ?`).run(safeAvatar, userId);
    }
    if (privacy_discoverable !== undefined) {
      db.prepare(`UPDATE users SET privacy_discoverable = ? WHERE id = ?`).run(privacy_discoverable ? 1 : 0, userId);
    }
    if (privacy_read_receipts !== undefined) {
      db.prepare(`UPDATE users SET privacy_read_receipts = ? WHERE id = ?`).run(privacy_read_receipts ? 1 : 0, userId);
    }

    db.prepare(`UPDATE users SET updated_at = ? WHERE id = ?`).run(new Date().toISOString(), userId);
    const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as Record<string, unknown>;
    logAudit(userId, req.user!.email, 'PROFILE_UPDATED', 'user', userId, {});
    res.json({ user: mapUserRow(updated) });
  });

  router.post('/password', requireAuth, (req: AuthedRequest, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 8) {
      res.status(400).json({ error: 'Current password and new password (8+ chars) are required.' });
      return;
    }
    const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user!.id) as {
      password_hash: string;
    };
    if (!verifyPassword(String(currentPassword), row.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
      hashPassword(String(newPassword)),
      new Date().toISOString(),
      req.user!.id
    );
    logAudit(req.user!.id, req.user!.email, 'PASSWORD_CHANGED', 'user', req.user!.id, {});
    res.json({ success: true });
  });

  router.get('/sessions', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT id, user_agent, ip_address, expires_at, created_at, last_active_at
         FROM sessions WHERE user_id = ? ORDER BY last_active_at DESC`
      )
      .all(req.user!.id) as Record<string, unknown>[];

    res.json({
      sessions: rows.map((r) => ({
        ...r,
        current: r.id === req.sessionId,
      })),
    });
  });

  router.delete('/sessions/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`DELETE FROM sessions WHERE id = ? AND user_id = ?`).run(req.params.id, req.user!.id);
    res.json({ success: true });
  });

  router.delete('/account', requireAuth, (req: AuthedRequest, res) => {
    const { password } = req.body || {};
    const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user!.id) as {
      password_hash: string;
    };
    if (!password || !verifyPassword(String(password), row.password_hash)) {
      res.status(401).json({ error: 'Password confirmation failed.' });
      return;
    }
    logAudit(null, req.user!.email, 'ACCOUNT_DELETED', 'user', req.user!.id, {});
    db.prepare(`DELETE FROM users WHERE id = ?`).run(req.user!.id);
    clearSessionCookie(req, res);
    res.json({ success: true });
  });

  return router;
}
