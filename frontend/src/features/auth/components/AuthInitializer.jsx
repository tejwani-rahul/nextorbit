import { useEffect } from 'react';
import useAuth from '../../../hooks/useAuth';

/**
 * AuthInitializer Component
 * 
 * This component should be placed at the root of your app (in main.jsx or App.jsx).
 * It handles global authentication initialization and MongoDB synchronization.
 * 
 * Features:
 * - Automatically syncs Clerk users to MongoDB on sign-in
 * - Updates Redux auth state globally
 * - Runs once at app startup
 * - Silent operation (no UI)
 * 
 * Usage:
 * ```jsx
 * <AuthInitializer />
 * <Routes>...</Routes>
 * ```
 */
export function AuthInitializer() {
  // This hook handles all auth logic automatically
  useAuth({ initialize: true });
  
  return null; // No UI needed
}

export default AuthInitializer;
