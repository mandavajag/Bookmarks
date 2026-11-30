# Marks operations

Cloudflare Pages project: `marks-jag`. Databases: `marks-db` (production) and `marks-db-preview` (throwaway). Account: Jag's Cloudflare account. This app must never be bound to `workout-db`, `workout-db-preview`, `kitchen-db`, or `cooking_recipes`.

## Migrations

Apply by hand with `--file`. Do not use `d1 migrations apply` unless you are starting a brand-new Marks database and understand it will record a `d1_migrations` table.

```bash
# Production (schema + the Jag admin row only)
npx wrangler d1 execute marks-db --remote --file=migrations/0001_initial.sql
node scripts/set-admin-password.mjs --db marks-db --remote

# Preview (schema + demo users / bookmarks). NEVER run 0002 against marks-db.
npx wrangler d1 execute marks-db-preview --remote --file=migrations/0001_initial.sql
npx wrangler d1 execute marks-db-preview --remote --file=migrations/0002_preview_seed.sql
node scripts/set-admin-password.mjs --db marks-db-preview --remote
```

`0001` inserts Jag (`jmandava`, first name Jag, last name Mandava, admin, approved) with a placeholder password hash. `set-admin-password.mjs` defaults to the local D1 and requires an explicit `--remote` to update a Cloudflare database. It reads `~/marks-admin-password.txt` (mode 600) on the Mac, hashes it with PBKDF2-SHA256 (100k, per-user salt), and updates id 1. The plaintext password is never committed, logged, or printed.

## Preview safety

`GET /api/meta` returns `{ environment, db_role }`. Production has `db_role=production`. Preview (after 0002) has `db_role=preview`. The IDOR script (`scripts/idor-approval.mjs`) refuses to run unless the target is localhost or `db_role=preview`.

## Rollback

- Rolling the Pages project back to a previous deployment does not change D1.
- `0001` / `0002` are additive for a new app. Never drop the `users`, `sessions`, or `bookmarks` tables to "roll back" — restore from a D1 backup if you must.
- To disable a compromised admin password, write a new password to `~/marks-admin-password.txt` (chmod 600) and re-run `set-admin-password.mjs` against the affected database. Then delete existing sessions: `DELETE FROM sessions WHERE user_id = 1;`.
- Rejected and pending accounts cannot reach `/api/bookmarks` or `/api/admin/*` even if they hold an old cookie (the gate checks `status` on every request). Reject and approve both delete that user's sessions.

## Auth notes

- Passwords: PBKDF2-SHA256, 100,000 iterations, per-user salt.
- Session cookie: `session=…; Path=/; HttpOnly; SameSite=Strict; Secure` (Secure only on https).
- Login and sign-up accept JSON only (415 otherwise) and are throttled (record-then-count).
- Ids are parsed with a single strict `parseId` (`^[1-9]\d*$`). Anything else is 404.
- Sign-up ignores `id`, `is_admin`, and `status` in the body. New accounts are always `pending` and `is_admin=0`.
- Known limitation: a 409 on a taken email or username is an enumeration channel. It is rate-limited (5 sign-ups per IP per hour). Emails are only returned to the signed-in user themselves and to admins reviewing sign-ups.
