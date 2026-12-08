import { Navigate, Outlet } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Shared route guard that redirects based on authentication state.
 * When `requireAuth` is true, unauthenticated users are redirected to `redirectTo`.
 * When `requireAuth` is false, authenticated users are redirected to `redirectTo`.
 */
function RouteGuard({ requireAuth, redirectTo }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
      </div>
    );
  }

  const shouldRedirect = requireAuth ? !isAuthenticated : isAuthenticated;

  if (shouldRedirect) {
    return <Navigate to={redirectTo} replace />;
  }

  return <Outlet />;
}

export default RouteGuard;
