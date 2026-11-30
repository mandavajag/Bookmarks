import { useCallback, useEffect, useState } from 'react';
import { Check, Clock, X } from 'lucide-react';
import { Header } from '@/components/Header';
import { api } from '@/lib/api';
import { formatSignedUp, initials } from '@/lib/format';
import type { AdminUser, AuthUser, StatusCounts } from '@/lib/types';

interface AdminPageProps {
  user: AuthUser;
  onLogout: () => void;
}

type Tab = 'pending' | 'approved' | 'rejected';

export default function AdminPage({ user, onLogout }: AdminPageProps) {
  const [tab, setTab] = useState<Tab>('pending');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [counts, setCounts] = useState<StatusCounts>({ pending: 0, approved: 0, rejected: 0 });
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const res = await api.admin.users(tab);
    if (res.success && res.data) {
      setUsers(res.data.users);
      setCounts(res.data.counts);
      setError('');
    } else {
      setError(res.error || 'Could not load users');
    }
  }, [tab]);

  useEffect(() => { void load(); }, [load]);

  async function act(id: number, kind: 'approve' | 'reject') {
    setBusyId(id);
    const res = kind === 'approve' ? await api.admin.approve(id) : await api.admin.reject(id);
    setBusyId(null);
    if (res.success) await load();
    else setError(res.error || 'That action failed');
  }

  return (
    <div className="min-h-dvh bg-[#F8FAFC]">
      <Header user={user} onLogout={onLogout} variant="admin" />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">User approvals</h1>
        <p className="mt-1 text-sm text-slate-500">Review new sign-ups before they can access Marks.</p>

        <div className="mt-6 flex rounded-2xl bg-slate-100 p-1 text-sm font-medium">
          {(['pending', 'approved', 'rejected'] as Tab[]).map((t) => {
            const active = tab === t;
            const label = t[0].toUpperCase() + t.slice(1);
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 ${
                  active ? 'bg-white text-[#2563EB] shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {label}
                <span className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs ${active ? 'bg-blue-50 text-[#2563EB]' : 'bg-slate-200 text-slate-600'}`}>
                  {counts[t]}
                </span>
              </button>
            );
          })}
        </div>

        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}

        <ul className="mt-4 space-y-3">
          {users.length === 0 && (
            <li className="rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">
              No {tab} accounts.
            </li>
          )}
          {users.map((u) => (
            <li key={u.id} className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-[#2563EB]">
                  {initials(u.first_name, u.last_name)}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{u.first_name} {u.last_name}</p>
                  <p className="truncate text-sm text-slate-500">{u.email || 'No email'}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                    <Clock className="h-3 w-3" />
                    {formatSignedUp(u.created_at)} · @{u.username}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2 sm:self-center">
                {(tab === 'pending' || tab === 'rejected') && (
                  <button type="button" className="btn btn-approve" disabled={busyId === u.id} onClick={() => act(u.id, 'approve')}>
                    <Check className="h-4 w-4" />
                    Approve
                  </button>
                )}
                {(tab === 'pending' || tab === 'approved') && !u.is_admin && (
                  <button type="button" className="btn btn-reject" disabled={busyId === u.id} onClick={() => act(u.id, 'reject')}>
                    <X className="h-4 w-4" />
                    Reject
                  </button>
                )}
                {u.is_admin && tab === 'approved' && (
                  <span className="self-center text-xs font-medium text-slate-400">Admin</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
