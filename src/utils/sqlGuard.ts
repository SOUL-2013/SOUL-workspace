const FORBIDDEN_KEYWORDS = [
  'DROP',
  'ALTER',
  'TRUNCATE',
  'ATTACH',
  'DETACH',
  'PRAGMA',
  'VACUUM',
  'REINDEX',
  'CREATE',
  'GRANT',
  'REVOKE',
];

const SYSTEM_TABLES = [
  'users',
  'sessions',
  'password_resets',
  'email_verifications',
  'user_app_preferences',
  'documents',
  'spreadsheets',
  'presentations',
  'drive_items',
  'mail_accounts',
  'mail_messages',
  'calendar_events',
  'connect_channels',
  'connect_messages',
  'notes_pages',
  'forms',
  'form_responses',
  'tasks',
  'contacts',
  'whiteboards',
  'user_databases',
  'notifications',
  'audit_logs',
  'system_settings',
];

export interface SqlValidationResult {
  valid: boolean;
  error?: string;
  operation?: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE';
  rewrittenSql?: string;
}

export function sanitizeIdentifier(name: string): string {
  const cleaned = name.trim().replace(/[^a-zA-Z0-9_]/g, '_');
  if (!cleaned || /^\d/.test(cleaned)) {
    throw new Error('Identifier must start with a letter or underscore and use alphanumeric characters.');
  }
  if (cleaned.length > 48) {
    throw new Error('Identifier must be 48 characters or fewer.');
  }
  return cleaned.toLowerCase();
}

export function validateAndRewriteUserSql(
  sql: string,
  allowedTableMap: Record<string, string>
): SqlValidationResult {
  const trimmed = sql.trim().replace(/;+$/, '').trim();
  if (!trimmed) {
    return { valid: false, error: 'SQL query cannot be empty.' };
  }
  if (trimmed.includes(';') || trimmed.includes('--') || trimmed.includes('/*')) {
    return { valid: false, error: 'Multi-statement queries and SQL comments are disallowed.' };
  }

  const upper = trimmed.toUpperCase();
  for (const kw of FORBIDDEN_KEYWORDS) {
    const regex = new RegExp(`\\b${kw}\\b`, 'i');
    if (regex.test(upper)) {
      return { valid: false, error: `Statement keyword "${kw}" is blocked in safe query mode.` };
    }
  }

  for (const sysTable of SYSTEM_TABLES) {
    const regex = new RegExp(`\\b${sysTable}\\b`, 'i');
    if (regex.test(trimmed)) {
      return { valid: false, error: `Access to system table "${sysTable}" is prohibited.` };
    }
  }

  let operation: SqlValidationResult['operation'];
  if (/^SELECT\b/i.test(trimmed)) operation = 'SELECT';
  else if (/^INSERT\s+INTO\b/i.test(trimmed)) operation = 'INSERT';
  else if (/^UPDATE\b/i.test(trimmed)) operation = 'UPDATE';
  else if (/^DELETE\s+FROM\b/i.test(trimmed)) operation = 'DELETE';
  else {
    return { valid: false, error: 'Only SELECT, INSERT INTO, UPDATE, and DELETE FROM queries are supported.' };
  }

  // Verify any referenced tables in FROM / INTO / UPDATE / JOIN belong to the user's sandbox tables
  const tableRefRegex = /\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi;
  let match: RegExpExecArray | null;
  const matchedTables: string[] = [];
  while ((match = tableRefRegex.exec(trimmed)) !== null) {
    matchedTables.push(match[1]);
  }

  if (matchedTables.length === 0) {
    return { valid: false, error: 'Query must reference at least one table in your database.' };
  }

  let rewrittenSql = trimmed;
  for (const logicalName of matchedTables) {
    const physicalName = allowedTableMap[logicalName.toLowerCase()];
    if (!physicalName) {
      return { valid: false, error: `Table "${logicalName}" does not exist in this database.` };
    }
    const replaceRegex = new RegExp(`\\b${logicalName}\\b`, 'gi');
    rewrittenSql = rewrittenSql.replace(replaceRegex, `"${physicalName}"`);
  }

  return { valid: true, operation, rewrittenSql };
}
