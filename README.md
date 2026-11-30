# Marks

A small, private bookmark site. Save, tag, and find the links you care about. New accounts stay pending until an admin approves them.

This is the app behind the Cloudflare Pages project `marks-jag`. The repo is [mandavajag/Bookmarks](https://github.com/mandavajag/Bookmarks).

## What it does

- Public sign-up (first name, last name, email, username, password). New accounts cannot use the app until an admin approves them.
- Login with email or username. Pending accounts see a waiting screen; rejected accounts see a clear message and are not signed in.
- An admin approvals page (Pending / Approved / Rejected) with Approve and Reject. Server-enforced; only admins can reach it.
- Per-user bookmarks (URL, title, notes, tags, favicon) with search and tag filters. Every query is scoped to the signed-in user.

## Stack

Vite + React + TypeScript on Cloudflare Pages, with Pages Functions and a D1 database (`marks-db` in production, `marks-db-preview` on preview deployments). Auth follows the same patterns as the workout app: PBKDF2-SHA256 (100k, per-user salt), an HttpOnly / Secure / SameSite=Strict session cookie, JSON-only login and sign-up, and strict id parsing.

## Development

```bash
npm install
npm test
npm run build
npx wrangler pages dev dist --port 8789 --persist-to .wrangler/state --d1 DB=marks-db
# then, in another terminal, apply local migrations (0001 + 0002) and set the admin hash
```

See [docs/operations.md](docs/operations.md) for how to apply migrations, set the admin password, and roll back. Never apply `0002_preview_seed.sql` to production `marks-db`. Never point this project at the Kitchen or Workout databases.
