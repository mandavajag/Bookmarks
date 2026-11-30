import { LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from './Logo';
import type { AuthUser } from '@/lib/types';

interface HeaderProps {
  user: AuthUser;
  onLogout: () => void;
  variant?: 'app' | 'admin';
}

export function Header({ user, onLogout, variant = 'app' }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" aria-label="Marks home">
          <Logo size="sm" />
        </Link>
        <div className="flex items-center gap-3">
          {user.is_admin && variant === 'app' && (
            <Link to="/admin" className="text-sm font-medium text-slate-500 hover:text-slate-900">
              Admin
            </Link>
          )}
          {variant === 'admin' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-slate-400" />
              Admin
            </span>
          )}
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
