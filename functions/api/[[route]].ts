/**
 * Marks API. Every mutating bookmark query is scoped to the signed-in user. Admin routes
 * require is_admin = 1. Pending and rejected accounts cannot read or write bookmarks.
 */
import {
  OWNER_USER_ID,
  PASSWORD_MAX,
  cleanEmail,
  cleanName,
  clientIp,
  clearAttempts,
  countAttempts,
  displayName,
  hashPassword,
  LOGIN_MAX_FAILS_PER_IP,
  LOGIN_MAX_FAILS_PER_USER,
  LOGIN_WINDOW_MS,
  normalizeUsername,
  parseId,
  recordAttempt,
  sessionCookieId,
  SIGNUP_MAX_PER_IP,
  SIGNUP_WINDOW_MS,
  validateSignup,
  verifyPassword,
} from './auth';
import {
  BOOKMARKS_MAX,
  cleanNotes,
  cleanTitle,
  escapeLike,
  normalizeTags,
  parseHttpUrl,
} from './bookmarks';

export interface Env {
  DB: D1Database;
  ENVIRONMENT?: string;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(column?: string): Promise<T | null>;
  run(): Promise<D1Result>;
  all<T = unknown>(): Promise<{ results: T[] }>;
}

interface D1Result {
  meta: { last_row_id: number; changes: number };
}

interface PagesFunctionContext {
  request: Request;
  env: Env;
  params: { route?: string[] };
}

type Status = 'pending' | 'approved' | 'rejected';

interface AuthRow {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string | null;
  status: Status;
  is_admin: number;
  password_hash?: string;
}

type Handler = (
  request: Request,
  env: Env,
  params: Record<string, string>,
  user: AuthRow | null,
) => Promise<Response>;

const routes: Record<string, Record<string, Handler>> = {
  'auth/login': { POST: handleLogin },
  'auth/logout': { POST: handleLogout },
  'auth/signup': { POST: handleSignup },
  'auth/check': { GET: handleAuthCheck },
  meta: { GET: handleMeta },
  bookmarks: { GET: handleListBookmarks, POST: handleCreateBookmark },
  'bookmarks/:id': { PATCH: handleUpdateBookmark, DELETE: handleDeleteBookmark },
  tags: { GET: handleListTags },
  'admin/users': { GET: handleAdminListUsers },
  'admin/users/:id/approve': { POST: handleAdminApprove },
  'admin/users/:id/reject': { POST: handleAdminReject },
};

const AUTH_PUBLIC = new Set(['auth/login', 'auth/logout', 'auth/signup', 'auth/check', 'meta']);
const PENDING_OK = new Set(['auth/logout', 'auth/check', 'meta']);

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  const { request, env, params } = context;
  const method = request.method;
  const routePath = params.route?.join('/') || '';

  for (const [pattern, handlers] of Object.entries(routes)) {
    const match = matchRoute(pattern, routePath);
    if (match && handlers[method]) {
      for (const value of Object.values(match.params)) {
        if (parseId(value) === null) return json({ success: false, error: 'Not found' }, 404);
      }

      const user = await getSessionUser(request, env);
      const isPublic = AUTH_PUBLIC.has(pattern);

      if (pattern.startsWith('admin/')) {
        // Don't reveal that the admin surface exists to anyone who is not an approved admin.
        if (!user || !user.is_admin || user.status !== 'approved') {
          return json({ success: false, error: 'Not found' }, 404);
        }
      } else if (!isPublic) {
        if (!user) return json({ success: false, error: 'Unauthorized' }, 401);
        if (user.status !== 'approved') {
          return json({ success: false, error: 'Account is not approved' }, 403);
        }
      }

      try {
        return await handlers[method](request, env, match.params, user);
      } catch (error) {
        console.error('API Error:', error);
        return json({ success: false, error: 'Internal server error' }, 500);
      }
    }
  }

  return json({ success: false, error: 'Not found' }, 404);
}

