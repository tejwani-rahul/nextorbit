import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState } from 'react';

/**
 * Custom Authentication UI Components
 * 
 * Reusable, modern, and accessible components for custom Clerk authentication
 * Design: Minimalistic, clean, consistent with NextOrbit theme
 */

// ==================== INPUT FIELD ====================
export function AuthInput({ 
  label, 
  type = 'text', 
  value, 
  onChange, 
  error, 
  placeholder,
  disabled = false,
  required = false,
  autoComplete,
  id
}) {
  const [showPassword, setShowPassword] = useState(false);
  const inputType = type === 'password' && showPassword ? 'text' : type;

  return (
    <div className="mb-4">
      {label && (
        <label 
          htmlFor={id}
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type={inputType}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete={autoComplete}
          required={required}
          className={`
            w-full px-4 py-3 rounded-xl border transition-all duration-200
            focus:outline-none focus:ring-2
            disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed
            ${error 
              ? 'border-red-300 focus:border-red-500 focus:ring-red-200' 
              : 'border-slate-200 focus:border-blue-500 focus:ring-blue-200'
            }
          `}
        />
        {type === 'password' && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
            tabIndex={-1}
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        )}
      </div>
      {error && (
        <p className="mt-1.5 text-sm text-red-600 flex items-center gap-1">
          <span>⚠</span> {error}
        </p>
      )}
    </div>
  );
}

// ==================== PRIMARY BUTTON ====================
export function AuthButton({ 
  children, 
  onClick, 
  type = 'button',
  variant = 'primary', 
  disabled = false,
  loading = false,
  fullWidth = true,
  className = ''
}) {
  const baseStyles = 'font-semibold py-3 px-6 rounded-xl transition-all duration-200 flex items-center justify-center gap-2';
  
  const variants = {
    primary: `
      bg-black hover:bg-slate-800 text-white
      disabled:bg-slate-300 disabled:cursor-not-allowed
      shadow-lg hover:shadow-xl transform hover:-translate-y-0.5
      active:translate-y-0
    `,
    secondary: `
      bg-white hover:bg-slate-50 text-slate-700 border-2 border-slate-200
      hover:border-slate-300 disabled:bg-slate-100 disabled:cursor-not-allowed
    `,
    ghost: `
      bg-transparent hover:bg-slate-50 text-slate-600 hover:text-slate-900
      disabled:text-slate-400 disabled:cursor-not-allowed
    `
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`
        ${baseStyles}
        ${variants[variant]}
        ${fullWidth ? 'w-full' : ''}
        ${className}
      `}
    >
      {loading && <Loader2 className="w-5 h-5 animate-spin" />}
      {children}
    </button>
  );
}

// ==================== GOOGLE OAUTH BUTTON ====================
export function GoogleButton({ onClick, disabled = false, loading = false, type = 'sign-in' }) {
  const text = type === 'sign-in' ? 'Continue with Google' : 'Sign up with Google';
  
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className="
        w-full flex items-center justify-center gap-3 px-6 py-3 
        bg-white hover:bg-slate-50 border-2 border-slate-200 hover:border-slate-300
        rounded-xl font-semibold text-slate-700 transition-all duration-200
        disabled:bg-slate-100 disabled:cursor-not-allowed
        shadow-sm hover:shadow-md
      "
    >
      {loading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : (
        <svg width="20" height="20" viewBox="0 0 48 48">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
        </svg>
      )}
      <span>{text}</span>
    </button>
  );
}

// ==================== DIVIDER WITH TEXT ====================
export function Divider({ text = 'OR' }) {
  return (
    <div className="flex items-center gap-4 my-6">
      <div className="flex-1 h-px bg-slate-200"></div>
      <span className="text-sm text-slate-400 font-medium">{text}</span>
      <div className="flex-1 h-px bg-slate-200"></div>
    </div>
  );
}

// ==================== ERROR ALERT ====================
export function ErrorAlert({ message, onClose }) {
  if (!message) return null;

  return (
    <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 animate-fadeIn">
      <span className="text-red-500 text-xl">⚠</span>
      <div className="flex-1">
        <p className="text-sm text-red-800 font-medium">{message}</p>
      </div>
      {onClose && (
        <button
          onClick={onClose}
          className="text-red-400 hover:text-red-600 transition-colors"
          aria-label="Close error"
        >
          ✕
        </button>
      )}
    </div>
  );
}

// ==================== SUCCESS ALERT ====================
export function SuccessAlert({ message, onClose }) {
  if (!message) return null;

  return (
    <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-xl flex items-start gap-3 animate-fadeIn">
      <span className="text-green-500 text-xl">✓</span>
      <div className="flex-1">
        <p className="text-sm text-green-800 font-medium">{message}</p>
      </div>
      {onClose && (
        <button
          onClick={onClose}
          className="text-green-400 hover:text-green-600 transition-colors"
          aria-label="Close success message"
        >
          ✕
        </button>
      )}
    </div>
  );
}

// ==================== INFO ALERT ====================
export function InfoAlert({ message, icon = 'ℹ' }) {
  if (!message) return null;

  return (
    <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-3 animate-fadeIn">
      <span className="text-blue-500 text-xl">{icon}</span>
      <div className="flex-1">
        <p className="text-sm text-blue-800">{message}</p>
      </div>
    </div>
  );
}

// ==================== LOADING SPINNER ====================
export function LoadingSpinner({ text = 'Loading...', size = 'md', inline = false }) {
  const sizes = {
    sm: 'w-5 h-5',
    md: 'w-10 h-10',
    lg: 'w-16 h-16'
  };

  if (inline) {
    return <Loader2 className={`${sizes[size]} text-current animate-spin`} />;
  }

  return (
    <div className="flex flex-col items-center justify-center py-12">
      <Loader2 className={`${sizes[size]} text-black animate-spin mb-4`} />
      {text && <p className="text-slate-600 text-sm">{text}</p>}
    </div>
  );
}

// ==================== AUTH CARD WRAPPER ====================
export function AuthCard({ children, title, subtitle }) {
  return (
    <div className="w-full max-w-md mx-auto">
      <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl border border-slate-200 p-8">
        {(title || subtitle) && (
          <div className="mb-8 text-center">
            {title && (
              <h1 className="text-3xl font-bold text-slate-900 mb-2">
                {title}
              </h1>
            )}
            {subtitle && (
              <p className="text-slate-600 text-sm">
                {subtitle}
              </p>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
