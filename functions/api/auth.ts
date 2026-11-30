/**
 * Accounts: username + password with PBKDF2-SHA256 (WebCrypto) and a per-user random salt.
 * Jag (users.id = 1, username 'jmandava') is the seeded admin; his password is a normal hash
 * (set by scripts/set-admin-password.mjs). There is no APP_PASSWORD bypass.
 */

export const OWNER_USER_ID = 1;
export const OWNER_USERNAME = 'jmandava';
/** Names that can never be registered. */
export const RESERVED_USERNAMES = new Set([
  'jmandava', 'jag', 'admin', 'administrator', 'root', 'owner', 'system', 'support', 'marks', 'welcome', 'guest',
]);

export const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,31}$/;
export const SIGNUP_PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

// Cloudflare Workers caps PBKDF2 at 100,000 iterations.
export const PBKDF2_ITERATIONS = 100_000;
const HASH_BYTES = 32;
const SALT_BYTES = 16;

/**
 * The ONE id parser (gate and handlers): plain decimal digits, no leading zero, safe integer.
 * '6e1', '0x6', '6.0', '06', ' 6', '6abc', '-1', '' are all null (the route answers 404).
 */
export function parseId(raw: unknown): number | null {
  if (typeof raw !== 'string' || !/^[1-9]\d{0,14}$/.test(raw)) return null;
  return Number(raw);
}

/** The `session` cookie value, anchored so `xsession=…` or `foo=session=…` never match. */
export function sessionCookieId(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  const m = cookieHeader.match(/(?:^|;\s*)session=([A-Za-z0-9-]{1,64})(?=;|$)/);
  return m ? m[1] : null;
}

export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const u = raw.trim().toLowerCase();
  return u.length ? u : null;
}

export const NAME_MAX = 50;
export const EMAIL_MAX = 254;
export const EMAIL_LOCAL_MAX = 64;
/** Letters (any script), combining marks, then letters / space / apostrophe / dot / hyphen. No digits, brackets or control characters. */
export const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}' .\u2019-]*$/u;
/** ASCII email: one @, a dotted domain, no spaces or markup characters. Deliverability is not checked. */
export const EMAIL_RE = /^[A-Za-z0-9.!#$%&*+\/=?^_`{|}~'-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

/** Trim and collapse inner whitespace. Returns null for a non-string. */
export function cleanName(raw: unknown): string | null {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : null;
}

export function cleanEmail(raw: unknown): string | null {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : null;
}

export function validateName(label: 'First name' | 'Last name', name: string | null): string | null {
  if (!name) return `${label} is required`;
  if (name.length > NAME_MAX) return `${label} must be at most ${NAME_MAX} characters`;
  if (!NAME_RE.test(name)) return `${label} may only use letters, spaces, apostrophes, dots and hyphens`;
  return null;
}

export function validateEmail(email: string | null): string | null {
  if (!email) return 'Email is required';
  if (email.length > EMAIL_MAX || email.indexOf('@') > EMAIL_LOCAL_MAX) return 'That email address is too long';
  if (!EMAIL_RE.test(email) || email.includes('..')) return 'Enter a valid email address';
  return null;
}

/** What the UI may show: the first name, else (owner only) 'Jag', else the username. */
export function displayName(user: { id: number; username: string; first_name?: string | null }): string {
  const first = typeof user.first_name === 'string' ? user.first_name.trim() : '';
  if (first) return first;
  return user.id === OWNER_USER_ID ? 'Jag' : user.username;
}

export interface SignupProfile { firstName: string | null; lastName: string | null; email: string | null }

export function validateSignup(username: string | null, password: unknown, profile?: SignupProfile): string | null {
  if (profile) {
    const p = validateName('First name', profile.firstName) ?? validateName('Last name', profile.lastName) ?? validateEmail(profile.email);
    if (p) return p;
  }
  if (!username || !USERNAME_RE.test(username)) {
    return 'Username must be 3–32 characters: letters, numbers, dot, dash or underscore, starting with a letter or number';
  }
  if (RESERVED_USERNAMES.has(username)) return 'That username is not available';
  if (typeof password !== 'string' || password.length < SIGNUP_PASSWORD_MIN) {
    return `Password must be at least ${SIGNUP_PASSWORD_MIN} characters`;
  }
  if (password.length > PASSWORD_MAX) return `Password must be at most ${PASSWORD_MAX} characters`;
  return null;
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt), iterations }, key, HASH_BYTES * 8);
  return new Uint8Array(bits);
}

/** "pbkdf2$sha256$<iterations>$<salt b64>$<hash b64>" */
export async function hashPassword(password: string, salt?: Uint8Array, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const s = salt ?? crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const h = await pbkdf2(password, s, iterations);
  return `pbkdf2$sha256$${iterations}$${b64(s)}$${b64(h)}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 5 || parts[0] !== 'pbkdf2' || parts[1] !== 'sha256') return false;
  const iterations = Number(parts[2]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) return false;
  let salt: Uint8Array;
  let expected: Uint8Array;
  try {
    salt = unb64(parts[3]);
    expected = unb64(parts[4]);
  } catch {
    return false;
  }
  const actual = await pbkdf2(password, salt, iterations);
  return bytesEqual(actual, expected);
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

// ---- throttle -----------------------------------------------------------------------------------------------------

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_FAILS_PER_IP = 20;
export const LOGIN_MAX_FAILS_PER_USER = 10;
export const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
export const SIGNUP_MAX_PER_IP = 5;

interface ThrottleDB {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      run(): Promise<{ meta: { last_row_id: number } }>;
    };
  };
}

export function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function countAttempts(db: ThrottleDB, key: string, windowMs: number, nowMs = Date.now()): Promise<number> {
  const r = await db.prepare('SELECT COUNT(*) AS n FROM auth_attempts WHERE key = ? AND at_ms > ?').bind(key, nowMs - windowMs).first<{ n: number }>();
  return r?.n ?? 0;
}

/** Records an attempt and returns its row id. Call this BEFORE counting, so parallel bursts cannot all slip under the cap. */
export async function recordAttempt(db: ThrottleDB, key: string, nowMs = Date.now()): Promise<number> {
  const r = await db.prepare('INSERT INTO auth_attempts (key, at_ms) VALUES (?, ?)').bind(key, nowMs).run();
  await db.prepare('DELETE FROM auth_attempts WHERE at_ms < ?').bind(nowMs - SIGNUP_WINDOW_MS * 2).run();
  return r.meta.last_row_id;
}

/** A successful sign-in does not count against the caps: remove the attempts it recorded. */
export async function clearAttempts(db: ThrottleDB, ids: number[]): Promise<void> {
  for (const id of ids) await db.prepare('DELETE FROM auth_attempts WHERE id = ?').bind(id).run();
}
