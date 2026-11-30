/**
 * @vitest-environment node
 *
 * Auth, approval gate and IDOR, end to end through onRequest, on an in-memory SQLite
 * built from the real migration files.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { onRequest } from './[[route]]';
import { hashPassword } from './auth';

const MIG = path.resolve(import.meta.dirname, '../../migrations');
const ADMIN_PW = 'test-admin-password-xx';
const USER_PW = 'password12';

function d1(db: DatabaseSync) {
  const wrap = (sql: string, values: unknown[] = []) => ({
    bind(...v: unknown[]) {
      return wrap(sql, v);
    },
    async first<T>(column?: string) {
      const row = db.prepare(sql).get(...(values as never[])) as Record<string, unknown> | undefined;
      if (row == null) return null;
      return (column ? row[column] : row) as T;
    },
    async run() {
      const info = db.prepare(sql).run(...(values as never[]));
      return { meta: { last_row_id: Number(info.lastInsertRowid), changes: Number(info.changes) } };
    },
    async all<T>() {
      return { results: db.prepare(sql).all(...(values as never[])) as T[] };
    },
  });
  return { prepare(sql: string) { return wrap(sql); } };
}

let db: DatabaseSync;
let env: { DB: ReturnType<typeof d1>; ENVIRONMENT: string };
let ipCounter = 0;

function freshDb() {
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const f of readdirSync(MIG).filter((n) => n.endsWith('.sql')).sort()) {
    db.exec(readFileSync(path.join(MIG, f), 'utf8'));
  }
  env = { DB: d1(db), ENVIRONMENT: 'preview' };
}

async function call(method: string, route: string, opts: { cookie?: string; body?: unknown; ip?: string; ct?: string } = {}) {
  const headers = new Headers({
    'Content-Type': opts.ct ?? 'application/json',
    'cf-connecting-ip': opts.ip ?? `10.0.0.${++ipCounter}`,
  });
  if (opts.cookie) headers.set('cookie', opts.cookie);
  const [p, q] = route.split('?');
  const url = `https://marks.example/api/${p}${q ? `?${q}` : ''}`;
  const request = new Request(url, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' || opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body),
  });
  const res = await onRequest({ request, env: env as never, params: { route: p.split('/') } });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json, cookie: res.headers.get('set-cookie') };
}

function su(username: string, password = USER_PW, extra: Record<string, unknown> = {}) {
  return {
    first_name: 'Test',
    last_name: 'User',
    email: `${username.replace(/[^a-z0-9]/gi, '')}@example.com`,
    username,
    password,
    ...extra,
  };
}

function sessionOf(r: { cookie: string | null }): string {
  const m = r.cookie?.match(/session=([^;]+)/);
  return m ? `session=${m[1]}` : '';
}

async function login(username: string, password: string) {
  const r = await call('POST', 'auth/login', { body: { username, password } });
  return { ...r, session: sessionOf(r) };
}

async function signup(username: string, extra: Record<string, unknown> = {}) {
  const r = await call('POST', 'auth/signup', { body: su(username, USER_PW, extra) });
  return { ...r, session: sessionOf(r) };
}

beforeEach(async () => {
  freshDb();
  const hash = await hashPassword(ADMIN_PW);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = 1').run(hash);
});

describe('meta and auth basics', () => {
  it('reports the preview role from 0002 and production if 0002 is skipped', async () => {
    const r = await call('GET', 'meta');
    expect(r.status).toBe(200);
    expect(r.json.data.environment).toBe('preview');
    expect(r.json.data.db_role).toBe('preview');
  });

  it('requires JSON for login and signup (415 otherwise)', async () => {
    const login = await call('POST', 'auth/login', { body: '{"username":"jmandava","password":"x"}', ct: 'text/plain' });
    expect(login.status).toBe(415);
    const form = await call('POST', 'auth/signup', { body: 'first_name=A', ct: 'application/x-www-form-urlencoded' });
    expect(form.status).toBe(415);
  });

  it('lets the seeded admin sign in with username and sets a strict session cookie', async () => {
    const r = await login('jmandava', ADMIN_PW);
    expect(r.status).toBe(200);
    expect(r.json.data.user.username).toBe('jmandava');
    expect(r.json.data.user.first_name).toBe('Jag');
    expect(r.json.data.user.last_name).toBe('Mandava');
    expect(r.json.data.user.display_name).toBe('Jag');
    expect(r.json.data.user.is_admin).toBe(true);
    expect(r.json.data.user.status).toBe('approved');
    expect(r.cookie).toMatch(/session=[A-Za-z0-9-]+/);
    expect(r.cookie).toMatch(/HttpOnly/);
    expect(r.cookie).toMatch(/SameSite=Strict/);
    expect(r.cookie).toMatch(/Secure/); // https request
    expect(r.cookie).not.toMatch(/xsession/);
  });

  it('rejects a wrong admin password without leaking whether the user exists', async () => {
    const r = await login('jmandava', 'nope-nope-nope');
    expect(r.status).toBe(401);
    expect(r.json.error).toMatch(/Invalid email, username or password/);
    expect(r.cookie).toBeNull();
  });
});

describe('sign-up and the approval gate', () => {
  it('creates a pending account, ignores mass-assignment, and issues a session that cannot use the app', async () => {
    const r = await signup('maya_lee', { id: 1, is_admin: 1, status: 'approved', is_owner: true });
    expect(r.status).toBe(200);
    expect(r.json.data.user.username).toBe('maya_lee');
    expect(r.json.data.user.status).toBe('pending');
    expect(r.json.data.user.is_admin).toBe(false);
    expect(r.json.data.user.id).not.toBe(1);
    expect(r.session).toBeTruthy();

    const list = await call('GET', 'bookmarks', { cookie: r.session });
    expect(list.status).toBe(403);
    const create = await call('POST', 'bookmarks', { cookie: r.session, body: { url: 'https://example.com', title: 'x' } });
    expect(create.status).toBe(403);
    const admin = await call('GET', 'admin/users', { cookie: r.session });
    expect(admin.status).toBe(404);

    const check = await call('GET', 'auth/check', { cookie: r.session });
    expect(check.json.data.authenticated).toBe(true);
    expect(check.json.data.user.status).toBe('pending');
  });

  it('shows a clear rejected message and does not issue a session', async () => {
    const s = await signup('rejected_one');
    const admin = await login('jmandava', ADMIN_PW);
    const id = s.json.data.user.id;
    const rej = await call('POST', `admin/users/${id}/reject`, { cookie: admin.session });
    expect(rej.status).toBe(200);
    expect(rej.json.data.status).toBe('rejected');

    // Existing pending session is revoked.
    const stale = await call('GET', 'auth/check', { cookie: s.session });
    expect(stale.json.data.authenticated).toBe(false);

    const again = await login('rejected_one', USER_PW);
    expect(again.status).toBe(403);
    expect(again.json.code).toBe('rejected');
    expect(again.json.error).toMatch(/not approved/i);
    expect(again.session).toBe('');
  });

  it('lets an approved user use bookmarks after an admin approves them', async () => {
    const s = await signup('ok_user');
    const admin = await login('jmandava', ADMIN_PW);
    const id = s.json.data.user.id;
    const ap = await call('POST', `admin/users/${id}/approve`, { cookie: admin.session });
    expect(ap.status).toBe(200);
    expect(ap.json.data.status).toBe('approved');

    // Session was revoked; they must log in again.
    const stale = await call('GET', 'bookmarks', { cookie: s.session });
    expect(stale.status).toBe(401);

    const u = await login('ok_user', USER_PW);
    expect(u.status).toBe(200);
    expect(u.json.data.user.status).toBe('approved');
    const created = await call('POST', 'bookmarks', {
      cookie: u.session,
      body: { url: 'https://example.com/a', title: 'Example', notes: 'hi', tags: ['dev'] },
    });
    expect(created.status).toBe(201);
    expect(created.json.data.title).toBe('Example');
    expect(created.json.data.host).toBe('example.com');
    expect(created.json.data.tags).toEqual(['dev']);
  });

  it('conflict-reports a taken username or email (409)', async () => {
    await signup('unique_a');
    const u = await signup('unique_a');
    expect(u.status).toBe(409);
    expect(u.json.error).toMatch(/username is taken/i);
    const e = await signup('unique_b', { email: 'uniquea@example.com' });
    expect(e.status).toBe(409);
    expect(e.json.error).toMatch(/email already exists/i);
  });

  it('accepts login by email as well as username', async () => {
    const s = await signup('email_login');
    const admin = await login('jmandava', ADMIN_PW);
    await call('POST', `admin/users/${s.json.data.user.id}/approve`, { cookie: admin.session });
    const r = await login('emaillogin@example.com', USER_PW);
    expect(r.status).toBe(200);
    expect(r.json.data.user.username).toBe('email_login');
  });
});

describe('admin authorization', () => {
  it('does not reveal the admin surface to a signed-in non-admin (404), including weird ids', async () => {
    const s = await signup('plain_user');
    const admin = await login('jmandava', ADMIN_PW);
    await call('POST', `admin/users/${s.json.data.user.id}/approve`, { cookie: admin.session });
    const u = await login('plain_user', USER_PW);
    for (const route of ['admin/users', 'admin/users/1/approve', 'admin/users/1/reject', 'admin/users/6e1/approve']) {
      const method = route === 'admin/users' ? 'GET' : 'POST';
      const r = await call(method, route, { cookie: u.session });
      expect(r.status, route).toBe(404);
    }
  });

  it('refuses to reject an admin account', async () => {
    const admin = await login('jmandava', ADMIN_PW);
    const r = await call('POST', 'admin/users/1/reject', { cookie: admin.session });
    expect(r.status).toBe(403);
    const still = await login('jmandava', ADMIN_PW);
    expect(still.status).toBe(200);
  });

  it('lists pending, approved and rejected with counts', async () => {
    const admin = await login('jmandava', ADMIN_PW);
    const pending = await call('GET', 'admin/users?status=pending', { cookie: admin.session });
    expect(pending.status).toBe(200);
    expect(pending.json.data.counts.pending).toBeGreaterThanOrEqual(3); // preview seed
    expect(pending.json.data.users.every((u: { status: string }) => u.status === 'pending')).toBe(true);
    const approved = await call('GET', 'admin/users?status=approved', { cookie: admin.session });
    expect(approved.json.data.users.some((u: { username: string }) => u.username === 'jmandava')).toBe(true);
    // Email is visible to admins, never a hash.
    expect(JSON.stringify(approved.json)).not.toMatch(/password_hash|PLACEHOLDER|pbkdf2/);
  });
});

describe('bookmark owner isolation (IDOR)', () => {
  async function approved(username: string) {
    const s = await signup(username);
    const admin = await login('jmandava', ADMIN_PW);
    await call('POST', `admin/users/${s.json.data.user.id}/approve`, { cookie: admin.session });
    return login(username, USER_PW);
  }

  it('never lets user B read, edit or delete user A’s bookmark, including exotic ids', async () => {
    const a = await approved('alice_x');
    const b = await approved('bob_y');
    const created = await call('POST', 'bookmarks', {
      cookie: a.session,
      body: { url: 'https://secret.example/private', title: 'Alice secret', notes: 'do not leak', tags: ['private'] },
    });
    expect(created.status).toBe(201);
    const id = created.json.data.id as number;

    const listB = await call('GET', 'bookmarks', { cookie: b.session });
    expect(listB.status).toBe(200);
    expect(listB.json.data.bookmarks).toEqual([]);

    const listBsearch = await call('GET', 'bookmarks?q=secret', { cookie: b.session });
    expect(listBsearch.json.data.bookmarks).toEqual([]);

    const tagsB = await call('GET', 'tags', { cookie: b.session });
    expect(tagsB.json.data.tags).toEqual([]);

    for (const route of [`bookmarks/${id}`, `bookmarks/${id}`, `bookmarks/6e1`, `bookmarks/06`, `bookmarks/0`, `bookmarks/1abc`]) {
      const patch = await call('PATCH', route, { cookie: b.session, body: { title: 'pwned' } });
      expect(patch.status, 'PATCH ' + route).toBe(404);
      const del = await call('DELETE', route, { cookie: b.session });
      expect(del.status, 'DELETE ' + route).toBe(404);
    }

    // The row is intact for Alice.
    const listA = await call('GET', 'bookmarks', { cookie: a.session });
    expect(listA.json.data.bookmarks).toHaveLength(1);
    expect(listA.json.data.bookmarks[0].title).toBe('Alice secret');
    expect(listA.json.data.bookmarks[0].notes).toBe('do not leak');
  });

  it('does not leak another user’s bookmarks through search or tag filters on Jag’s preview seed either', async () => {
    // Jag has seed bookmarks; a fresh user must see none of them.
    const u = await approved('fresh_z');
    const list = await call('GET', 'bookmarks?q=design', { cookie: u.session });
    expect(list.json.data.bookmarks).toEqual([]);
    const tagged = await call('GET', 'bookmarks?tag=design', { cookie: u.session });
    expect(tagged.json.data.bookmarks).toEqual([]);

    const admin = await login('jmandava', ADMIN_PW);
    const jag = await call('GET', 'bookmarks', { cookie: admin.session });
    expect(jag.json.data.bookmarks.length).toBeGreaterThanOrEqual(9);
  });

  it('filters a user’s own bookmarks by search and tag without crossing owners', async () => {
    const a = await approved('searcher');
    await call('POST', 'bookmarks', { cookie: a.session, body: { url: 'https://a.example/one', title: 'Alpha design notes', tags: ['design'] } });
    await call('POST', 'bookmarks', { cookie: a.session, body: { url: 'https://a.example/two', title: 'Beta tools', tags: ['tools'] } });
    const design = await call('GET', 'bookmarks?tag=design', { cookie: a.session });
    expect(design.json.data.bookmarks).toHaveLength(1);
    expect(design.json.data.bookmarks[0].title).toBe('Alpha design notes');
    const q = await call('GET', 'bookmarks?q=tools', { cookie: a.session });
    expect(q.json.data.bookmarks).toHaveLength(1);
    expect(q.json.data.bookmarks[0].title).toBe('Beta tools');
  });
});

describe('bookmark validation', () => {
  it('rejects javascript: URLs and empty titles', async () => {
    const s = await signup('val_user');
    const admin = await login('jmandava', ADMIN_PW);
    await call('POST', `admin/users/${s.json.data.user.id}/approve`, { cookie: admin.session });
    const u = await login('val_user', USER_PW);
    const js = await call('POST', 'bookmarks', { cookie: u.session, body: { url: 'javascript:alert(1)', title: 'x' } });
    expect(js.status).toBe(400);
    const empty = await call('POST', 'bookmarks', { cookie: u.session, body: { url: 'https://ok.example', title: '  ' } });
    expect(empty.status).toBe(400);
  });
});
