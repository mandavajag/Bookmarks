/** URL, title, notes and tag rules. The server is the authority; the form mirrors these. */

export const URL_MAX = 2048;
export const TITLE_MAX = 200;
export const NOTES_MAX = 2000;
export const TAG_MAX = 32;
export const TAGS_MAX = 12;
export const BOOKMARKS_MAX = 1000;
/** Lowercase, starts with a letter or number, then letters, numbers, plus, hash, dot, underscore or hyphen. */
export const TAG_RE = /^[a-z0-9][a-z0-9+#._-]{0,31}$/;

export function normalizeTag(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim().toLowerCase().replace(/\s+/g, '-');
  if (!t || t.length > TAG_MAX) return null;
  return TAG_RE.test(t) ? t : null;
}

export function normalizeTags(raw: unknown): string[] | null {
  if (raw == null) return [];
  if (!Array.isArray(raw)) return null;
  if (raw.length > TAGS_MAX) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const t = normalizeTag(item);
    if (!t) return null;
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

export interface ParsedUrl { url: string; host: string }

/**
 * Accepts http(s) URLs only. Credentials in the URL are rejected. localhost and private hosts are allowed
 * (people bookmark their own tools).
 */
export function parseHttpUrl(raw: unknown): ParsedUrl | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.length > URL_MAX) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname) return null;
  if (u.username || u.password) return null;
  const host = u.hostname.replace(/^www\./i, '').toLowerCase();
  return { url: u.toString(), host };
}

export function cleanTitle(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim().replace(/\s+/g, ' ');
  if (!t || t.length > TITLE_MAX) return null;
  return t;
}

export function cleanNotes(raw: unknown): string | null {
  if (raw == null) return '';
  if (typeof raw !== 'string') return null;
  if (raw.length > NOTES_MAX) return null;
  return raw;
}

export function faviconUrl(host: string): string {
  return `https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`;
}

export function escapeLike(s: string): string {
  return s.replace(/([\\%_])/g, '\\$1');
}
