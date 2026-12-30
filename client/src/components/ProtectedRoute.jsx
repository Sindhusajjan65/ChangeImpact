import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Guards private routes so unauthenticated visitors are redirected to /login.
 * While AuthContext is still verifying a saved JWT on refresh, we show a
 * loading state instead of flashing the login screen.
 */
function ProtectedRoute() {
  const { isAuthenticated, authLoading } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="full-center">
        <div className="spinner" aria-label="Loading session" />
        <p className="muted">Verifying your session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Remember which page the user tried to open so we can send them back after login
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
