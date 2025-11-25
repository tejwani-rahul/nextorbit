import { useEffect } from 'react';
import { useClerk } from '@clerk/clerk-react';
import { useNavigate } from 'react-router-dom';
import { LoadingSpinner } from '../components/auth/CustomAuthComponents';

/**
 * SSO Callback Page
 * 
 * Handles OAuth redirects from Google sign-in/sign-up
 * Clerk automatically processes the OAuth response and redirects to dashboard
 */

export default function SSOCallbackPage() {
  const { handleRedirectCallback } = useClerk();
  const navigate = useNavigate();

  useEffect(() => {
    const handleCallback = async () => {
      try {
        await handleRedirectCallback();
        // Clerk will handle the redirect to afterSignInUrl
      } catch (error) {
        console.error('OAuth callback error:', error);
        navigate('/sign-in', { 
          state: { error: 'Authentication failed. Please try again.' }
        });
      }
    };

    handleCallback();
  }, [handleRedirectCallback, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center auth-background">
      <LoadingSpinner text="Completing sign-in..." />
    </div>
  );
}
