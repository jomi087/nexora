import RouteGuard from './RouteGuard.jsx';

/**
 * Route guard for authenticated routes.
 * Redirects unauthenticated users to the auth page.
 */
function ProtectedRoute() {
  return <RouteGuard requireAuth redirectTo="/auth" />;
}

export default ProtectedRoute;
