import { useState, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useUser, useClerk } from '@clerk/clerk-react';
import { Camera, Mail, Check, X, Loader2, AlertCircle, User as UserIcon, Lock } from 'lucide-react';
import {
  updateUserProfile,
  selectUser,
  selectAuthLoading,
  selectAuthError,
  clearAuthError,
} from '../../store/slices/authSlice';
import useAuth from '../../hooks/useAuth';
import apiClient from '../../api/axios';

const ProfileSection = () => {
  const dispatch = useDispatch();
  const { user: clerkUser, isLoaded } = useUser();
  const { session } = useClerk();
  const { user, loading: authLoading } = useAuth();
  const error = useSelector(selectAuthError);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    profilePhoto: '',
  });
  const [isEditingName, setIsEditingName] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [updateSuccess, setUpdateSuccess] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const loading = authLoading || photoUploading;

  // Email change state
  const [isAddingEmail, setIsAddingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [showVerification, setShowVerification] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
  const [pendingEmailAddress, setPendingEmailAddress] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isLoaded && (user || clerkUser)) {
      setFormData({
        name: user?.fullName || clerkUser?.fullName || '',
        email: user?.email || clerkUser?.primaryEmailAddress?.emailAddress || '',
        profilePhoto: user?.profilePhoto || clerkUser?.imageUrl || '',
      });
    }
  }, [user, clerkUser, isLoaded]);

  useEffect(() => {
    if (updateSuccess) {
      setTimeout(() => setUpdateSuccess(false), 3000);
    }
  }, [updateSuccess]);

  useEffect(() => {
    if (error) {
      setTimeout(() => dispatch(clearAuthError()), 5000);
    }
  }, [error, dispatch]);

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const getNameParts = (fullName = '') => {
    const parts = fullName.trim().split(' ').filter(Boolean);
    return {
      firstName: parts[0] || '',
      lastName: parts.slice(1).join(' ') || '',
    };
  };

  const createFileFromImageUrl = async (imageUrl) => {
    if (!imageUrl) return null;

    const response = await fetch(imageUrl, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error('Failed to fetch current profile image snapshot');
    }

    const blob = await response.blob();
    const contentType = blob.type || 'image/jpeg';
    const extension = contentType.includes('png') ? 'png' : 'jpg';

    return new File([blob], `profile-snapshot.${extension}`, { type: contentType });
  };

  const captureCurrentPhotoSnapshot = async () => {
    if (!clerkUser) return { hadCustomImage: false, previousPhotoFile: null };

    const hadCustomImage = Boolean(clerkUser.hasImage);
    const currentPhotoUrl = clerkUser.imageUrl || '';

    if (!hadCustomImage || !currentPhotoUrl) {
      return { hadCustomImage, previousPhotoFile: null };
    }

    const previousPhotoFile = await createFileFromImageUrl(currentPhotoUrl);
    return { hadCustomImage, previousPhotoFile };
  };

  const rollbackClerkPhoto = async ({ hadCustomImage, previousPhotoFile }) => {
    if (!clerkUser) return;

    if (hadCustomImage && previousPhotoFile) {
      await clerkUser.setProfileImage({ file: previousPhotoFile });
      await clerkUser.reload();
      return;
    }

    await clerkUser.setProfileImage({ file: null });
    await clerkUser.reload();
  };

  const ensureBackendAvailable = async () => {
    await apiClient.get('/auth/me');
  };

  // Auto-save profile photo on selection
  const handlePhotoChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    let rollbackSnapshot = { hadCustomImage: false, previousPhotoFile: null };
    let hasMutatedClerkImage = false;

    setPhotoFile(file);
    setUpdateSuccess(false);
    dispatch(clearAuthError());
    const reader = new FileReader();
    reader.onloadend = () => {
      setPhotoPreview(reader.result);
    };
    reader.readAsDataURL(file);

    // Auto-upload photo to Clerk
    setPhotoUploading(true);
    try {
      // Guard: Ensure Clerk is loaded
      if (!isLoaded || !clerkUser) {
        throw new Error('User not loaded. Please refresh the page.');
      }

      // Avoid mutating Clerk when backend is unavailable
      await ensureBackendAvailable();

      rollbackSnapshot = await captureCurrentPhotoSnapshot();
      if (rollbackSnapshot.hadCustomImage && !rollbackSnapshot.previousPhotoFile) {
        throw new Error('Could not prepare rollback snapshot. Please try again.');
      }

      // Upload directly to Clerk using setProfileImage
      await clerkUser.setProfileImage({ file });
      hasMutatedClerkImage = true;

      // Wait a moment for Clerk to process
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Get the updated image URL from Clerk
      await clerkUser.reload();
      const newImageUrl = clerkUser.imageUrl;

      // Upload flow must produce a non-empty Clerk image URL.
      // If it does not, treat it as a failed mutation and rollback.
      if (!newImageUrl) {
        throw new Error('Profile image upload did not finish correctly. Please try again.');
      }

      // Update MongoDB with new image URL
      await dispatch(
        updateUserProfile({
          profilePhoto: newImageUrl,
        })
      ).unwrap();

      setFormData((prev) => ({
        ...prev,
        profilePhoto: newImageUrl,
      }));

      setUpdateSuccess(true);
      setPhotoPreview(null);
      setPhotoFile(null);
    } catch (error) {
      console.error('Photo upload failed:', error);
      try {
        if (hasMutatedClerkImage) {
          await rollbackClerkPhoto(rollbackSnapshot);
        }
      } catch (rollbackError) {
        console.error('Photo rollback failed:', rollbackError);
      }
      setPhotoPreview(null);
      setPhotoFile(null);
      alert(error.message || 'Failed to upload photo. Please try again.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleRemovePhoto = async () => {
    setUpdateSuccess(false);
    dispatch(clearAuthError());
    setPhotoUploading(true);
    let rollbackSnapshot = { hadCustomImage: false, previousPhotoFile: null };
    let hasMutatedClerkImage = false;

    try {
      // Guard: Ensure Clerk is loaded
      if (!isLoaded || !clerkUser) {
        throw new Error('User not loaded. Please refresh the page.');
      }

      // Avoid mutating Clerk when backend is unavailable
      await ensureBackendAvailable();

      rollbackSnapshot = await captureCurrentPhotoSnapshot();
      if (rollbackSnapshot.hadCustomImage && !rollbackSnapshot.previousPhotoFile) {
        throw new Error('Could not prepare rollback snapshot. Please try again.');
      }

      await clerkUser.setProfileImage({ file: null });
      hasMutatedClerkImage = true;

      // Wait a moment for Clerk to process
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Reload and persist Clerk default image URL in MongoDB
      await clerkUser.reload();
      const defaultImageUrl = clerkUser.imageUrl || '';

      await dispatch(
        updateUserProfile({
          profilePhoto: defaultImageUrl,
        })
      ).unwrap();

      setFormData((prev) => ({
        ...prev,
        profilePhoto: defaultImageUrl,
      }));
      setPhotoPreview(null);
      setPhotoFile(null);
      setUpdateSuccess(true);
    } catch (error) {
      console.error('Photo remove failed:', error);
      try {
        if (hasMutatedClerkImage) {
          await rollbackClerkPhoto(rollbackSnapshot);
        }
      } catch (rollbackError) {
        console.error('Photo rollback after remove failed:', rollbackError);
      }
      alert(error.message || 'Failed to remove photo. Please try again.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleNameSubmit = async (e) => {
    e.preventDefault();
    setUpdateSuccess(false);
    let previousNameParts = null;
    let hasMutatedClerkName = false;

    try {
      // Guard: Ensure Clerk is loaded
      if (!isLoaded || !clerkUser) {
        console.error('Clerk not loaded or user not found');
        return;
      }

      // Avoid mutating Clerk when backend is unavailable
      await ensureBackendAvailable();

      const nameParts = formData.name.trim().split(' ');
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ') || '';
      const clerkCurrentFullName = clerkUser.fullName || `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim();
      previousNameParts = getNameParts(clerkCurrentFullName);

      // Update Clerk profile first
      await clerkUser.update({
        firstName,
        lastName,
      });
      hasMutatedClerkName = true;

      // Update MongoDB and Redux
      await dispatch(
        updateUserProfile({
          fullName: formData.name,
        })
      ).unwrap();

      setUpdateSuccess(true);
      setIsEditingName(false);
    } catch (error) {
      console.error('Name update failed:', error);
      try {
        if (isLoaded && clerkUser && hasMutatedClerkName && previousNameParts) {
          await clerkUser.update({
            firstName: previousNameParts.firstName,
            lastName: previousNameParts.lastName,
          });
        }
      } catch (rollbackError) {
        console.error('Name rollback failed:', rollbackError);
      }
      alert(error.message || 'Failed to update name. Please try again.');
    }
  };

  const handleCancelNameEdit = () => {
    setFormData({
      ...formData,
      name: user?.fullName || clerkUser?.fullName || '',
    });
    setIsEditingName(false);
    dispatch(clearAuthError());
  };

  // Email change handlers
  const handleStartEmailAdd = () => {
    setIsAddingEmail(true);
    setNewEmail('');
    setVerificationCode('');
    setShowVerification(false);
    setEmailError('');
  };

  const handleCancelEmailAdd = () => {
    setIsAddingEmail(false);
    setNewEmail('');
    setVerificationCode('');
    setShowVerification(false);
    setEmailError('');
    setPendingEmailAddress(null);
  };

  const handleRequestEmailVerification = async (e) => {
    e.preventDefault();
    setEmailError('');
    setEmailLoading(true);

    try {
      // Guard: Ensure Clerk is loaded
      if (!isLoaded || !clerkUser) {
        setEmailError('User session not available. Please refresh the page.');
        setEmailLoading(false);
        return;
      }

      // Create new email address in Clerk
      const emailAddress = await clerkUser.createEmailAddress({
        email: newEmail,
      });

      // Store ONLY the ID (not the Clerk object)
      setPendingEmailAddress({ id: emailAddress.id });

      // Prepare verification - Clerk sends 6-digit code
      await emailAddress.prepareVerification({ strategy: 'email_code' });

      setShowVerification(true);
      setEmailLoading(false);
    } catch (err) {
      setEmailError(err.errors?.[0]?.message || 'Failed to send verification code');
      setEmailLoading(false);
    }
  };

  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    setEmailError('');
    setEmailLoading(true);

    try {
      // Guard: Ensure Clerk is loaded
      if (!isLoaded || !clerkUser || !pendingEmailAddress) {
        setEmailError('Email verification session expired. Please try again.');
        setEmailLoading(false);
        return;
      }

      // Get the email address object from Clerk's emailAddresses array
      const emailAddressObj = clerkUser.emailAddresses?.find(e => e.id === pendingEmailAddress.id);
      
      if (!emailAddressObj) {
        setEmailError('Email not found. Please try again.');
        setEmailLoading(false);
        return;
      }

      // Verify the email with the code
      await emailAddressObj.attemptVerification({
        code: verificationCode,
      });

      // Set as primary email in Clerk
      await clerkUser.update({
        primaryEmailAddressId: pendingEmailAddress.id,
      });

      // Sync to backend MongoDB
      await dispatch(
        updateUserProfile({
          email: newEmail,
        })
      ).unwrap();

      // Success - reset all states
      setIsAddingEmail(false);
      setNewEmail('');
      setVerificationCode('');
      setShowVerification(false);
      setPendingEmailAddress(null);
      setEmailLoading(false);
      setUpdateSuccess(true);

      // Update local form data
      setFormData({ ...formData, email: newEmail });
    } catch (err) {
      setEmailError(err.errors?.[0]?.message || err.message || 'Failed to verify email');
      setEmailLoading(false);
    }
  };

  // Show loading state while Clerk is initializing
  if (!isLoaded) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <Loader2 className="w-8 h-8 animate-spin text-gray-400 mx-auto mb-2" />
            <p className="text-sm text-gray-500">Loading profile...</p>
          </div>
        </div>
      </div>
    );
  }

  // Now safe to access Clerk properties after isLoaded check
  const currentPhoto = photoPreview || formData.profilePhoto || clerkUser?.imageUrl;
  const isGoogleAuth = clerkUser?.externalAccounts?.some(account => account.provider === 'google') || false;
  
  // Split name into first and last for Clerk-style display
  const nameParts = formData.name?.trim().split(' ') || [];
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Profile details</h2>
      </div>

      {/* Success Message */}
      {updateSuccess && (
        <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg text-green-800 text-sm">
          <Check className="w-4 h-4" />
          <span>Profile updated successfully!</span>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm">
          <X className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {/* Profile Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">Profile</h3>
          <button
            onClick={() => setIsEditingName(!isEditingName)}
            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            {isEditingName ? 'Cancel' : 'Update profile'}
          </button>
        </div>

        {/* Profile Display/Edit Card */}
        <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
          <div className="p-4 flex items-center gap-4">
            <div className="relative">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center">
                {currentPhoto ? (
                  <img src={currentPhoto} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-white text-lg font-semibold">
                    {firstName?.charAt(0)?.toUpperCase() || 'U'}
                  </span>
                )}
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900">{formData.name || 'Your Name'}</p>
            </div>
          </div>

          {/* Dropdown Edit Form */}
          {isEditingName && (
            <div className="border-t border-gray-200 bg-gray-50 p-4 space-y-4">
              <form onSubmit={handleNameSubmit} className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-16 h-16 rounded-full overflow-hidden bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center">
                      {currentPhoto ? (
                        <img src={currentPhoto} alt="Profile" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-white text-xl font-semibold">
                          {firstName?.charAt(0)?.toUpperCase() || 'U'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor="photo-upload"
                      className="text-sm text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                    >
                      {photoUploading ? 'Uploading...' : 'Upload'}
                    </label>
                    <input
                      ref={fileInputRef}
                      id="photo-upload"
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="hidden"
                      disabled={photoUploading}
                    />
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="text-sm text-red-600 hover:text-red-700 font-medium block"
                      disabled={!currentPhoto || photoUploading}
                    >
                      Remove
                    </button>
                    <p className="text-xs text-gray-500">Recommended size 1:1, up to 10MB.</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      First name
                    </label>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => {
                        const newFirstName = e.target.value;
                        setFormData({ ...formData, name: `${newFirstName} ${lastName}`.trim() });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                      placeholder="First name"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Last name
                    </label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => {
                        const newLastName = e.target.value;
                        setFormData({ ...formData, name: `${firstName} ${newLastName}`.trim() });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                      placeholder="Last name"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleCancelNameEdit}
                    disabled={loading}
                    className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || photoUploading}
                    className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {loading && <Loader2 className="w-3 h-3 animate-spin" />}
                    Save
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Email Addresses Section */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Email addresses</h3>

        {/* Email Display */}
        <div className="border border-gray-200 rounded-lg bg-white divide-y divide-gray-200">
          <div className="p-4 flex items-center justify-between">
            <div className="flex-1">
              <p className="text-sm text-gray-900">{formData.email}</p>
              <p className="text-xs text-gray-500 mt-0.5">Primary</p>
            </div>
            <button className="text-gray-400 hover:text-gray-600">
              <span className="text-lg">⋯</span>
            </button>
          </div>
        </div>

        {/* Add Email Button */}
        {!isAddingEmail && (
          <button
            type="button"
            onClick={handleStartEmailAdd}
            className="text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1"
          >
            <span className="text-lg">+</span> Add email address
          </button>
        )}

        {/* Add Email Dropdown Card */}
        {isAddingEmail && !showVerification && (
          <div className="border border-gray-200 rounded-lg bg-white p-4 space-y-4">
            <h4 className="font-semibold text-gray-900 text-sm">Add email address</h4>
            <p className="text-sm text-gray-600">
              You'll need to verify this email address before it can be added to your account.
            </p>

            {emailError && (
              <div className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded text-red-800 text-xs">
                <AlertCircle className="w-3 h-3" />
                <span>{emailError}</span>
              </div>
            )}

            <form onSubmit={handleRequestEmailVerification} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email address
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                  placeholder="Enter your email address"
                  required
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancelEmailAdd}
                  disabled={emailLoading}
                  className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailLoading}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {emailLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  Add
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Verification Code Card */}
        {isAddingEmail && showVerification && (
          <div className="border border-gray-200 rounded-lg bg-white p-4 space-y-4">
            <h4 className="font-semibold text-gray-900 text-sm">Verify email address</h4>
            
            {emailError && (
              <div className="flex items-center gap-2 p-2 bg-red-50 border border-red-200 rounded text-red-800 text-xs">
                <AlertCircle className="w-3 h-3" />
                <span>{emailError}</span>
              </div>
            )}

            <div className="p-3 bg-blue-50 border border-blue-200 rounded text-blue-800 text-xs">
              <p>
                A verification code has been sent to <strong>{newEmail}</strong>
              </p>
            </div>

            <form onSubmit={handleVerifyEmail} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Verification code
                </label>
                <input
                  type="text"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                  placeholder="Enter code"
                  maxLength={6}
                  required
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancelEmailAdd}
                  disabled={emailLoading}
                  className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailLoading || verificationCode.length !== 6}
                  className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {emailLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  Verify
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Connected Accounts */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Connected accounts</h3>
        
        <div className="border border-gray-200 rounded-lg bg-white">
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {isGoogleAuth ? (
                <>
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">Google</p>
                    <p className="text-xs text-gray-500">{formData.email}</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="w-8 h-8 bg-gray-100 rounded flex items-center justify-center">
                    <Lock className="w-4 h-4 text-gray-600" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">Password</p>
                    <p className="text-xs text-gray-500">Email & password authentication</p>
                  </div>
                </>
              )}
            </div>
            <button className="text-gray-400 hover:text-gray-600">
              <span className="text-lg">⋯</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfileSection;
