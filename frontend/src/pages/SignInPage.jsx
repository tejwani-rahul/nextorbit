import { useState, useEffect } from 'react';
import { useSignIn, useAuth as useClerkAuth } from '@clerk/clerk-react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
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
import VerificationCodeInput from '../components/auth/VerificationCodeInput';

/**
 * Sign In Page - Email/Password + Google OAuth
 * Handles multi-factor authentication and device verification
 */
export default function SignInPage() {
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useClerkAuth();
  const { signIn, setActive } = useSignIn();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [oauthWarning, setOauthWarning] = useState('');

  // Verification states
  const [verifying, setVerifying] = useState(false);
  const [verificationMethod, setVerificationMethod] = useState(null); // 'email_code' | 'email_link' | 'otp'

  // Redirect if already signed in (but not during password reset)
  useEffect(() => {
    const isResettingPassword = window.__isResettingPassword === true;

    if (isLoaded && isSignedIn && !isResettingPassword) {
      navigate('/dashboard', { replace: true });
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
        navigate('/dashboard', { replace: true });
      } else {
        handleSignInStatus(result);
      }
    } catch (err) {
      handleSignInError(err);
    } finally {
      setLoading(false);
    }
  };

  // ==================== HANDLE SIGN-IN STATUS ====================
  const handleSignInStatus = async (result) => {
    console.log('[SIGN IN] Current Status:', result.status);

    if (result.status === 'needs_first_factor' || result.status === 'needs_second_factor') {
      const firstFactors = result.supportedFirstFactors || [];
      const secondFactors = result.supportedSecondFactors || [];
      const allFactors = [...firstFactors, ...secondFactors];

      // Priority 1: Email Code
      const codeFactor = allFactors.find(f => f.strategy === 'email_code');
      if (codeFactor) {
        setVerificationMethod('email_code');
        setVerifying(true);
        await signIn.prepareFirstFactor({ strategy: 'email_code', emailAddressId: codeFactor.emailAddressId });
        return;
      }

      // Priority 2: Email Link
      const linkFactor = allFactors.find(f => f.strategy === 'email_link');
      if (linkFactor) {
        setVerificationMethod('email_link');
        setVerifying(true);
        await signIn.prepareFirstFactor({
          strategy: 'email_link',
          emailAddressId: linkFactor.emailAddressId,
          redirectUrl: window.location.origin + '/sso-callback'
        });
        return;
      }

      // Fallback
      setError('Additional verification required. Please check your email for a code or link.');
    } else {
      setError('An unexpected error occurred. Please try again.');
    }
  };

  // ==================== HANDLE VERIFICATION ====================
  const handleVerify = async (e) => {
    e.preventDefault();
    if (!verificationCode) return;

    setError('');
    setLoading(true);

    try {
      const result = await signIn.attemptFirstFactor({
        strategy: 'email_code',
        code: verificationCode,
      });

      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId });
        navigate('/dashboard', { replace: true });
      } else {
        handleSignInStatus(result);
      }
    } catch (err) {
      setError(err?.errors?.[0]?.message || 'Invalid verification code');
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

    if (errorCode === 'form_password_incorrect' || errorMessage.toLowerCase().includes('password')) {
      setOauthWarning('If your account was created with Google, please use "Continue with Google".');
      setError('Incorrect password. Please try again.');
    } else if (errorCode === 'form_identifier_not_found') {
      setError('No account found with this email. Please sign up first.');
    } else if (errorCode === 'form_identifier_invalid' || errorCode === 'form_param_format_invalid' || errorMessage.toLowerCase().includes('identifier is invalid')) {
      setError('Please enter a valid email address.');
    } else {
      setError(errorMessage);
    }
  };

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center auth-background">
        <LoadingSpinner text="Authentication loading..." />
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
        <AuthCard
          title={verifying ? 'Two-Step Verification' : 'Welcome Back'}
          subtitle={verifying ? `Enter the code sent to ${email}` : 'Sign in to continue your learning journey'}
        >
          {error && <ErrorAlert message={error} onClose={() => setError('')} />}
          {oauthWarning && !verifying && <InfoAlert message={oauthWarning} icon="🔐" />}

          {!verifying ? (
            <>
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
            </>
          ) : (
            <div className="space-y-6">
              <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 flex items-start gap-3">
                <Mail className="w-5 h-5 text-blue-600 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm text-blue-800 leading-relaxed font-medium">
                    {verificationMethod === 'email_link'
                      ? 'Verification Link Sent'
                      : 'Verification Code Sent'}
                  </p>
                  <p className="text-sm text-blue-700 leading-relaxed">
                    {verificationMethod === 'email_link'
                      ? `We've sent a sign-in link to ${email}. Click the link in your email to continue.`
                      : `We've sent a 6-digit verification code to ${email}.`}
                  </p>
                </div>
              </div>

              {verificationMethod === 'email_code' ? (
                <form onSubmit={handleVerify} className="space-y-4">
                  <VerificationCodeInput
                    length={6}
                    value={verificationCode}
                    onChange={setVerificationCode}
                    disabled={loading}
                  />

                  <AuthButton
                    type="submit"
                    loading={loading}
                    disabled={loading || verificationCode.length < 6}
                  >
                    Verify Code
                  </AuthButton>
                </form>
              ) : (
                <div className="text-center py-4">
                  <div className="inline-flex items-center gap-2 text-blue-600 font-medium">
                    <LoadingSpinner size="sm" inline />
                    <span>Waiting for link click...</span>
                  </div>
                </div>
              )}

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setVerifying(false);
                    setVerificationMethod(null);
                  }}
                  className="text-sm text-slate-600 hover:text-black transition-colors"
                >
                  ← Back to Sign In
                </button>
              </div>
            </div>
          )}
        </AuthCard>
      </div>

      <div className="p-6 text-center">
        <p className="text-xs text-slate-500">By signing in, you agree to our <Link to="/terms" className="text-slate-600 hover:underline">Terms of Service</Link> and <Link to="/privacy" className="text-slate-600 hover:underline">Privacy Policy</Link></p>
      </div>
    </div>
  );
}

