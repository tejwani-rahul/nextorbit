import { useState, useEffect } from 'react';
import { useSignIn, useAuth as useClerkAuth } from '@clerk/clerk-react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { 
  AuthInput, 
  AuthButton, 
  GoogleButton, 
  Divider, 
  ErrorAlert,
  InfoAlert,
  LoadingSpinner,
  AuthCard 
} from '../components/auth/CustomAuthComponents';

/**
 * Sign In Page - Email/Password + Google OAuth
 */
export default function SignInPage() {
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useClerkAuth();
  const { signIn, setActive } = useSignIn();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [oauthWarning, setOauthWarning] = useState('');

  // Redirect if already signed in (but not during password reset)
  useEffect(() => {
    const isResettingPassword = window.__isResettingPassword === true;
    
    if (isLoaded && isSignedIn && !isResettingPassword) {
      console.log('[SIGN IN PAGE] User already signed in - redirecting to dashboard');
      navigate('/dashboard', { replace: true });
    } else if (isLoaded && isSignedIn && isResettingPassword) {
      console.log('[SIGN IN PAGE] Password reset in progress - ignoring redirect');
    }
  }, [isLoaded, isSignedIn, navigate]);

  // ==================== EMAIL/PASSWORD SIGN-IN ====================
  const handleEmailSignIn = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter both email and password');
      return;
    }

    setError('');
    setOauthWarning('');
    setLoading(true);

    try {
      const result = await signIn.create({ identifier: email, password });

      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId });
        setTimeout(() => navigate('/dashboard', { replace: true }), 100);
      } else {
        setError('Additional verification required. Check your email.');
      }
    } catch (err) {
      handleSignInError(err);
    } finally {
      setLoading(false);
    }
  };

  // ==================== GOOGLE OAUTH SIGN-IN ====================
  const handleGoogleSignIn = async () => {
    setError('');
    setOauthWarning('');
    setGoogleLoading(true);

    try {
      await signIn.authenticateWithRedirect({
        strategy: 'oauth_google',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/dashboard',
      });
    } catch (err) {
      setError('Failed to sign in with Google. Please try again.');
      setGoogleLoading(false);
    }
  };

  // ==================== ERROR HANDLING ====================
  const handleSignInError = (err) => {
    const errorMessage = err?.errors?.[0]?.message || err?.message || 'Sign in failed';
    const errorCode = err?.errors?.[0]?.code;

    if (
      errorCode === 'form_password_incorrect' ||
      errorMessage.toLowerCase().includes('password') ||
      errorMessage.toLowerCase().includes('oauth') ||
      errorMessage.toLowerCase().includes('google')
    ) {
      setOauthWarning(
        'If your account was created with Google, please use "Continue with Google" to sign in.'
      );
      setError('Incorrect password. Please try again or use Google sign-in if applicable.');
    } else if (
      errorCode === 'form_identifier_not_found' ||
      errorMessage.toLowerCase().includes('not found')
    ) {
      setError('No account found with this email. Please sign up first.');
    } else if (errorMessage.toLowerCase().includes('verification')) {
      setError('Please verify your email before signing in.');
    } else {
      setError(errorMessage);
    }
  };

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center auth-background">
        <LoadingSpinner text="Loading..." />
      </div>
    );
  }
  if (isSignedIn) return null;

  return (
    <div className="min-h-screen flex flex-col auth-background">
      <div className="p-6">
        <button onClick={() => navigate('/')} className="flex items-center gap-2 text-slate-600 hover:text-black transition-colors group">
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          <span className="font-medium text-sm">Back to Home</span>
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <AuthCard title="Welcome Back" subtitle="Sign in to continue your learning journey">
          {error && <ErrorAlert message={error} onClose={() => setError('')} />}
          {oauthWarning && <InfoAlert message={oauthWarning} icon="🔐" />}

          <GoogleButton onClick={handleGoogleSignIn} loading={googleLoading} disabled={loading || googleLoading} type="sign-in" />
          <Divider />

          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <AuthInput id="email" label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" autoComplete="email" required disabled={loading || googleLoading} />
            <AuthInput id="password" label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" required disabled={loading || googleLoading} />
            
            <div className="text-right">
              <Link to="/forgot-password" className="text-sm text-slate-600 hover:text-black font-medium transition-colors">
                Forgot password?
              </Link>
            </div>

            <AuthButton type="submit" loading={loading} disabled={loading || googleLoading || !email || !password}>
              Sign In
            </AuthButton>
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-slate-600">
              Don't have an account?{' '}
              <Link to="/sign-up" className="font-semibold text-black hover:text-slate-700 transition-colors">
                Sign up
              </Link>
            </p>
          </div>
        </AuthCard>
      </div>

      <div className="p-6 text-center">
        <p className="text-xs text-slate-500">By signing in, you agree to our Terms of Service and Privacy Policy</p>
      </div>
    </div>
  );
}
 