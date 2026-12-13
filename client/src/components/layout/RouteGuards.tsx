import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Spinner } from '@/components/ui';

export const FullPageSpinner = () => <div className="flex min-h-screen items-center justify-center"><Spinner className="h-8 w-8" /></div>;

/** Protected routes redirect to login and return to the original page afterwards (PRD 7.3). */
export function RequireAuth() {
  const { user, loading, expired } = useAuth();
  const loc = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to={expired ? '/session-expired' : '/login'} replace state={{ from: loc.pathname + loc.search }} />;
  return <Outlet />;
}

export function PublicOnly() {
  const { user, loading, recoveryCodes } = useAuth();
  if (loading) return <FullPageSpinner />;
  // Right after registering the one-time recovery codes must be shown before anything else.
  if (user) return <Navigate to={recoveryCodes ? '/recovery-codes' : '/dashboard'} replace />;
  return <Outlet />;
}
