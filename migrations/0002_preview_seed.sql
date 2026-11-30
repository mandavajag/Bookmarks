-- PREVIEW / LOCAL ONLY. Never apply this file to marks-db (production).
-- Marks the database as the throwaway preview DB and adds demo rows so screenshots and
-- approval-flow reviews have something to look at. Demo users have unusable password hashes
-- (they cannot sign in). Jag (id 1) is not modified here.
--
--   wrangler d1 execute marks-db-preview --remote --file=migrations/0002_preview_seed.sql
--
-- Safe to re-run: INSERT OR IGNORE / INSERT OR REPLACE.

INSERT OR REPLACE INTO db_meta (key, value) VALUES ('role', 'preview');

INSERT OR IGNORE INTO users (username, password_hash, first_name, last_name, email, status, is_admin, created_at) VALUES
  ('maraq',  'preview-unusable', 'Mara', 'Quinn',  'mara.quinn@example.com',  'pending',  0, '2026-11-28T15:00:00Z'),
  ('devok',  'preview-unusable', 'Dev',  'Okafor', 'dev.okafor@example.com',  'pending',  0, '2026-11-27T15:00:00Z'),
  ('sanaiq', 'preview-unusable', 'Sana', 'Iqbal',  'sana.iqbal@example.com',  'pending',  0, '2026-11-25T15:00:00Z'),
  ('lein',   'preview-unusable', 'Lea',  'Nguyen', 'lea.nguyen@example.com',  'approved', 0, '2026-11-20T15:00:00Z'),
  ('tomh',   'preview-unusable', 'Tom',  'Hayes',  'tom.hayes@example.com',   'approved', 0, '2026-11-18T15:00:00Z'),
  ('riyap',  'preview-unusable', 'Riya', 'Patel',  'riya.patel@example.com',  'rejected', 0, '2026-11-15T15:00:00Z');

-- Demo bookmarks for Jag (user_id = 1) so the home screen is not empty on preview.
INSERT OR IGNORE INTO bookmarks (id, user_id, url, title, notes, host, created_at, updated_at) VALUES
  (1, 1, 'https://www.smashingmagazine.com/2025/10/scaling-design-tokens/', 'Scaling design tokens', 'Solid write-up on naming conventions and how to keep tokens in sync with a growing system.', 'smashingmagazine.com', '2026-11-20T12:00:00Z', '2026-11-28T12:00:00Z'),
  (2, 1, 'https://developer.mozilla.org/en-US/docs/Web/API/Web_Share_API', 'MDN — Web Share API', '', 'developer.mozilla.org', '2026-11-21T12:00:00Z', '2026-11-27T12:00:00Z'),
  (3, 1, 'https://www.nngroup.com/articles/ten-usability-heuristics/', '10 Usability Heuristics', 'Classic. Revisit whenever a flow feels off — usually #4 or #7 is the culprit.', 'nngroup.com', '2026-11-18T12:00:00Z', '2026-11-26T12:00:00Z'),
  (4, 1, 'https://blog.samaltman.com/quiet-days', 'Quiet days', 'Essay on protecting maker time. Short, worth keeping.', 'blog.samaltman.com', '2026-11-16T12:00:00Z', '2026-11-25T12:00:00Z'),
  (5, 1, 'https://www.typewolf.com/cheatsheet', 'Typewolf Cheat Sheet', 'Quick pairing ideas when a layout calls for a serif display face.', 'typewolf.com', '2026-11-14T12:00:00Z', '2026-11-24T12:00:00Z'),
  (6, 1, 'https://linear.app/blog/build-what-matters', 'Build what matters', 'Their product principles. Relevant for the Q1 planning doc.', 'linear.app', '2026-11-12T12:00:00Z', '2026-11-23T12:00:00Z'),
  (7, 1, 'https://caniuse.com/', 'Can I use — Containment', '', 'caniuse.com', '2026-11-10T12:00:00Z', '2026-11-22T12:00:00Z'),
  (8, 1, 'https://brianlovin.com/writing/designing-empty-states', 'Designing empty states', 'Good examples of first-run screens that teach instead of greet.', 'brianlovin.com', '2026-11-08T12:00:00Z', '2026-11-21T12:00:00Z'),
  (9, 1, 'https://remix.run/docs/en/main/start/quickstart', 'Remix — Quickstart', 'Skim before the Thursday sync.', 'remix.run', '2026-11-06T12:00:00Z', '2026-11-20T12:00:00Z');

INSERT OR IGNORE INTO bookmark_tags (bookmark_id, tag) VALUES
  (1, 'design'), (1, 'reading'),
  (2, 'dev'), (2, 'reference'),
  (3, 'ux'), (3, 'reference'),
  (4, 'reading'),
  (5, 'design'), (5, 'tools'),
  (6, 'product'), (6, 'reading'),
  (7, 'dev'), (7, 'reference'), (7, 'tools'),
  (8, 'ux'), (8, 'design'),
  (9, 'dev'), (9, 'tools');
