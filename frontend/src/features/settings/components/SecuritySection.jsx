import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useUser, useClerk } from '@clerk/clerk-react';
import { Lock, Check, X, Loader2, AlertCircle, Shield, Eye, EyeOff, Mail } from 'lucide-react';
import {
  clearError,
  clearPasswordChangeSuccess,
} from '../../../store/slices/settingsSlice';

const SecuritySection = () => {
  const dispatch = useDispatch();
  const { user: clerkUser, isLoaded } = useUser();
  const { signOut, session } = useClerk();
  const { loading, error, passwordChangeSuccess } = useSelector(
    (state) => state.settings
  );

  // Password Change State
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPasswords, setShowPasswords] = useState({
    old: false,
    new: false,
    confirm: false,
  });
  const [passwordError, setPasswordError] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Delete Account State
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (passwordChangeSuccess) {
      setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordError('');
      setTimeout(() => dispatch(clearPasswordChangeSuccess()), 5000);
    }
  }, [passwordChangeSuccess, dispatch]);

  useEffect(() => {
    if (error) {
      setTimeout(() => dispatch(clearError()), 5000);
    }
  }, [error, dispatch]);

  // Password Change Handlers
  const handlePasswordChange = (e) => {
    setPasswordForm({ ...passwordForm, [e.target.name]: e.target.value });
    setPasswordError('');
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError('');

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('New passwords do not match');
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters long');
      return;
    }

    setPasswordLoading(true);
    try {
      // Guard: Ensure Clerk is loaded and user exists
      if (!isLoaded || !clerkUser) {
        setPasswordError('User session not available. Please refresh the page.');
        setPasswordLoading(false);
        return;
      }

      // For OAuth users, set password if they don't have one
      if (isGoogleAuth && !hasPassword) {
        // OAuth users can set a password
        await clerkUser.updatePassword({
          newPassword: passwordForm.newPassword,
          signOutOfOtherSessions: false,
        });
      } else {
        // Regular password update
        await clerkUser.updatePassword({
          currentPassword: passwordForm.oldPassword,
          newPassword: passwordForm.newPassword,
        });
      }

      // Clear form on success
      setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      dispatch(clearPasswordChangeSuccess());
      setPasswordLoading(false);
      
      // Show success message
      alert('Password updated successfully!');
    } catch (err) {
      setPasswordError(err.errors?.[0]?.message || err.message || 'Failed to change password');
      setPasswordLoading(false);
    }
  };

  const togglePasswordVisibility = (field) => {
    setShowPasswords({ ...showPasswords, [field]: !showPasswords[field] });
  };

  // Delete Account Handler
  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'Delete account') {
      setDeleteError('Please type "Delete account" exactly to confirm');
      return;
    }

    const confirmed = window.confirm(
      'Are you absolutely sure? This action cannot be undone. All your data will be permanently deleted.'
    );

    if (!confirmed) {
      return;
    }

    setDeleteLoading(true);
    setDeleteError('');

    try {
      // Guard: Ensure Clerk is loaded
      if (!isLoaded || !clerkUser || !session) {
        throw new Error('User session not found. Please refresh the page.');
      }

      // Get Clerk session token
      const token = await session.getToken();
      
      // Delete from MongoDB first
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'}/user/delete`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          credentials: 'include',
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to delete account');
      }

      // Backend handles both MongoDB and Clerk deletion
      // Clear all localStorage and sessionStorage
      localStorage.clear();
      sessionStorage.clear();
      
      // Sign out the user
      await signOut();

      // Redirect to home
      window.location.href = '/';
    } catch (err) {
      console.error('Delete account error:', err);
      setDeleteError(err.message || 'Failed to delete account. Please try again.');
      setDeleteLoading(false);
    }
  };

  // Show loading state while Clerk is initializing
  if (!isLoaded) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <Loader2 className="w-8 h-8 animate-spin text-gray-400 mx-auto mb-2" />
            <p className="text-sm text-gray-500">Loading security settings...</p>
          </div>
        </div>
      </div>
    );
  }

  // Now safe to access Clerk properties after isLoaded check
  const isGoogleAuth = clerkUser?.externalAccounts?.some(account => account.provider === 'google') || false;
  const hasPassword = Boolean(clerkUser?.passwordEnabled);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Security</h2>
      </div>

      {/* Success Message */}
      {passwordChangeSuccess && (
        <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg text-green-800 text-sm">
          <Check className="w-4 h-4" />
          <span>Password changed successfully!</span>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">
          <X className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {/* Change/Set Password Section */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">
          {isGoogleAuth && !hasPassword ? 'Set Password' : 'Password'}
        </h3>
        
        {isGoogleAuth && !hasPassword && (
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-blue-800 text-xs">
            <p>
              You can set a password for your account to enable password-based sign in along with Google authentication.
            </p>
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          {passwordError && (
            <div className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded text-red-800 text-xs">
              <AlertCircle className="w-3 h-3" />
              <span>{passwordError}</span>
            </div>
          )}

            {/* Current Password - only show if user has existing password */}
            {hasPassword && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Current password
                </label>
                <div className="relative">
                  <input
                    type={showPasswords.old ? 'text' : 'password'}
                    name="oldPassword"
                    value={passwordForm.oldPassword}
                    onChange={handlePasswordChange}
                    className="w-full px-3 py-2 pr-10 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                    placeholder="Enter current password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => togglePasswordVisibility('old')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPasswords.old ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* New Password */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                New password
              </label>
              <div className="relative">
                <input
                  type={showPasswords.new ? 'text' : 'password'}
                  name="newPassword"
                  value={passwordForm.newPassword}
                  onChange={handlePasswordChange}
                  className="w-full px-3 py-2 pr-10 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                  placeholder="Enter new password"
                  required
                />
                <button
                  type="button"
                  onClick={() => togglePasswordVisibility('new')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPasswords.new ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Confirm new password
              </label>
              <div className="relative">
                <input
                  type={showPasswords.confirm ? 'text' : 'password'}
                  name="confirmPassword"
                  value={passwordForm.confirmPassword}
                  onChange={handlePasswordChange}
                  className="w-full px-3 py-2 pr-10 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                  placeholder="Confirm new password"
                  required
                />
                <button
                  type="button"
                  onClick={() => togglePasswordVisibility('confirm')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPasswords.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-4 mt-2 border-t border-gray-100">
              {hasPassword && (
                <div className="text-sm text-gray-500">
                  Don't remember your password?{' '}
                  <button
                    type="button"
                    onClick={async () => {
                      if (window.confirm("You will be signed out to reset your password. Continue?")) {
                        try {
                          await signOut();
                        } finally {
                          window.location.href = '/forgot-password';
                        }
                      }
                    }}
                    className="text-blue-600 font-semibold hover:text-blue-800 hover:underline transition-colors"
                  >
                    Forgot password
                  </button>
                </div>
              )}
              <div className="flex justify-end w-full sm:w-auto">
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {passwordLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  Save
                </button>
              </div>
            </div>
          </form>
        </div>

      {/* Delete Account Section */}
      <div className="space-y-4 pt-8 mt-8 border-t border-gray-200">
        <div>
          <h3 className="text-sm font-semibold text-red-600">Danger Zone</h3>
          <p className="text-xs text-gray-600 mt-1">
            Irreversible actions that will permanently affect your account
          </p>
        </div>

        {!showDeleteConfirm ? (
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="px-4 py-2 text-sm font-medium text-red-600 border border-red-300 rounded-lg hover:bg-red-50 transition"
          >
            Delete Account
          </button>
        ) : (
          <div className="border border-red-200 rounded-lg bg-red-50 p-4 space-y-4">
            <div className="flex items-start gap-3 text-sm">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="font-semibold text-red-900">Are you absolutely sure?</p>
                <p className="text-red-800 mt-1 text-xs">
                  This action cannot be undone. This will permanently delete your account and remove all your data from our servers.
                </p>
                <p className="text-red-800 mt-2 text-xs font-medium">
                  Please type <span className="font-bold">Delete account</span> to confirm:
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="flex items-center gap-2 p-2 bg-red-100 border border-red-300 rounded text-red-900 text-xs">
                <X className="w-3 h-3" />
                <span>{deleteError}</span>
              </div>
            )}

            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => {
                setDeleteConfirmText(e.target.value);
                setDeleteError('');
              }}
              className="w-full px-3 py-2 rounded-lg border border-red-300 focus:border-red-500 focus:ring-1 focus:ring-red-500 text-sm"
              placeholder="Type 'Delete account'"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeleteConfirmText('');
                  setDeleteError('');
                }}
                disabled={deleteLoading}
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleteLoading || deleteConfirmText !== 'Delete account'}
                className="px-4 py-2 text-sm font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {deleteLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                Delete My Account
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SecuritySection;
