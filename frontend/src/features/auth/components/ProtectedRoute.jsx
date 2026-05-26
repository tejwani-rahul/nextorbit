import { Navigate, useLocation } from 'react-router-dom';
import { useAuth as useClerkAuth } from '@clerk/clerk-react';

/**
 * ProtectedRoute Component
 * 
 * Guards routes that require authentication.
 * Redirects unauthenticated users to sign-in page.
 * 
 * Features:
 * - Waits for Clerk to load before making redirect decision
 * - Shows loading state while checking authentication
 * - Preserves intended destination for post-login redirect
 * - Does NOT trigger MongoDB sync (prevents infinite loops)
 * 
 * Usage:
 * ```jsx
 * <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
 * ```
 */
export function ProtectedRoute({ children }) {
  const { isSignedIn, isLoaded } = useClerkAuth();
  const location = useLocation();

  // Show loading spinner while checking auth status
  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600 font-medium">Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect to sign-in if not authenticated
  if (!isSignedIn) {
    return <Navigate to="/sign-in" state={{ from: location }} replace />;
  }

  // User is authenticated, render protected content
  return children;
}

/**
 * PublicOnlyRoute Component
 * 
 * Prevents authenticated users from accessing public-only pages
 * (like sign-in and sign-up).
 * 
 * Features:
 * - Redirects authenticated users to dashboard
 * - Allows unauthenticated users to proceed
 * - Shows loading state while checking authentication
 * 
 * Usage:
 * ```jsx
 * <Route path="/sign-in" element={<PublicOnlyRoute><SignInPage /></PublicOnlyRoute>} />
 * ```
 */
export function PublicOnlyRoute({ children }) {
  const { isSignedIn, isLoaded } = useClerkAuth();

  // Show loading while checking auth status
  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Check if currently in password reset flow - do NOT redirect
  const isResettingPassword = window.__isResettingPassword === true;
  
  if (isResettingPassword && isSignedIn) {
    console.log('[PUBLIC ONLY ROUTE] Password reset in progress - ignoring isSignedIn redirect');
  }

  // Redirect to dashboard if already signed in (but NOT during password reset)
  if (isSignedIn && !isResettingPassword) {
    console.log('[PUBLIC ONLY ROUTE] User signed in - redirecting to dashboard');
    return <Navigate to="/dashboard" replace />;
  }

  // User is not signed in, show public content
  return children;
}

export default ProtectedRoute;