function matchRoute(pattern: string, path: string): { params: Record<string, string> } | null {
  const patternParts = pattern.split('/');
  const pathParts = path.split('/');
  if (patternParts.length !== pathParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i].startsWith(':')) {
      params[patternParts[i].slice(1)] = pathParts[i];
    } else if (patternParts[i] !== pathParts[i]) {
      return null;
    }
  }
  return { params };
}

async function readJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function badRequest(error: string): Response {
  return json({ success: false, error }, 400);
}

function requireJson(request: Request): Response | null {
  const ct = request.headers.get('content-type') ?? '';
  return /^application\/json\s*(;|$)/i.test(ct)
    ? null
    : json({ success: false, error: 'Content-Type must be application/json' }, 415);
}

const tooMany = () =>
  json({ success: false, error: 'Too many attempts. Please wait a few minutes and try again.' }, 429);

async function getSessionUser(request: Request, env: Env): Promise<AuthRow | null> {
  const sessionId = sessionCookieId(request.headers.get('cookie'));
  if (!sessionId) return null;
  const session = await env.DB.prepare('SELECT user_id, expires_at FROM sessions WHERE id = ?')
    .bind(sessionId)
    .first<{ user_id: number; expires_at: string }>();
  if (!session) return null;
  if (new Date(session.expires_at) < new Date()) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
    return null;
  }
  const user = await env.DB.prepare(
    'SELECT id, username, first_name, last_name, email, status, is_admin FROM users WHERE id = ?',
  )
    .bind(session.user_id)
    .first<AuthRow>();
  return user ?? null;
}

function setSessionCookie(sessionId: string, maxAge: number, request: Request): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `session=${sessionId}; Path=/; HttpOnly; SameSite=Strict${secure}; Max-Age=${maxAge}`;
}

/** What the browser may know about the signed-in account. Email is only included for the user themselves. */
function publicUser(user: AuthRow, { includeEmail } = { includeEmail: false }) {
  return {
    id: user.id,
    username: user.username,
    first_name: user.first_name,
    last_name: user.last_name,
    display_name: displayName(user),
    status: user.status,
    is_admin: user.is_admin === 1,
    ...(includeEmail ? { email: user.email } : {}),
  };
}

function signedIn(user: AuthRow, sessionId: string, request: Request): Response {
  return new Response(JSON.stringify({ success: true, data: { user: publicUser(user, { includeEmail: true }) } }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': setSessionCookie(sessionId, 30 * 24 * 60 * 60, request),
    },
  });
}

async function startSession(env: Env, user: AuthRow, request: Request): Promise<Response> {
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(sessionId, user.id, expiresAt).run();
  return signedIn(user, sessionId, request);
}

const USER_COLS = 'id, username, first_name, last_name, email, status, is_admin, password_hash';

async function findUserByLogin(env: Env, login: string): Promise<(AuthRow & { password_hash: string }) | null> {
  if (login.includes('@')) {
    return env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE lower(email) = ?`).bind(login).first<AuthRow & { password_hash: string }>();
  }
  return env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE username = ?`).bind(login).first<AuthRow & { password_hash: string }>();
}

/**
 * POST { username?, email?, password }. `username` may be an email or a username (the login form's
 * "Email or username" field). Failed attempts are throttled per IP and per identifier.
 */
