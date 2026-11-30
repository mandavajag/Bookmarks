import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Bookmark } from '@/lib/types';

interface BookmarkDialogProps {
  existing?: Bookmark | null;
  knownTags: string[];
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onSave: (data: { url: string; title: string; notes: string; tags: string[] }) => void;
}

export function BookmarkDialog({ existing, knownTags, busy, error, onClose, onSave }: BookmarkDialogProps) {
  const [url, setUrl] = useState(existing?.url ?? '');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [tags, setTags] = useState<string[]>(existing?.tags ?? []);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function toggle(tag: string) {
    setTags((cur) => (cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag]));
  }

  function addDraft() {
    const t = draft.trim().toLowerCase().replace(/\s+/g, '-');
    if (!t) return;
    if (!tags.includes(t) && tags.length < 12) setTags([...tags, t]);
    setDraft('');
  }

  const allChips = Array.from(new Set([...knownTags, ...tags]));

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-stretch sm:justify-end" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bm-title"
        className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-2xl bg-white shadow-2xl sm:my-8 sm:mr-8 sm:max-h-[calc(100dvh-4rem)] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 id="bm-title" className="text-lg font-semibold text-slate-900">{existing ? 'Edit bookmark' : 'Add bookmark'}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form
          className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({ url: url.trim(), title: title.trim(), notes, tags });
          }}
        >
          <div>
            <label className="label" htmlFor="bm-url">URL</label>
            <input id="bm-url" className="input" type="url" inputMode="url" autoComplete="off" placeholder="https://example.com/article" value={url} onChange={(e) => setUrl(e.target.value)} autoFocus required />
          </div>
          <div>
            <label className="label" htmlFor="bm-title-field">Title</label>
            <input id="bm-title-field" className="input" type="text" placeholder="Give it a memorable name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
          </div>
          <div>
            <label className="label" htmlFor="bm-notes">Notes</label>
            <textarea id="bm-notes" className="input min-h-24 resize-y" placeholder="Why are you saving this?" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
          </div>
          <div>
            <p className="label">Tags</p>
            <div className="flex flex-wrap gap-1.5">
              {allChips.map((t) => {
                const on = tags.includes(t);
                return (
                  <button
                    type="button"
                    key={t}
                    onClick={() => toggle(t)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${on ? 'bg-[#2563EB] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
                  >
                    {t}
                  </button>
                );
              })}
              <input
                aria-label="Add a tag"
                className="w-28 rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs outline-none focus:border-brand"
                placeholder="new tag"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addDraft();
                  }
                }}
                onBlur={addDraft}
              />
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="mt-auto flex justify-end gap-2 pt-2 pb-[env(safe-area-inset-bottom)]">
            <button type="button" onClick={onClose} className="btn rounded-lg px-4 py-2 text-slate-600 hover:bg-slate-100">Cancel</button>
            <button type="submit" disabled={busy || !url.trim() || !title.trim()} className="btn btn-primary">
              {busy ? 'Saving…' : existing ? 'Save changes' : 'Save bookmark'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
