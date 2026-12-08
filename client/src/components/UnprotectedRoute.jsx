import RouteGuard from './RouteGuard.jsx';

/**
 * Route guard for public-only (unauthenticated) routes such as sign-in/sign-up.
 * Redirects authenticated users to the main application.
 */
function UnprotectedRoute() {
  return <RouteGuard requireAuth={false} redirectTo="/" />;
}

export default UnprotectedRoute;