async function handleLogin(request: Request, env: Env): Promise<Response> {
  const notJson = requireJson(request);
  if (notJson) return notJson;
  let body: { username?: unknown; email?: unknown; password?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ success: false, error: 'Invalid request' }, 400);
  }
  const password = body.password;
  if (typeof password !== 'string' || !password || password.length > PASSWORD_MAX) {
    return json({ success: false, error: 'Invalid email, username or password' }, 401);
  }
  const login =
    normalizeUsername(typeof body.username === 'string' ? body.username : null) ??
    cleanEmail(typeof body.email === 'string' ? body.email : null);
  if (!login) {
    return json({ success: false, error: 'Invalid email, username or password' }, 401);
  }

  const ipKey = `login:ip:${clientIp(request)}`;
  const userKey = `login:user:${login}`;
  const recorded = [await recordAttempt(env.DB, ipKey), await recordAttempt(env.DB, userKey)];
  if ((await countAttempts(env.DB, ipKey, LOGIN_WINDOW_MS)) > LOGIN_MAX_FAILS_PER_IP) return tooMany();
  if ((await countAttempts(env.DB, userKey, LOGIN_WINDOW_MS)) > LOGIN_MAX_FAILS_PER_USER) return tooMany();

  const fail = () => json({ success: false, error: 'Invalid email, username or password' }, 401);
  const user = await findUserByLogin(env, login);
  if (!user || !(await verifyPassword(password, user.password_hash))) return fail();

  if (user.status === 'rejected') {
    // Do not issue a session. The message is intentional and distinct from a wrong password.
    await clearAttempts(env.DB, recorded);
    return json(
      {
        success: false,
        error: 'Your account request was not approved. Contact an admin if you think this is a mistake.',
        code: 'rejected',
      },
      403,
    );
  }

  await clearAttempts(env.DB, recorded);
  return startSession(env, user, request);
}

/**
 * POST { first_name, last_name, email, username, password }. Public sign-up. New accounts are
 * pending and cannot use the app until an admin approves them. A session is issued so the
 * pending screen survives a refresh. id / is_admin / status in the body are ignored.
 *
 * Known and accepted: "taken" / "already registered" answers reveal which usernames and emails
 * exist. Without email verification that cannot be avoided; it is capped at 5 sign-ups per IP
 * per hour, and email is never returned by a non-self, non-admin endpoint.
 */
async function handleSignup(request: Request, env: Env): Promise<Response> {
  const notJson = requireJson(request);
  if (notJson) return notJson;
  const body = await readJsonBody<{
    username?: unknown;
    password?: unknown;
    first_name?: unknown;
    last_name?: unknown;
    email?: unknown;
  }>(request);
  if (!body) return badRequest('Invalid JSON body');

  if (typeof body.username === 'string' && /[^\x00-\x7f]/.test(body.username)) {
    return badRequest('Username may only use letters, numbers, dot, dash and underscore');
  }
  const username = normalizeUsername(body.username);
  const firstName = cleanName(body.first_name);
  const lastName = cleanName(body.last_name);
  const email = cleanEmail(body.email);
  const problem = validateSignup(username, body.password, { firstName, lastName, email });
  if (problem) return badRequest(problem);

  const ipKey = `signup:ip:${clientIp(request)}`;
  await recordAttempt(env.DB, ipKey);
  if ((await countAttempts(env.DB, ipKey, SIGNUP_WINDOW_MS)) > SIGNUP_MAX_PER_IP) return tooMany();

  const ownerRow = await env.DB.prepare('SELECT 1 AS o FROM users WHERE id = ?').bind(OWNER_USER_ID).first();
  if (!ownerRow) return json({ success: false, error: 'Sign-up is not available yet' }, 503);

  const emailTaken = () =>
    json({ success: false, error: 'An account with that email already exists. Sign in, or use a different email.' }, 409);
  const taken = await env.DB.prepare('SELECT 1 AS t FROM users WHERE username = ?').bind(username).first();
  if (taken) return json({ success: false, error: 'That username is taken' }, 409);
  const emailRow = await env.DB.prepare('SELECT 1 AS t FROM users WHERE lower(email) = ?').bind(email).first();
  if (emailRow) return emailTaken();

  const hash = await hashPassword(body.password as string);
  try {
    await env.DB.prepare(
      'INSERT INTO users (username, password_hash, first_name, last_name, email, status, is_admin) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(username, hash, firstName, lastName, email, 'pending', 0)
      .run();
  } catch (err) {
    const msg = String((err as Error)?.message ?? err);
    if (/email/i.test(msg)) return emailTaken();
    return json({ success: false, error: 'That username is taken' }, 409);
  }
  const user = await env.DB.prepare(
    'SELECT id, username, first_name, last_name, email, status, is_admin FROM users WHERE username = ?',
  )
    .bind(username)
    .first<AuthRow>();
  if (!user || user.id === OWNER_USER_ID) return json({ success: false, error: 'Sign-up failed' }, 500);
  return startSession(env, user, request);
}

async function handleLogout(request: Request, env: Env): Promise<Response> {
  const sessionId = sessionCookieId(request.headers.get('cookie'));
  if (sessionId) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
  }
  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': setSessionCookie('', 0, request),
    },
  });
}

