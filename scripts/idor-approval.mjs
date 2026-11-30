#!/usr/bin/env node
/**
 * IDOR + approval-gate checks against a live Marks preview (or local wrangler).
 *
 *   MARKS_URL=https://….pages.dev node scripts/idor-approval.mjs
 *
 * The script REFUSES to run unless GET /api/meta says db_role=preview (or the
 * host is localhost). It never targets production marks-db.
 *
 * To exercise admin routes it reads ~/marks-admin-password.txt if present
 * (and never prints it). If the file is missing, those checks are skipped.
 */
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const base = (process.env.MARKS_URL || 'http://127.0.0.1:8789').replace(/\/$/, '');

function cookie(res) {
  const raw = res.headers.getSetCookie?.() ?? (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
  const m = raw.join(',').match(/session=([A-Za-z0-9-]+)/);
  return m ? `session=${m[1]}` : '';
}

async function call(method, path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  if (opts.cookie) headers.cookie = opts.cookie;
  const res = await fetch(`${base}/api/${path}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json, cookie: cookie(res) };
}

const failures = [];
function check(cond, msg) {
  if (!cond) {
    failures.push(msg);
    console.error('FAIL', msg);
  } else {
    console.log('ok  ', msg);
  }
}

const meta = await call('GET', 'meta');
const role = meta.json?.data?.db_role;
const host = new URL(base).hostname;
const isLocal = host === '127.0.0.1' || host === 'localhost';
if (!isLocal && role !== 'preview') {
  console.error(`Refusing to run: ${base} reports db_role=${role} (need preview, or localhost).`);
  process.exit(2);
}
console.log(`Target ${base}  db_role=${role}  environment=${meta.json?.data?.environment}`);

const stamp = Date.now().toString(36);
const su = (username) => ({
  first_name: 'Probe',
  last_name: 'User',
  email: `${username}@example.com`,
  username,
  password: 'password12',
});

const aName = `ida_${stamp}`;
const bName = `idb_${stamp}`;
const a = await call('POST', 'auth/signup', { body: su(aName) });
const b = await call('POST', 'auth/signup', { body: su(bName) });
check(a.status === 200 && a.json.data.user.status === 'pending', 'signup A is pending');
check(b.status === 200 && b.json.data.user.status === 'pending', 'signup B is pending');
check(!!a.cookie, 'signup A issued a session');

const pendingList = await call('GET', 'bookmarks', { cookie: a.cookie });
check(pendingList.status === 403, 'pending user cannot list bookmarks');
const pendingAdmin = await call('GET', 'admin/users', { cookie: a.cookie });
check(pendingAdmin.status === 404, 'pending user cannot see admin routes');

const notJson = await call('POST', 'auth/login', { body: '{"username":"x","password":"y"}', headers: { 'Content-Type': 'text/plain' } });
check(notJson.status === 415, 'login without JSON is 415');

const pwPath = join(homedir(), 'marks-admin-password.txt');
if (!existsSync(pwPath)) {
  console.log('skip admin/IDOR-after-approve: no ~/marks-admin-password.txt on this machine');
} else {
  const adminPw = readFileSync(pwPath, 'utf8').trim();
  const admin = await call('POST', 'auth/login', { body: { username: 'jmandava', password: adminPw } });
  check(admin.status === 200 && admin.json.data.user.is_admin === true, 'admin login');
  if (admin.status === 200) {
    const apA = await call('POST', `admin/users/${a.json.data.user.id}/approve`, { cookie: admin.cookie });
    const apB = await call('POST', `admin/users/${b.json.data.user.id}/approve`, { cookie: admin.cookie });
    check(apA.status === 200 && apA.json.data.status === 'approved', 'approve A');
    check(apB.status === 200 && apB.json.data.status === 'approved', 'approve B');

    const a2 = await call('POST', 'auth/login', { body: { username: aName, password: 'password12' } });
    const b2 = await call('POST', 'auth/login', { body: { username: bName, password: 'password12' } });
    check(a2.status === 200, 'A can log in after approval');
    check(b2.status === 200, 'B can log in after approval');

    const created = await call('POST', 'bookmarks', {
      cookie: a2.cookie,
      body: { url: 'https://secret.example/private', title: 'A secret', notes: 'do not leak', tags: ['private'] },
    });
    check(created.status === 201, 'A created a bookmark');
    const id = created.json?.data?.id;

    const listB = await call('GET', 'bookmarks', { cookie: b2.cookie });
    check(listB.status === 200 && (listB.json.data.bookmarks || []).length === 0, 'B list does not include A’s bookmark');
    const searchB = await call('GET', 'bookmarks?q=secret', { cookie: b2.cookie });
    check((searchB.json.data.bookmarks || []).length === 0, 'B search does not include A’s bookmark');
    const patchB = await call('PATCH', `bookmarks/${id}`, { cookie: b2.cookie, body: { title: 'pwned' } });
    check(patchB.status === 404, 'B cannot PATCH A’s bookmark');
    const delB = await call('DELETE', `bookmarks/${id}`, { cookie: b2.cookie });
    check(delB.status === 404, 'B cannot DELETE A’s bookmark');
    for (const weird of ['6e1', '06', '0', '1abc']) {
      const r = await call('PATCH', `bookmarks/${weird}`, { cookie: b2.cookie, body: { title: 'x' } });
      check(r.status === 404, `weird id ${weird} is 404`);
    }
    const adminAsB = await call('GET', 'admin/users', { cookie: b2.cookie });
    check(adminAsB.status === 404, 'approved non-admin cannot see admin');

    const stillA = await call('GET', 'bookmarks', { cookie: a2.cookie });
    check((stillA.json.data.bookmarks || []).some((x) => x.title === 'A secret'), 'A’s bookmark is intact');

    const rej = await call('POST', `admin/users/${b.json.data.user.id}/reject`, { cookie: admin.cookie });
    check(rej.status === 200 && rej.json.data.status === 'rejected', 'admin can reject B');
    const b3 = await call('POST', 'auth/login', { body: { username: bName, password: 'password12' } });
    check(b3.status === 403 && b3.json.code === 'rejected', 'rejected login shows a clear message and no session');
    check(!b3.cookie, 'rejected login issues no cookie');
  }
}

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll IDOR / approval-gate checks passed.');
