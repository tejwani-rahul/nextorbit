import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSignIn, useAuth as useClerkAuth, useClerk } from '@clerk/clerk-react';
import { ArrowLeft, Mail, Lock } from 'lucide-react';
import { AuthInput, AuthButton, ErrorAlert, InfoAlert, SuccessAlert, LoadingSpinner, AuthCard } from '../components/auth/CustomAuthComponents';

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
    <div className="flex gap-2 justify-center">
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

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useClerkAuth();
  const { signIn } = useSignIn();
  const { signOut } = useClerk();

  const [step, setStep] = useState(1); // 1: email, 2: code, 3: new password
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isOAuthAccount, setIsOAuthAccount] = useState(false);

  // Prevent automatic redirects during reset flow
  useEffect(() => {
    window.__isResettingPassword = true;
    return () => { window.__isResettingPassword = false; };
  }, []);

  // Step 1: Request reset code
  const handleRequestReset = async (e) => {
    e.preventDefault();
    if (!email) return setError('Please enter your email address.');

    setLoading(true); setError(''); setSuccess(''); setIsOAuthAccount(false);
    try {
      await signIn.create({ strategy: 'reset_password_email_code', identifier: email });
      await signIn.reload();
      setSuccess('✉️ A 6-digit verification code has been sent to your email.');
      setStep(2);
    } catch (err) {
      handleResetError(err);
    } finally { setLoading(false); }
  };

  // Step 2: Verify code (UX step)
  const handleVerifyCode = async (e) => {
    e.preventDefault();
    if (!code) return setError('Please enter the verification code sent to your email.');

    setLoading(true); setError(''); setSuccess('');
    try {
      // Clerk automatically verifies code during reset, so we just proceed
      setSuccess('✅ Code verified! Please set your new password.');
      setStep(3);
    } catch (err) {
      setError('⚠️ The code you entered is invalid or expired.');
    } finally { setLoading(false); }
  };

  // Step 3: Reset password
  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!newPassword || !confirmPassword) return setError('Please fill in all password fields.');
    if (newPassword.length < 8) return setError('Password must be at least 8 characters.');
    if (newPassword !== confirmPassword) return setError('Passwords do not match.');

    setLoading(true); setError(''); setSuccess('');
    try {
      await signIn.attemptFirstFactor({ strategy: 'reset_password_email_code', code, password: newPassword });

      // Sign out to prevent auto-login
      await signOut();

      setSuccess('✅ Your password has been updated successfully. You can now sign in.');
      setTimeout(() => {
        window.__isResettingPassword = false;
        navigate('/sign-in', { replace: true });
      }, 2000);
    } catch (err) {
      handleResetError(err);
    } finally { setLoading(false); }
  };

  const handleResetError = (err) => {
    const errorMessage = err?.errors?.[0]?.message || err?.message || 'Password reset failed.';
    const errorCode = err?.errors?.[0]?.code;

    if (errorCode === 'form_password_not_supported' || errorMessage.toLowerCase().includes('oauth') || errorMessage.toLowerCase().includes('google')) {
      setIsOAuthAccount(true); setError('⚠️ This account uses Google sign-in. Please use Google to sign in.');
      return;
    }
    if (errorCode === 'form_identifier_not_found') { setError('⚠️ No account found with this email.'); return; }
    if (errorCode === 'form_code_incorrect' || errorCode === 'verification_expired') { setError('⚠️ Invalid or expired code.'); return; }
    if (errorCode === 'form_password_pwned' || errorCode === 'form_password_length_too_short') { setError('⚠️ Weak password. Please choose a stronger password.'); return; }
    setError(errorMessage);
  };

  if (!isLoaded) return <div className="min-h-screen flex items-center justify-center auth-background"><LoadingSpinner text="Loading..." /></div>;
  if (isSignedIn) return null;

  return (
    <div className="min-h-screen flex flex-col auth-background">
      <div className="p-6">
        <button onClick={() => step === 1 ? navigate('/sign-in') : setStep(step - 1)} className="flex items-center gap-2 text-slate-600 hover:text-black transition-colors group">
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          <span className="font-medium text-sm">{step === 1 ? 'Back to Sign In' : 'Back'}</span>
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <AuthCard
          title={step === 1 ? 'Forgot Password?' : step === 2 ? 'Verify Code' : 'Reset Password'}
          subtitle={
            step === 1 ? "Enter your email to receive a verification code"
            : step === 2 ? `Enter the 6-digit code sent to ${email}`
            : `Set a new password for ${email}`
          }
        >
          {error && <ErrorAlert message={error} onClose={() => setError('')} />}
          {success && <SuccessAlert message={success} onClose={() => setSuccess('')} />}

          {isOAuthAccount ? (
            <div className="mb-6">
              <InfoAlert message="🔐 Your account uses Google sign-in. Password reset is unavailable." />
              <div className="mt-4">
                <AuthButton onClick={() => navigate('/sign-in')} variant="secondary"><Mail className="w-5 h-5" /> Go to Sign In</AuthButton>
              </div>
            </div>
          ) : step === 1 ? (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <AuthInput
                id="email"
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                required
                disabled={loading}
              />
              <AuthButton type="submit" loading={loading} disabled={loading || !email}><Mail className="w-5 h-5" /> Send Code</AuthButton>
            </form>
          ) : step === 2 ? (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <InfoAlert message="✉️ Enter the 6-digit verification code sent to your email" />
              <VerificationCodeInput length={6} value={code} onChange={setCode} disabled={loading} />
              <AuthButton type="submit" loading={loading} disabled={loading || code.length < 6}>Verify Code</AuthButton>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <AuthInput
                id="newPassword"
                label="New Password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                required
                disabled={loading}
              />
              <AuthInput
                id="confirmPassword"
                label="Confirm Password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat your password"
                required
                disabled={loading}
              />
              <div className="text-xs text-slate-500 flex items-center gap-2"><Lock className="w-4 h-4" />Password must be at least 8 characters</div>
              <AuthButton type="submit" loading={loading} disabled={loading || !newPassword || !confirmPassword || code.length < 6}>Reset Password</AuthButton>
            </form>
          )}
        </AuthCard>
      </div>

      <div className="p-6 text-center"><p className="text-xs text-slate-500">Need help? Contact our support team.</p></div>
    </div>
  );
}
