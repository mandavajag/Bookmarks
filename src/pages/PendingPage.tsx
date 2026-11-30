import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { Logo } from '@/components/Logo';

interface PendingPageProps {
  rejected?: boolean;
  message?: string;
  onLogout?: () => void;
}

export default function PendingPage({ rejected, message, onLogout }: PendingPageProps) {
  return (
    <div className="flex min-h-dvh flex-col items-center bg-white px-4 pb-16 pt-16 sm:pt-24">
      <Logo />
      <div className="mt-12 w-full max-w-md rounded-3xl border border-slate-100 bg-white px-6 py-10 text-center shadow-sm sm:px-10">
        <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${rejected ? 'bg-red-50 text-red-500' : 'bg-blue-50 text-[#2563EB]'}`}>
          <Clock className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
          {rejected ? 'Account not approved' : 'Account pending approval'}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-500">
          {rejected
            ? (message || 'Your account request was not approved. Contact an admin if you think this is a mistake.')
            : 'Thanks for signing up. An admin is reviewing your request — you’ll be able to log in as soon as your account is approved.'}
        </p>
        {!rejected && (
          <div className="mt-6 rounded-2xl bg-slate-50 px-5 py-4 text-left">
            <p className="text-sm font-semibold text-slate-800">What happens next?</p>
            <ol className="mt-2 space-y-1 text-sm text-slate-600">
              <li><span className="font-medium text-[#2563EB]">1.</span> An admin reviews your request.</li>
              <li><span className="font-medium text-[#2563EB]">2.</span> You get access — usually within a day.</li>
              <li><span className="font-medium text-[#2563EB]">3.</span> Log in again once approved.</li>
            </ol>
          </div>
        )}
        <p className="mt-6 text-sm text-slate-400">
          {rejected ? (
            <button type="button" onClick={onLogout} className="font-medium text-[#2563EB] hover:underline">
              Back to log in
            </button>
          ) : (
            <>
              You can close this window for now.
              {onLogout && (
                <>
                  {' '}
                  <button type="button" onClick={onLogout} className="font-medium text-[#2563EB] hover:underline">Log out</button>
                </>
              )}
            </>
          )}
        </p>
        {!onLogout && (
          <p className="mt-2 text-sm">
            <Link to="/login" className="font-medium text-[#2563EB] hover:underline">Back to log in</Link>
          </p>
        )}
      </div>
    </div>
  );
}
