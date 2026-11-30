-- Marks schema. Apply with:
--   wrangler d1 execute marks-db --remote --file=migrations/0001_initial.sql
--   wrangler d1 execute marks-db-preview --remote --file=migrations/0001_initial.sql
-- NEVER run this against workout-db, kitchen-db, or cooking_recipes.
-- NEVER use `d1 migrations apply` unless you intend to start a d1_migrations table from scratch
-- on a brand-new Marks database (these files were written to be applied with --file).
--
-- The seeded admin (id 1, username jmandava, Jag Mandava) is created here with a placeholder
-- hash. After applying this file, run `node scripts/set-admin-password.mjs --db <name>` on the
-- Mac that holds ~/marks-admin-password.txt. The plaintext password is never stored in this repo.

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  is_admin INTEGER NOT NULL DEFAULT 0 CHECK (is_admin IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT,
  decided_by INTEGER
);

CREATE UNIQUE INDEX idx_users_email_lower ON users(lower(email)) WHERE email IS NOT NULL;
CREATE INDEX idx_users_status ON users(status);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE auth_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL,
  at_ms INTEGER NOT NULL
);
CREATE INDEX idx_auth_attempts_key_at ON auth_attempts(key, at_ms);

CREATE TABLE bookmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  host TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_bookmarks_user_updated ON bookmarks(user_id, updated_at DESC);

CREATE TABLE bookmark_tags (
  bookmark_id INTEGER NOT NULL REFERENCES bookmarks(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  PRIMARY KEY (bookmark_id, tag)
);
CREATE INDEX idx_bookmark_tags_tag ON bookmark_tags(tag);

-- role is 'production' in this file; 0002 (preview only) overwrites it to 'preview'.
CREATE TABLE db_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO db_meta (key, value) VALUES ('role', 'production');

INSERT INTO users (id, username, password_hash, first_name, last_name, email, status, is_admin, created_at)
VALUES (1, 'jmandava', 'PLACEHOLDER_SET_BY_SCRIPT', 'Jag', 'Mandava', NULL, 'approved', 1, '2026-11-30T00:00:00Z');
