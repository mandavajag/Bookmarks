import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export function EnvBanner() {
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    api.meta.get().then((r) => {
      const d = r.data;
      setPreview(d?.environment === 'preview' || d?.db_role === 'preview');
    });
  }, []);
  if (!preview) return null;
  return (
    <div className="bg-amber-100 px-3 py-1.5 text-center text-xs font-medium text-amber-900">
      Preview — this is a throwaway database, not production.
    </div>
  );
}
