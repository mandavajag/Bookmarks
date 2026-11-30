import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { EnvBanner } from '@/components/EnvBanner';
import { api } from '@/lib/api';
import type { AuthUser } from '@/lib/types';
import AdminPage from '@/pages/AdminPage';
import BookmarksPage from '@/pages/BookmarksPage';
import LoginPage from '@/pages/LoginPage';
import PendingPage from '@/pages/PendingPage';
import SignupPage from '@/pages/SignupPage';

function homeFor(user: AuthUser): string {
  if (user.status === 'pending') return '/pending';
  if (user.status === 'rejected') return '/rejected';
  return '/';
}

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [rejectedMessage, setRejectedMessage] = useState('');

  useEffect(() => {
    api.auth.check().then((r) => {
      setUser(r.data?.authenticated && r.data.user ? r.data.user : null);
    });
  }, []);

  async function logout() {
    await api.auth.logout();
    setUser(null);
    setRejectedMessage('');
    navigate('/login', { replace: true });
  }

  function onSignedIn(next: AuthUser) {
    setUser(next);
    navigate(homeFor(next), { replace: true });
  }

  function onRejected(message: string) {
    setUser(null);
    setRejectedMessage(message);
    navigate('/rejected', { replace: true });
  }

  if (user === undefined) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-white text-sm text-slate-500">
        Loading…
      </div>
    );
  }

  return (
    <>
      <EnvBanner />
      <Routes>
        <Route
          path="/signup"
          element={user ? <Navigate to={homeFor(user)} replace /> : <SignupPage onSignup={onSignedIn} />}
        />
        <Route
          path="/login"
          element={user ? <Navigate to={homeFor(user)} replace /> : <LoginPage onLogin={onSignedIn} onRejected={onRejected} />}
        />
        <Route
          path="/pending"
          element={
            user?.status === 'pending' ? (
              <PendingPage onLogout={logout} />
            ) : (
              <Navigate to={user ? homeFor(user) : '/login'} replace />
            )
          }
        />
        <Route
          path="/rejected"
          element={
            user?.status === 'rejected' || rejectedMessage ? (
              <PendingPage rejected message={rejectedMessage} onLogout={logout} />
            ) : (
              <Navigate to={user ? homeFor(user) : '/login'} replace />
            )
          }
        />
        <Route
          path="/admin"
          element={
            user?.is_admin && user.status === 'approved' ? (
              <AdminPage user={user} onLogout={logout} />
            ) : (
              <Navigate to={user ? homeFor(user) : '/login'} replace />
            )
          }
        />
        <Route
          path="/"
          element={
            user?.status === 'approved' ? (
              <BookmarksPage user={user} onLogout={logout} />
            ) : (
              <Navigate to={user ? homeFor(user) : '/login'} replace />
            )
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
