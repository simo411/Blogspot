import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';

/** Signed-in pages. Visitors go to /login and come back here afterwards. */
export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center" aria-busy="true">
        <span className="sr-only">Loading</span>
        <div className="skeleton size-10 rounded-full" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Login / register / landing: signed-in users skip straight to the feed. */
export function GuestOnly() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/home" replace />;
  return <Outlet />;
}
