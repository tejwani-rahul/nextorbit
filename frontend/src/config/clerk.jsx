import { ClerkProvider } from '@clerk/clerk-react';
import { ui } from '@clerk/ui';

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

if (!clerkPublishableKey) {
  throw new Error('Missing Clerk Publishable Key');
}

/**
 * Clerk Provider Wrapper with NextOrbit Custom Styling
 * 
 * Wraps the app with Clerk authentication provider
 * Configures appearance to match NextOrbit design system
 */
export function ClerkProviderWrapper({ children }) {
  return (
    <ClerkProvider
      publishableKey={clerkPublishableKey}
      ui={ui}
      appearance={{
        variables: {
          colorPrimary: '#1e40af', // Blue-700
          colorBackground: '#ffffff',
          colorInputBackground: '#f8fafc',
          colorInputText: '#1e293b',
          colorText: '#0f172a',
          colorTextSecondary: '#64748b',
          colorDanger: '#dc2626',
          colorSuccess: '#16a34a',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '1rem',
          borderRadius: '1rem',
        },
        elements: {
          // Main card styling
          card: 'bg-white/80 backdrop-blur-xl shadow-2xl rounded-3xl border border-slate-200',
          
          // Header styling
          headerTitle: 'text-2xl font-bold text-slate-900',
          headerSubtitle: 'text-slate-600 text-sm mt-1',
          
          // Form elements
          formFieldLabel: 'text-sm font-medium text-slate-700 mb-1.5',
          formFieldInput: 'rounded-xl border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all',
          formFieldInputShowPasswordButton: 'text-slate-500 hover:text-slate-700',
          
          // Buttons
          formButtonPrimary: 
            'bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 ' +
            'text-white font-semibold py-3 rounded-xl transition-all duration-200 ' +
            'shadow-lg hover:shadow-xl transform hover:-translate-y-0.5',
          
          // Social buttons (Google OAuth)
          socialButtons: 'flex flex-col gap-3',
          socialButtonsBlockButton: 
            'border-2 border-slate-200 hover:border-blue-400 hover:bg-blue-50 ' +
            'rounded-xl py-3 transition-all duration-200 font-medium',
          socialButtonsBlockButtonText: 'text-slate-700 font-medium',
          
          // Divider
          dividerLine: 'bg-slate-200',
          dividerText: 'text-slate-500 text-xs uppercase tracking-wider',
          
          // Footer links
          footerActionLink: 'text-blue-600 hover:text-blue-700 font-medium hover:underline transition-colors',
          footerActionText: 'text-slate-600',
          
          // OTP/Verification
          otpCodeFieldInput: 'border-slate-300 focus:border-blue-500 rounded-lg text-center text-lg font-semibold',
          
          // Alert messages
          alert: 'rounded-xl border',
          alertText: 'text-sm',
          
          // Form container
          formContainer: 'space-y-4',
          
          // Root box
          rootBox: 'w-full',
          
          // Internal card
          cardBox: 'shadow-none',
          
          // Form field row
          formFieldRow: 'mb-4',
          
          // Navbar (for account management pages)
          navbar: 'rounded-t-3xl bg-slate-50 border-b border-slate-200',
          
          // Page scrollbox
          pageScrollBox: 'rounded-3xl',
          
          // Identifier
          identityPreview: 'border border-slate-200 rounded-xl p-3 bg-slate-50',
          identityPreviewText: 'text-slate-700',
          
          // Badge
          badge: 'bg-blue-100 text-blue-700 rounded-full px-3 py-1 text-xs font-medium',
        },
        layout: {
          socialButtonsPlacement: 'top',
          socialButtonsVariant: 'blockButton',
          shimmer: false,
        },
      }}
      afterSignOutUrl="/sign-in"
      selectInitialSession={(client) => {
        // Only auto-select session if NOT in password reset flow
        if (window.__isResettingPassword) {
          console.log('[CLERK] Password reset active - preventing session auto-selection');
          return null;
        }
        return client.activeSessions[0] || null;
      }}
    >
      {children}
    </ClerkProvider>
  );
}
