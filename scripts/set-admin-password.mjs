#!/usr/bin/env node
/**
 * Set (or rotate) the jmandava admin password hash on a Marks D1 database.
 * Reads the plaintext ONLY from ~/marks-admin-password.txt (mode 600). Never prints it.
 *
 *   node scripts/set-admin-password.mjs --db marks-db
 *   node scripts/set-admin-password.mjs --db marks-db --remote
 *   node scripts/set-admin-password.mjs --db marks-db-preview --remote
 *
 * Defaults to the local D1. Pass --remote explicitly to target Cloudflare.
 * Refuses to run against any database that is not a marks-db*.
 */
import { readFileSync, writeFileSync, unlinkSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ALLOWED = new Set(['marks-db', 'marks-db-preview']);
const argI = process.argv.indexOf('--db');
const db = argI >= 0 ? process.argv[argI + 1] : '';
const hasRemote = process.argv.includes('--remote');
const hasLocal = process.argv.includes('--local');
if (hasRemote && hasLocal) {
  console.error('Pass only one of --local or --remote.');
  process.exit(1);
}
const remote = hasRemote;

if (!ALLOWED.has(db)) {
  console.error('Usage: node scripts/set-admin-password.mjs --db marks-db|marks-db-preview [--local|--remote]');
  console.error('Defaults to local D1. Pass --remote to update a Cloudflare database.');
  console.error('Refusing to run: database name must be marks-db or marks-db-preview.');
  process.exit(1);
}

const pwPath = join(homedir(), 'marks-admin-password.txt');
if (!existsSync(pwPath)) {
  console.error('Missing ~/marks-admin-password.txt. Create it (chmod 600) first.');
  process.exit(1);
}

const pw = readFileSync(pwPath, 'utf8').trim();
if (pw.length < 16) {
  console.error('Password file is missing or too short.');
  process.exit(1);
}

const it = 100000;
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, key, 256));
const b64 = (b) => Buffer.from(b).toString('base64');
const hash = `pbkdf2$sha256$${it}$${b64(salt)}$${b64(bits)}`;

const sql = `UPDATE users SET password_hash = '${hash}' WHERE id = 1 AND username = 'jmandava';
SELECT id, username, first_name, status, is_admin FROM users WHERE id = 1;`;

const tmp = join(tmpdir(), `marks-set-admin-${randomBytes(8).toString('hex')}.sql`);
writeFileSync(tmp, sql, { mode: 0o600 });
chmodSync(tmp, 0o600);

const args = ['d1', 'execute', db, ...(remote ? ['--remote'] : ['--local']), `--file=${tmp}`];
const r = spawnSync('npx', ['wrangler', ...args], { stdio: 'inherit', shell: false });
try { unlinkSync(tmp); } catch { /* ignore */ }
if (r.status !== 0) process.exit(r.status ?? 1);
console.log(`Updated jmandava password hash on ${db}${remote ? ' (remote)' : ' (local)'}.`);
