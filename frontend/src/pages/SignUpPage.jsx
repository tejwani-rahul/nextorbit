import { useState, useEffect } from 'react';
import { useSignUp, useAuth as useClerkAuth } from '@clerk/clerk-react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle } from 'lucide-react';
import { AuthInput, AuthButton, GoogleButton, Divider, ErrorAlert, InfoAlert, LoadingSpinner, AuthCard } from '../components/auth/CustomAuthComponents';
import VerificationCodeInput from '../components/auth/VerificationCodeInput';

function getSignUpErrorMessage(error, fallback = 'Sign up failed') {
  const clerkError = error?.errors?.[0];
  const message = clerkError?.message || error?.message || fallback;
  const code = String(clerkError?.code || '').toLowerCase();
  const normalized = `${code} ${message}`.toLowerCase();

  if (normalized.includes('captcha') || normalized.includes('turnstile') || normalized.includes('bot')) {
    return 'Security verification failed. Please disable ad blockers or VPN, refresh the page, and try again.';
  }

  if (normalized.includes('exists') || code === 'form_identifier_exists') {
    return 'This email is already registered. Please sign in.';
  }

  return message;
}


export default function SignUpPage() {
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useClerkAuth();
  const { signUp, setActive } = useSignUp();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [pendingVerification, setPendingVerification] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const isResettingPassword = window.__isResettingPassword === true;
    
    if (isLoaded && isSignedIn && !isResettingPassword) {
      console.log('[SIGN UP PAGE] User already signed in - redirecting to dashboard');
      navigate('/dashboard', { replace: true });
    } else if (isLoaded && isSignedIn && isResettingPassword) {
      console.log('[SIGN UP PAGE] Password reset in progress - ignoring redirect');
    }
  }, [isLoaded, isSignedIn, navigate]);

  const handleEmailSignUp = async (e) => {
    e.preventDefault();
    const trimmedFullName = fullName.trim();
    if (!trimmedFullName || !email || !password) return setError('Please fill all fields');
    if (password.length < 8) return setError('Password must be at least 8 characters');

    setError(''); setLoading(true);
    try {
      const nameParts = trimmedFullName.split(/\s+/);
      await signUp.create({
        emailAddress: email,
        password,
        firstName: nameParts[0] || '',
        lastName: nameParts.slice(1).join(' '),
      });
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setPendingVerification(true);
    } catch (err) {
      setError(getSignUpErrorMessage(err));
    } finally { setLoading(false); }
  };

  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    if (!verificationCode) return setError('Please enter the verification code');
    setError(''); setLoading(true);

    try {
      const result = await signUp.attemptEmailAddressVerification({ code: verificationCode });
      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId });
        setTimeout(() => navigate('/dashboard', { replace: true }), 100);
      } else setError('Verification incomplete. Please try again.');
    } catch (err) {
      const msg = err?.errors?.[0]?.message || 'Invalid verification code';
      setError(msg);
    } finally { setLoading(false); }
  };

  const handleGoogleSignUp = async () => {
    setError(''); setGoogleLoading(true);
    try {
      await signUp.authenticateWithRedirect({ strategy: 'oauth_google', redirectUrl: '/sso-callback', redirectUrlComplete: '/dashboard' });
    } catch (err) {
      setError(getSignUpErrorMessage(err, 'Failed to sign up with Google'));
      setGoogleLoading(false);
    }
  };

  if (!isLoaded) return <div className="min-h-screen flex items-center justify-center auth-background"><LoadingSpinner text="Loading..." /></div>;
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
        <AuthCard title={pendingVerification ? 'Verify Your Email' : 'Create Account'} subtitle={pendingVerification ? `We sent a code to ${email}` : 'Join NextOrbit and start learning'}>
          {error && <ErrorAlert message={error} onClose={() => setError('')} />}

          {!pendingVerification ? (
            <>
              <GoogleButton onClick={handleGoogleSignUp} loading={googleLoading} disabled={loading || googleLoading} type="sign-up" />
              <Divider />
              <form onSubmit={handleEmailSignUp} className="space-y-4">
                <AuthInput id="fullName" label="Full Name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="John Doe" required disabled={loading || googleLoading} />
                <AuthInput id="email" label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" required disabled={loading || googleLoading} />
                <AuthInput id="password" label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" required disabled={loading || googleLoading} />
                <div className="text-xs text-slate-500 space-y-1">
                  <p className="flex items-center gap-2"><CheckCircle className={`w-4 h-4 ${password.length >= 8 ? 'text-green-500' : 'text-slate-300'}`} />At least 8 characters</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div id="clerk-captcha" data-cl-theme="light" data-cl-size="flexible" data-cl-language="auto" />
                </div>
                <AuthButton type="submit" loading={loading} disabled={loading || googleLoading || !fullName || !email || !password}>Sign Up</AuthButton>
              </form>
              <div className="mt-6 text-center">
                <p className="text-sm text-slate-600">Already have an account?{' '}<Link to="/sign-in" className="font-semibold text-black hover:text-slate-700 transition-colors">Sign in</Link></p>
              </div>
            </>
          ) : (
            <form onSubmit={handleVerifyEmail} className="space-y-4 mt-6">
              <InfoAlert message="Check your email for the 6-digit verification code" icon="📧" />
              <VerificationCodeInput length={6} value={verificationCode} onChange={setVerificationCode} disabled={loading} />
              <AuthButton type="submit" loading={loading} disabled={loading || verificationCode.length < 6}>Verify & Continue</AuthButton>
              <div className="mt-4 text-center">
                <button onClick={() => { setPendingVerification(false); setVerificationCode(''); setError(''); }} className="text-sm text-slate-600 hover:text-black transition-colors">← Back to sign up</button>
              </div>
            </form>
          )}
        </AuthCard>
      </div>

      <div className="p-6 text-center"><p className="text-xs text-slate-500">By signing up, you agree to our <Link to="/terms" className="text-slate-600 hover:underline">Terms of Service</Link> and <Link to="/privacy" className="text-slate-600 hover:underline">Privacy Policy</Link></p></div>
    </div>
  );
}
