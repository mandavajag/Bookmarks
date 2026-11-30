import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/Logo';
import { api } from '@/lib/api';
import type { AuthUser } from '@/lib/types';

interface LoginPageProps {
  onLogin: (user: AuthUser) => void;
  onRejected: (message: string) => void;
}

export default function LoginPage({ onLogin, onRejected }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await api.auth.login(username.trim(), password);
    setLoading(false);
    if (res.success && res.data?.user) {
      onLogin(res.data.user);
    } else if (res.code === 'rejected' || res.httpStatus === 403) {
      onRejected(res.error || 'Your account request was not approved.');
    } else {
      setError(res.error || 'Invalid email, username or password');
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center bg-white px-4 pb-16 pt-16 sm:pt-24">
      <div className="w-full max-w-[400px]">
        <div className="flex justify-center">
          <Logo />
        </div>
        <h1 className="mt-8 text-center text-[1.85rem] font-bold tracking-tight text-slate-900">Welcome back</h1>
        <p className="mt-2 text-center text-sm text-slate-500">Log in to reach your bookmarks.</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label className="label" htmlFor="login">Email or username</label>
            <input id="login" className="input" type="text" placeholder="you@example.com" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus value={username} onChange={(e) => setUsername(e.target.value)} name="username" />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" className="input" type="password" placeholder="Your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} name="password" />
          </div>
          {error && <p role="alert" className="text-center text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={loading || !password} className="btn btn-primary w-full">
            {loading ? 'Signing in…' : 'Log in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          New here?{' '}
          <Link to="/signup" className="font-semibold text-[#2563EB] hover:underline">Sign up</Link>
        </p>
      </div>
    </div>
  );
}
