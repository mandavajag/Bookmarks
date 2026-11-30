import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/Logo';
import { api } from '@/lib/api';
import { EMAIL_MAX, NAME_MAX, cleanName, signupProblem } from '@/lib/signupRules';
import type { AuthUser } from '@/lib/types';

interface SignupPageProps {
  onSignup: (user: AuthUser) => void;
}

export default function SignupPage({ onSignup }: SignupPageProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = signupProblem({ firstName, lastName, email, username, password });
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setLoading(true);
    const res = await api.auth.signup({
      first_name: cleanName(firstName),
      last_name: cleanName(lastName),
      email: email.trim().toLowerCase(),
      username: username.trim().toLowerCase(),
      password,
    });
    setLoading(false);
    if (res.success && res.data?.user) {
      onSignup(res.data.user);
    } else {
      setError(res.error || "Couldn't create the account. Try again.");
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center bg-white px-4 pb-16 pt-16 sm:pt-24">
      <div className="w-full max-w-[400px]">
        <div className="flex justify-center">
          <Logo />
        </div>
        <h1 className="mt-8 text-center text-[1.85rem] font-bold tracking-tight text-slate-900">Create your account</h1>
        <p className="mt-2 text-center text-sm text-slate-500">Save, tag, and find the links you care about.</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="first-name">First name</label>
              <input id="first-name" className="input" type="text" placeholder="Ada" autoComplete="given-name" autoFocus maxLength={NAME_MAX} required value={firstName} onChange={(e) => setFirstName(e.target.value)} name="first-name" />
            </div>
            <div>
              <label className="label" htmlFor="last-name">Last name</label>
              <input id="last-name" className="input" type="text" placeholder="Lovelace" autoComplete="family-name" maxLength={NAME_MAX} required value={lastName} onChange={(e) => setLastName(e.target.value)} name="last-name" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="input" type="email" placeholder="you@example.com" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" maxLength={EMAIL_MAX} required value={email} onChange={(e) => setEmail(e.target.value)} name="email" />
          </div>
          <div>
            <label className="label" htmlFor="username">Username</label>
            <input id="username" className="input" type="text" placeholder="adal" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} name="username" />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" className="input" type="password" placeholder="8+ characters" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} name="new-password" />
          </div>
          {error && <p role="alert" className="text-center text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={loading} className="btn btn-primary w-full">
            {loading ? 'Creating account…' : 'Sign up'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">Log in</Link>
        </p>
      </div>
    </div>
  );
}