async function handleMeta(_request: Request, env: Env): Promise<Response> {
  let role: string | null = null;
  try {
    const row = await env.DB.prepare("SELECT value FROM db_meta WHERE key = 'role'").first<{ value: string }>();
    role = row?.value ?? null;
  } catch {
    role = null;
  }
  return json({ success: true, data: { environment: env.ENVIRONMENT ?? null, db_role: role } });
}

async function handleAuthCheck(request: Request, env: Env): Promise<Response> {
  const user = await getSessionUser(request, env);
  if (!user) return json({ success: true, data: { authenticated: false } });
  return json({ success: true, data: { authenticated: true, user: publicUser(user, { includeEmail: true }) } });
}

// ---- bookmarks ----------------------------------------------------------------------------------------------------

interface BookmarkRow {
  id: number;
  user_id: number;
  url: string;
  title: string;
  notes: string;
  host: string;
  created_at: string;
  updated_at: string;
  tags?: string | null;
}

function presentBookmark(row: BookmarkRow) {
  const tags = (row.tags ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    notes: row.notes,
    host: row.host,
    tags,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function loadBookmark(env: Env, id: number, userId: number): Promise<BookmarkRow | null> {
  return env.DB.prepare(
    `SELECT b.id, b.user_id, b.url, b.title, b.notes, b.host, b.created_at, b.updated_at,
            GROUP_CONCAT(t.tag) AS tags
     FROM bookmarks b
     LEFT JOIN bookmark_tags t ON t.bookmark_id = b.id
     WHERE b.id = ? AND b.user_id = ?
     GROUP BY b.id`,
  )
    .bind(id, userId)
    .first<BookmarkRow>();
}

async function replaceTags(env: Env, bookmarkId: number, tags: string[]): Promise<void> {
  await env.DB.prepare('DELETE FROM bookmark_tags WHERE bookmark_id = ?').bind(bookmarkId).run();
  for (const tag of tags) {
    await env.DB.prepare('INSERT INTO bookmark_tags (bookmark_id, tag) VALUES (?, ?)').bind(bookmarkId, tag).run();
  }
}

async function handleListBookmarks(request: Request, env: Env, _params: Record<string, string>, user: AuthRow | null): Promise<Response> {
  const userId = user!.id;
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') ?? '').trim();
  const tag = (url.searchParams.get('tag') ?? '').trim().toLowerCase();

  let sql = `SELECT b.id, b.user_id, b.url, b.title, b.notes, b.host, b.created_at, b.updated_at,
                    GROUP_CONCAT(t.tag) AS tags
             FROM bookmarks b
             LEFT JOIN bookmark_tags t ON t.bookmark_id = b.id
             WHERE b.user_id = ?`;
  const binds: unknown[] = [userId];

  if (tag) {
    sql += ` AND b.id IN (SELECT bookmark_id FROM bookmark_tags WHERE tag = ? AND bookmark_id IN (SELECT id FROM bookmarks WHERE user_id = ?))`;
    binds.push(tag, userId);
  }
  if (q) {
    const like = `%${escapeLike(q)}%`;
    sql += ` AND (
      b.title LIKE ? ESCAPE '\\' OR
      b.url LIKE ? ESCAPE '\\' OR
      b.notes LIKE ? ESCAPE '\\' OR
      b.id IN (SELECT bookmark_id FROM bookmark_tags WHERE tag LIKE ? ESCAPE '\\' AND bookmark_id IN (SELECT id FROM bookmarks WHERE user_id = ?))
    )`;
    binds.push(like, like, like, like, userId);
  }
  sql += ' GROUP BY b.id ORDER BY b.updated_at DESC, b.id DESC';

  const rows = (await env.DB.prepare(sql).bind(...binds).all<BookmarkRow>()).results;
  return json({ success: true, data: { bookmarks: rows.map(presentBookmark) } });
}

async function handleCreateBookmark(request: Request, env: Env, _params: Record<string, string>, user: AuthRow | null): Promise<Response> {
  const notJson = requireJson(request);
  if (notJson) return notJson;
  const body = await readJsonBody<{ url?: unknown; title?: unknown; notes?: unknown; tags?: unknown }>(request);
  if (!body) return badRequest('Invalid JSON body');

  const parsed = parseHttpUrl(body.url);
  if (!parsed) return badRequest('Enter a valid http(s) URL');
  const title = cleanTitle(body.title);
  if (!title) return badRequest('Title is required and must be at most 200 characters');
  const notes = cleanNotes(body.notes);
  if (notes == null) return badRequest('Notes must be at most 2000 characters');
  const tags = normalizeTags(body.tags);
  if (!tags) return badRequest('Tags must be short labels (letters, numbers, plus, hash, dot, dash) and at most 12');

  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM bookmarks WHERE user_id = ?')
    .bind(user!.id)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= BOOKMARKS_MAX) {
    return json({ success: false, error: `You can save at most ${BOOKMARKS_MAX} bookmarks` }, 400);
  }

  const now = new Date().toISOString();
  const ins = await env.DB.prepare(
    'INSERT INTO bookmarks (user_id, url, title, notes, host, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(user!.id, parsed.url, title, notes, parsed.host, now, now)
    .run();
  const id = ins.meta.last_row_id;
  await replaceTags(env, id, tags);
  const row = await loadBookmark(env, id, user!.id);
  return json({ success: true, data: presentBookmark(row!) }, 201);
}

async function handleUpdateBookmark(request: Request, env: Env, params: Record<string, string>, user: AuthRow | null): Promise<Response> {
  const notJson = requireJson(request);
  if (notJson) return notJson;
  const id = parseId(params.id)!;
  const existing = await env.DB.prepare('SELECT id FROM bookmarks WHERE id = ? AND user_id = ?').bind(id, user!.id).first();
  if (!existing) return json({ success: false, error: 'Not found' }, 404);

  const body = await readJsonBody<{ url?: unknown; title?: unknown; notes?: unknown; tags?: unknown }>(request);
  if (!body) return badRequest('Invalid JSON body');

  const updates: string[] = [];
  const binds: unknown[] = [];
  if (body.url !== undefined) {
    const parsed = parseHttpUrl(body.url);
    if (!parsed) return badRequest('Enter a valid http(s) URL');
    updates.push('url = ?', 'host = ?');
    binds.push(parsed.url, parsed.host);
  }
  if (body.title !== undefined) {
    const title = cleanTitle(body.title);
    if (!title) return badRequest('Title is required and must be at most 200 characters');
    updates.push('title = ?');
    binds.push(title);
  }
  if (body.notes !== undefined) {
    const notes = cleanNotes(body.notes);
    if (notes == null) return badRequest('Notes must be at most 2000 characters');
    updates.push('notes = ?');
    binds.push(notes);
  }
  if (body.tags !== undefined) {
    const tags = normalizeTags(body.tags);
    if (!tags) return badRequest('Tags must be short labels (letters, numbers, plus, hash, dot, dash) and at most 12');
    await replaceTags(env, id, tags);
  }
  updates.push("updated_at = ?");
  binds.push(new Date().toISOString());
  binds.push(id, user!.id);
  await env.DB.prepare(`UPDATE bookmarks SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).bind(...binds).run();
  const row = await loadBookmark(env, id, user!.id);
  return json({ success: true, data: presentBookmark(row!) });
}

async function handleDeleteBookmark(_request: Request, env: Env, params: Record<string, string>, user: AuthRow | null): Promise<Response> {
  const id = parseId(params.id)!;
  await env.DB.prepare('DELETE FROM bookmark_tags WHERE bookmark_id IN (SELECT id FROM bookmarks WHERE id = ? AND user_id = ?)')
    .bind(id, user!.id)
    .run();
  const res = await env.DB.prepare('DELETE FROM bookmarks WHERE id = ? AND user_id = ?').bind(id, user!.id).run();
  if (!res.meta.changes) return json({ success: false, error: 'Not found' }, 404);
  return json({ success: true });
}

async function handleListTags(_request: Request, env: Env, _params: Record<string, string>, user: AuthRow | null): Promise<Response> {
  const rows = (
    await env.DB.prepare(
      `SELECT t.tag AS tag, COUNT(*) AS n
       FROM bookmark_tags t
       JOIN bookmarks b ON b.id = t.bookmark_id
       WHERE b.user_id = ?
       GROUP BY t.tag
       ORDER BY t.tag`,
    )
      .bind(user!.id)
      .all<{ tag: string; n: number }>()
  ).results;
  return json({ success: true, data: { tags: rows } });
}

// ---- admin --------------------------------------------------------------------------------------------------------

interface AdminUserRow {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string | null;
  status: Status;
  is_admin: number;
  created_at: string;
}

function presentAdminUser(row: AdminUserRow) {
  return {
    id: row.id,
    username: row.username,
    first_name: row.first_name,
    last_name: row.last_name,
    email: row.email,
    status: row.status,
    is_admin: row.is_admin === 1,
    created_at: row.created_at,
  };
}

async function countsByStatus(env: Env) {
  const rows = (
    await env.DB.prepare('SELECT status, COUNT(*) AS n FROM users GROUP BY status').all<{ status: Status; n: number }>()
  ).results;
  const counts = { pending: 0, approved: 0, rejected: 0 };
  for (const r of rows) counts[r.status] = r.n;
  return counts;
}

async function handleAdminListUsers(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const status = (url.searchParams.get('status') ?? 'pending') as Status;
  if (!['pending', 'approved', 'rejected'].includes(status)) return badRequest('status must be pending, approved or rejected');
  const rows = (
    await env.DB.prepare(
      `SELECT id, username, first_name, last_name, email, status, is_admin, created_at
       FROM users WHERE status = ? ORDER BY created_at DESC, id DESC`,
    )
      .bind(status)
      .all<AdminUserRow>()
  ).results;
  return json({ success: true, data: { users: rows.map(presentAdminUser), counts: await countsByStatus(env) } });
}

async function loadAdminUser(env: Env, id: number): Promise<AdminUserRow | null> {
  return env.DB.prepare(
    'SELECT id, username, first_name, last_name, email, status, is_admin, created_at FROM users WHERE id = ?',
  )
    .bind(id)
    .first<AdminUserRow>();
}

async function handleAdminApprove(_request: Request, env: Env, params: Record<string, string>, admin: AuthRow | null): Promise<Response> {
  const id = parseId(params.id)!;
  const target = await loadAdminUser(env, id);
  if (!target) return json({ success: false, error: 'Not found' }, 404);
  const now = new Date().toISOString();
  await env.DB.prepare('UPDATE users SET status = ?, decided_at = ?, decided_by = ? WHERE id = ?')
    .bind('approved', now, admin!.id, id)
    .run();
  // Force a fresh login after approval, as the pending screen tells them to do.
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
  const row = await loadAdminUser(env, id);
  return json({ success: true, data: presentAdminUser(row!), counts: await countsByStatus(env) });
}

async function handleAdminReject(_request: Request, env: Env, params: Record<string, string>, admin: AuthRow | null): Promise<Response> {
  const id = parseId(params.id)!;
  const target = await loadAdminUser(env, id);
  if (!target) return json({ success: false, error: 'Not found' }, 404);
  if (target.is_admin) return json({ success: false, error: 'An admin account cannot be rejected' }, 403);
  const now = new Date().toISOString();
  await env.DB.prepare('UPDATE users SET status = ?, decided_at = ?, decided_by = ? WHERE id = ?')
    .bind('rejected', now, admin!.id, id)
    .run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
  const row = await loadAdminUser(env, id);
  return json({ success: true, data: presentAdminUser(row!), counts: await countsByStatus(env) });
}

// Silence unused (kept for a possible later "pending routes only" allow-list).
void PENDING_OK;
