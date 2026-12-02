/**
 * Pure HTML sanitizer for rendering rich email bodies safely without XSS vectors.
 * Strips dangerous executable tags (<script>, <iframe>, <object>, <embed>, <svg>/<math> scripts,
 * <form>, <link>, <meta>, <base>), strips inline event handlers (on*="..." / on*=...),
 * and neutralizes javascript:, data:text/html, and vbscript: URIs.
 */

const BLOCKED_PAIR_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'applet',
  'noscript',
  'template',
  'form',
  'svg',
  'math',
  'textarea',
  'title',
];

const BLOCKED_VOID_TAGS = ['meta', 'link', 'base', 'input', 'button'];

export function sanitizeEmailHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  let clean = String(rawHtml);

  // Strip HTML comments (can conceal broken parser boundaries)
  clean = clean.replace(/<!--[\s\S]*?-->/g, '');

  // Strip dangerous container tags along with their inner contents
  for (const tag of BLOCKED_PAIR_TAGS) {
    const pairRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    clean = clean.replace(pairRegex, '');
    const orphanRegex = new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi');
    clean = clean.replace(orphanRegex, '');
  }

  // Strip dangerous self-closing / void tags
  for (const tag of BLOCKED_VOID_TAGS) {
    const voidRegex = new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi');
    clean = clean.replace(voidRegex, '');
  }

  // Strip inline event handlers (e.g. onclick="...", onload='...', onerror=alert(1))
  clean = clean.replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Neutralize dangerous URI schemes inside href/src/xlink:href/action/formaction/poster
  clean = clean.replace(
    /\b(href|src|xlink:href|action|formaction|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_full, attr: string, dq?: string, sq?: string, bare?: string) => {
      const val = (dq ?? sq ?? bare ?? '').trim();
      const normalized = val.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
      if (
        normalized.startsWith('javascript:') ||
        normalized.startsWith('vbscript:') ||
        normalized.startsWith('data:text/html') ||
        normalized.startsWith('data:application/xhtml')
      ) {
        return `${attr}="#blocked"`;
      }
      if (attr.toLowerCase() === 'href' && /^https?:/i.test(val)) {
        return `${attr}="${val.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer"`;
      }
      return `${attr}="${val.replace(/"/g, '&quot;')}"`;
    }
  );

  // If input appears to be plain text (no HTML element tags), convert line breaks safely
  if (!/<[a-z][\s\S]*>/i.test(clean)) {
    return clean
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');
  }

  return clean;
}

export function stripHtmlToText(html: string): string {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
