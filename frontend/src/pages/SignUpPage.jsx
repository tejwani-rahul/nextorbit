import { useState, useEffect, useRef } from 'react';
import { useSignUp, useAuth as useClerkAuth } from '@clerk/clerk-react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle } from 'lucide-react';
import { AuthInput, AuthButton, GoogleButton, Divider, ErrorAlert, InfoAlert, LoadingSpinner, AuthCard } from '../components/auth/CustomAuthComponents';

// Verification code input with 6 squares
function VerificationCodeInput({ length = 6, value, onChange, disabled }) {
  const [codes, setCodes] = useState(Array(length).fill(''));
  const inputs = useRef([]);

  const handleChange = (e, i) => {
    const val = e.target.value.replace(/\D/, ''); // numeric only
    if (!val) return;

    const newCodes = [...codes];
    newCodes[i] = val;
    setCodes(newCodes);
    onChange(newCodes.join(''));

    if (i < length - 1) {
      inputs.current[i + 1].focus();
    }
  };

  const handleKeyDown = (e, i) => {
    if (e.key === 'Backspace' && !codes[i] && i > 0) {
      inputs.current[i - 1].focus();
    }
  };

  return (
    <div className="flex gap-2 justify-center py-2">
      {codes.map((code, i) => (
        <input
          key={i}
          ref={(el) => inputs.current[i] = el}
          value={code}
          onChange={(e) => handleChange(e, i)}
          onKeyDown={(e) => handleKeyDown(e, i)}
          type="text"
          maxLength={1}
          disabled={disabled}
          className="w-12 h-12 text-center text-lg rounded-md border border-gray-300 focus:border-blue-400 focus:ring-1 focus:ring-blue-300 outline-none"
        />
      ))}
    </div>
  );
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
    if (!fullName || !email || !password) return setError('Please fill all fields');
    if (password.length < 8) return setError('Password must be at least 8 characters');

    setError(''); setLoading(true);
    try {
      await signUp.create({ emailAddress: email, password, firstName: fullName.split(' ')[0], lastName: fullName.split(' ').slice(1).join('') });
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setPendingVerification(true);
    } catch (err) {
      const msg = err?.errors?.[0]?.message || 'Sign up failed';
      setError(msg.includes('exists') ? 'This email is already registered. Please sign in.' : msg);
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
    } catch { setError('Failed to sign up with Google'); setGoogleLoading(false); }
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

      <div className="p-6 text-center"><p className="text-xs text-slate-500">By signing up, you agree to our Terms of Service and Privacy Policy</p></div>
    </div>
  );
}
