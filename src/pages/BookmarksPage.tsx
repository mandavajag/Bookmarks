import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Star } from 'lucide-react';
import { BookmarkCard } from '@/components/BookmarkCard';
import { BookmarkDialog } from '@/components/BookmarkDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Header } from '@/components/Header';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import type { AuthUser, Bookmark } from '@/lib/types';

interface BookmarksPageProps {
  user: AuthUser;
  onLogout: () => void;
}

export default function BookmarksPage({ user, onLogout }: BookmarksPageProps) {
  const [bookmarks, setBookmarks] = useState<Bookmark[] | null>(null);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [qDebounced, setQDebounced] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<{ open: boolean; existing: Bookmark | null }>({ open: false, existing: null });
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Bookmark | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    const [list, tags] = await Promise.all([api.bookmarks.list(qDebounced, tag ?? undefined), api.tags.list()]);
    if (list.success && list.data) setBookmarks(list.data.bookmarks);
    else setError(list.error || 'Could not load bookmarks');
    if (tags.success && tags.data) setAllTags(tags.data.tags.map((t) => t.tag));
  }, [qDebounced, tag]);

  useEffect(() => { void load(); }, [load]);

  const tagCount = allTags.length;
  const savedCount = bookmarks?.length ?? 0;

  const headerCount = useMemo(() => {
    if (bookmarks == null) return '';
    // When filtering, describe the visible set; otherwise the totals.
    if (qDebounced || tag) return `${plural(savedCount, 'match', 'matches')}`;
    return `${plural(savedCount, 'saved', 'saved')} · ${plural(tagCount, 'tag', 'tags')}`;
  }, [bookmarks, savedCount, tagCount, qDebounced, tag]);

  async function save(data: { url: string; title: string; notes: string; tags: string[] }) {
    setSaving(true);
    setSaveError('');
    const res = dialog.existing
      ? await api.bookmarks.update(dialog.existing.id, data)
      : await api.bookmarks.create(data);
    setSaving(false);
    if (res.success) {
      setDialog({ open: false, existing: null });
      await load();
    } else {
      setSaveError(res.error || 'Could not save the bookmark');
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const res = await api.bookmarks.remove(pendingDelete.id);
    setDeleting(false);
    if (res.success) {
      setPendingDelete(null);
      await load();
    } else {
      setError(res.error || 'Could not delete the bookmark');
      setPendingDelete(null);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F8FAFC]">
      <Header user={user} onLogout={onLogout} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Your bookmarks</h1>
            <p className="mt-1 text-sm text-slate-500">{headerCount}</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => { setSaveError(''); setDialog({ open: true, existing: null }); }}>
            <Plus className="h-4 w-4" />
            Add bookmark
          </button>
        </div>

        <div className="relative mt-6">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-10"
            type="search"
            placeholder="Search title, URL, notes, tags…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search bookmarks"
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Chip label="All" active={!tag} onClick={() => setTag(null)} />
          {allTags.map((t) => (
            <Chip key={t} label={t} active={tag === t} onClick={() => setTag(tag === t ? null : t)} />
          ))}
        </div>

        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}

        {bookmarks == null ? (
          <p className="mt-10 text-sm text-slate-500">Loading…</p>
        ) : bookmarks.length === 0 ? (
          <div className="mt-16 text-center">
            <p className="text-slate-700 font-medium">{qDebounced || tag ? 'No bookmarks match that search.' : 'No bookmarks yet.'}</p>
            <p className="mt-1 text-sm text-slate-500">{qDebounced || tag ? 'Try a different tag or search.' : 'Save the first link you care about.'}</p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bookmarks.map((b) => (
              <BookmarkCard
                key={b.id}
                bookmark={b}
                onEdit={(bm) => { setSaveError(''); setDialog({ open: true, existing: bm }); }}
                onDelete={setPendingDelete}
              />
            ))}
          </div>
        )}

        <p className="mt-14 flex items-center justify-center gap-1.5 pb-8 text-sm text-slate-400">
          <Star className="h-3.5 w-3.5" />
          Marks — a calmer place for links
        </p>
      </main>

      {dialog.open && (
        <BookmarkDialog
          existing={dialog.existing}
          knownTags={allTags}
          busy={saving}
          error={saveError}
          onClose={() => setDialog({ open: false, existing: null })}
          onSave={save}
        />
      )}
      {pendingDelete && (
        <ConfirmDialog
          title="Delete this bookmark?"
          body={`“${pendingDelete.title}” will be removed. This cannot be undone.`}
          confirmLabel="Delete"
          destructive
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
        active ? 'bg-[#2563EB] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
      }`}
    >
      {label}
    </button>
  );
}
