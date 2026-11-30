import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { faviconUrl } from '@/lib/format';
import type { Bookmark } from '@/lib/types';

interface BookmarkCardProps {
  bookmark: Bookmark;
  onEdit: (b: Bookmark) => void;
  onDelete: (b: Bookmark) => void;
}

export function BookmarkCard({ bookmark, onEdit, onDelete }: BookmarkCardProps) {
  const [menu, setMenu] = useState(false);
  const [broken, setBroken] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menu]);

  const host = bookmark.host || 'link';
  const letter = host[0]?.toUpperCase() ?? '•';

  return (
    <article className="relative flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:shadow-md">
      <div className="flex items-start gap-3">
        <a href={bookmark.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
          <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
            {broken ? (
              <span className="text-xs font-semibold text-slate-500">{letter}</span>
            ) : (
              <img
                src={faviconUrl(host)}
                alt=""
                width={20}
                height={20}
                className="h-5 w-5"
                onError={() => setBroken(true)}
              />
            )}
          </span>
        </a>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <a href={bookmark.url} target="_blank" rel="noopener noreferrer" className="block truncate font-semibold text-slate-900 hover:text-brand">
                {bookmark.title}
              </a>
              <p className="truncate text-xs text-slate-400">{host}</p>
            </div>
            <div className="relative" ref={ref}>
              <button
                type="button"
                aria-label="Bookmark actions"
                aria-haspopup="menu"
                aria-expanded={menu}
                onClick={() => setMenu((v) => !v)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 z-10 mt-1 w-32 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                  <button type="button" role="menuitem" className="block w-full px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50" onClick={() => { setMenu(false); onEdit(bookmark); }}>
                    Edit
                  </button>
                  <button type="button" role="menuitem" className="block w-full px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50" onClick={() => { setMenu(false); onDelete(bookmark); }}>
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {bookmark.notes ? (
        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">{bookmark.notes}</p>
      ) : null}
      {bookmark.tags.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {bookmark.tags.map((t) => (
            <li key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{t}</li>
          ))}
        </ul>
      )}
    </article>
  );
}
