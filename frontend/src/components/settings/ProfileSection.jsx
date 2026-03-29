import { useState, useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { useUser } from '@clerk/clerk-react';
import { Check, X, Loader2, AlertCircle, Lock, Pencil, Camera, Upload, Trash2 } from 'lucide-react';
import {
  updateUserProfile,
  clearAuthError,
} from '../../store/slices/authSlice';
import useAuth from '../../hooks/useAuth';
import apiClient from '../../api/axios';

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

const ProfileSection = () => {
  const dispatch = useDispatch();
  const { user: clerkUser, isLoaded } = useUser();
  const { user } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    username: '',
    bio: '',
    email: '',
    profilePhoto: '',
  });
  const [editingField, setEditingField] = useState(null);
  const [draftValues, setDraftValues] = useState({
    name: '',
    username: '',
    bio: '',
  });
  const [fieldStatus, setFieldStatus] = useState({
    name: { loading: false, error: '' },
    username: { loading: false, error: '' },
    bio: { loading: false, error: '' },
  });
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [updateSuccess, setUpdateSuccess] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);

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
      const hydratedName = user?.fullName || clerkUser?.fullName || '';
      const hydratedUsername = user?.username || '';
      const hydratedBio = user?.bio || '';
      setFormData({
        name: hydratedName,
        username: hydratedUsername,
        bio: hydratedBio,
        email: user?.email || clerkUser?.primaryEmailAddress?.emailAddress || '',
        profilePhoto: user?.profilePhoto || clerkUser?.imageUrl || '',
      });
      setDraftValues({
        name: hydratedName,
        username: hydratedUsername,
        bio: hydratedBio,
      });
    }
  }, [user, clerkUser, isLoaded]);

  useEffect(() => {
    if (updateSuccess) {
      setTimeout(() => setUpdateSuccess(false), 3000);
    }
  }, [updateSuccess]);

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

  const updateFieldStatus = (field, patch) => {
    setFieldStatus((prev) => ({
      ...prev,
      [field]: {
        ...prev[field],
        ...patch,
      },
    }));
  };

  const startEditingField = (field) => {
    setEditingField(field);
    setDraftValues((prev) => ({
      ...prev,
      [field]: formData[field] || '',
    }));
    updateFieldStatus(field, { error: '' });
  };

  const cancelEditingField = (field) => {
    setDraftValues((prev) => ({
      ...prev,
      [field]: formData[field] || '',
    }));
    updateFieldStatus(field, { error: '', loading: false });
    if (editingField === field) {
      setEditingField(null);
    }
    dispatch(clearAuthError());
  };

  const saveField = async (field) => {
    if (fieldStatus[field]?.loading) return;

    setUpdateSuccess(false);
    updateFieldStatus(field, { loading: true, error: '' });
    dispatch(clearAuthError());

    try {
      await ensureBackendAvailable();

      if (field === 'name') {
        const sanitizedName = (draftValues.name || '').trim();
        if (!sanitizedName) {
          throw new Error('Name cannot be empty.');
        }

        if (!isLoaded || !clerkUser) {
          throw new Error('User not loaded. Please refresh the page.');
        }

        const nameParts = sanitizedName.split(' ');
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ') || '';
        const clerkCurrentFullName = clerkUser.fullName || `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim();
        const previousNameParts = getNameParts(clerkCurrentFullName);
        let hasMutatedClerkName = false;

        try {
          await clerkUser.update({ firstName, lastName });
          hasMutatedClerkName = true;

          await dispatch(updateUserProfile({ fullName: sanitizedName })).unwrap();
        } catch (error) {
          if (hasMutatedClerkName) {
            try {
              await clerkUser.update({
                firstName: previousNameParts.firstName,
                lastName: previousNameParts.lastName,
              });
            } catch (rollbackError) {
              console.error('Name rollback failed:', rollbackError);
            }
          }
          throw error;
        }

        setFormData((prev) => ({ ...prev, name: sanitizedName }));
        setDraftValues((prev) => ({ ...prev, name: sanitizedName }));
      }

      if (field === 'username') {
        const sanitizedUsername = (draftValues.username || '').trim().toLowerCase();
        if (!USERNAME_PATTERN.test(sanitizedUsername)) {
          throw new Error('Username must be 3-30 characters and contain only lowercase letters, numbers, and underscores.');
        }

        await dispatch(updateUserProfile({ username: sanitizedUsername })).unwrap();
        setFormData((prev) => ({ ...prev, username: sanitizedUsername }));
        setDraftValues((prev) => ({ ...prev, username: sanitizedUsername }));
      }

      if (field === 'bio') {
        const sanitizedBio = (draftValues.bio || '').trim();
        if (sanitizedBio.length > 160) {
          throw new Error('Bio must be 160 characters or less.');
        }

        await dispatch(updateUserProfile({ bio: sanitizedBio })).unwrap();
        setFormData((prev) => ({ ...prev, bio: sanitizedBio }));
        setDraftValues((prev) => ({ ...prev, bio: sanitizedBio }));
      }

      setEditingField(null);
      setUpdateSuccess(true);
    } catch (error) {
      const backendMessage = error?.response?.data?.message;
      const statusCode = error?.response?.status;
      let localMessage = backendMessage || error?.message || 'Failed to update field.';

      if (field === 'username' && statusCode === 409) {
        localMessage = backendMessage || 'This username is already taken. Please choose a different one.';
      }

      updateFieldStatus(field, { error: localMessage });
    } finally {
      updateFieldStatus(field, { loading: false });
    }
  };

  const handleFieldKeyDown = (field) => (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditingField(field);
      return;
    }

    if (event.key === 'Enter' && (field !== 'bio' || !event.shiftKey)) {
      event.preventDefault();
      saveField(field);
    }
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
  const profileInitial = formData.name?.trim()?.charAt(0)?.toUpperCase() || 'U';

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

      {/* Profile Section */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Profile</h3>

        <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
          <div className="p-6 flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <div className="relative group">
              <div className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center ring-4 ring-white shadow-lg transition-opacity ${photoUploading ? 'opacity-50' : ''}`}>
                {currentPhoto ? (
                  <img src={currentPhoto} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-white text-3xl font-semibold">
                    {profileInitial}
                  </span>
                )}
              </div>
              <label 
                htmlFor="photo-upload" 
                className={`absolute bottom-0 right-0 p-2.5 bg-white rounded-full shadow border border-gray-100 cursor-pointer hover:bg-gray-50 transition-all hover:scale-105 text-gray-600 hover:text-blue-600 ${photoUploading ? 'pointer-events-none opacity-50' : ''}`}
                title="Update photo"
              >
                <Camera className="w-5 h-5" />
              </label>
            </div>
            
            <div className="flex-1 text-center sm:text-left flex flex-col justify-center h-full pt-1 sm:pt-3">
              <h3 className="text-base font-semibold text-gray-900">Profile picture</h3>
              <p className="text-sm text-gray-500 mt-1 mb-4">PNG, JPG or GIF. Recommended size 1:1, up to 10MB.</p>
              
              <div className="flex items-center justify-center sm:justify-start gap-3">
                <label
                  htmlFor="photo-upload"
                  className={`px-4 py-2 text-sm font-medium bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors shadow-sm inline-flex items-center gap-2 ${photoUploading ? 'pointer-events-none opacity-70' : ''}`}
                >
                  {photoUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {photoUploading ? 'Uploading...' : 'Upload photo'}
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
                  disabled={!currentPhoto || photoUploading}
                  className="px-4 py-2 text-sm font-medium text-red-600 bg-red-50 border border-red-100 hover:bg-red-100 rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-4 h-4" />
                  Remove
                </button>
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100 divide-y divide-gray-100">
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Name</p>
                  {editingField === 'name' ? (
                    <div className="mt-3 p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-gray-700">Full Name</label>
                        <input
                          autoFocus
                          type="text"
                          value={draftValues.name}
                          onChange={(e) => {
                            setDraftValues((prev) => ({ ...prev, name: e.target.value }));
                            updateFieldStatus('name', { error: '' });
                          }}
                          onKeyDown={handleFieldKeyDown('name')}
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm bg-white"
                          placeholder="Your full name"
                        />
                      </div>
                      <div className="flex flex-col gap-2 pt-1 border-t border-gray-200">
                        {fieldStatus.name.error && (
                          <div className="flex items-center gap-1.5 p-2 bg-red-50 border border-red-100 rounded-md text-red-600 text-xs mt-2">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{fieldStatus.name.error}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => cancelEditingField('name')}
                            disabled={fieldStatus.name.loading}
                            className="px-4 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveField('name')}
                            disabled={fieldStatus.name.loading}
                            className="px-4 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 flex items-center gap-1.5 transition-colors"
                          >
                            {fieldStatus.name.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-gray-900 font-medium">{formData.name || 'Not set'}</p>
                  )}
                </div>
                {editingField !== 'name' && (
                  <button
                    type="button"
                    onClick={() => startEditingField('name')}
                    className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-1.5 shadow-sm"
                    title="Edit name"
                  >
                    <Pencil className="w-3.5 h-3.5 text-gray-500" />
                    Edit
                  </button>
                )}
              </div>
            </div>

            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Username</p>
                  {editingField === 'username' ? (
                    <div className="mt-3 p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-gray-700">Username</label>
                        <input
                          autoFocus
                          type="text"
                          value={draftValues.username}
                          onChange={(e) => {
                            setDraftValues((prev) => ({ ...prev, username: e.target.value.toLowerCase() }));
                            updateFieldStatus('username', { error: '' });
                          }}
                          onKeyDown={handleFieldKeyDown('username')}
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm bg-white"
                          placeholder="username"
                          minLength={3}
                          maxLength={30}
                        />
                        <div className="flex font-medium items-center justify-between text-[11px] text-gray-500">
                          <span>Only lowercase letters, numbers, and underscores.</span>
                          <span className={draftValues.username?.length < 3 || draftValues.username?.length > 30 ? 'text-red-500' : ''}>
                            {draftValues.username?.length || 0}/30
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2 pt-1 border-t border-gray-200">
                        {fieldStatus.username.error && (
                          <div className="flex items-center gap-1.5 p-2 bg-red-50 border border-red-100 rounded-md text-red-600 text-xs mt-2">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{fieldStatus.username.error}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => cancelEditingField('username')}
                            disabled={fieldStatus.username.loading}
                            className="px-4 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveField('username')}
                            disabled={fieldStatus.username.loading}
                            className="px-4 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 flex items-center gap-1.5 transition-colors"
                          >
                            {fieldStatus.username.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-gray-900 font-medium">@{formData.username || 'username'}</p>
                  )}
                </div>
                {editingField !== 'username' && (
                  <button
                    type="button"
                    onClick={() => startEditingField('username')}
                    className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-1.5 shadow-sm"
                    title="Edit username"
                  >
                    <Pencil className="w-3.5 h-3.5 text-gray-500" />
                    Edit
                  </button>
                )}
              </div>
            </div>

            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Bio</p>
                  {editingField === 'bio' ? (
                    <div className="mt-3 p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-gray-700">Bio</label>
                        <textarea
                          autoFocus
                          value={draftValues.bio}
                          onChange={(e) => {
                            setDraftValues((prev) => ({ ...prev, bio: e.target.value }));
                            updateFieldStatus('bio', { error: '' });
                          }}
                          onKeyDown={handleFieldKeyDown('bio')}
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm resize-none bg-white"
                          placeholder="Tell others a bit about yourself"
                          rows={3}
                          maxLength={160}
                        />
                        <div className="flex font-medium items-center justify-between text-[11px] text-gray-500">
                          <span>Press Enter to save, Shift+Enter for newline.</span>
                          <span className={(draftValues.bio || '').length > 160 ? 'text-red-500' : ''}>
                            {(draftValues.bio || '').length}/160
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2 pt-1 border-t border-gray-200">
                        {fieldStatus.bio.error && (
                          <div className="flex items-center gap-1.5 p-2 bg-red-50 border border-red-100 rounded-md text-red-600 text-xs mt-2">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{fieldStatus.bio.error}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => cancelEditingField('bio')}
                            disabled={fieldStatus.bio.loading}
                            className="px-4 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveField('bio')}
                            disabled={fieldStatus.bio.loading}
                            className="px-4 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 flex items-center gap-1.5 transition-colors"
                          >
                            {fieldStatus.bio.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-sm text-gray-900 whitespace-pre-wrap font-medium">{formData.bio || 'No bio added yet.'}</p>
                  )}
                </div>
                {editingField !== 'bio' && (
                  <button
                    type="button"
                    onClick={() => startEditingField('bio')}
                    className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-1.5 shadow-sm"
                    title="Edit bio"
                  >
                    <Pencil className="w-3.5 h-3.5 text-gray-500" />
                    Edit
                  </button>
                )}
              </div>
            </div>
          </div>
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
