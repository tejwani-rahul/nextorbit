import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from '../../../api/axios';

// Fetch user profile
export const fetchUserProfile = createAsyncThunk(
  'userProfile/fetchUserProfile',
  async (_, { rejectWithValue }) => {
    try {
      const response = await axios.get('/user/me');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch profile');
    }
  }
);

// Update user profile
export const updateUserProfile = createAsyncThunk(
  'userProfile/updateUserProfile',
  async (profileData, { rejectWithValue }) => {
    try {
      const response = await axios.put('/user/profile', profileData);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update profile');
    }
  }
);

// Sync Clerk email to backend
export const syncClerkEmail = createAsyncThunk(
  'userProfile/syncClerkEmail',
  async (emailData, { rejectWithValue }) => {
    try {
      const response = await axios.put('/user/sync-clerk-email', emailData);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to sync email');
    }
  }
);

// Upload profile photo
export const uploadProfilePhoto = createAsyncThunk(
  'userProfile/uploadProfilePhoto',
  async (formData, { rejectWithValue }) => {
    try {
      const response = await axios.post('/user/upload-photo', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to upload photo');
    }
  }
);

const userProfileSlice = createSlice({
  name: 'userProfile',
  initialState: {
    profile: null,
    loading: false,
    error: null,
    updateSuccess: false,
    photoUploadProgress: 0,
  },
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearUpdateSuccess: (state) => {
      state.updateSuccess = false;
    },
    updateProfileLocally: (state, action) => {
      state.profile = { ...state.profile, ...action.payload };
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch profile
      .addCase(fetchUserProfile.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchUserProfile.fulfilled, (state, action) => {
        state.loading = false;
        state.profile = action.payload;
      })
      .addCase(fetchUserProfile.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Update profile
      .addCase(updateUserProfile.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.updateSuccess = false;
      })
      .addCase(updateUserProfile.fulfilled, (state, action) => {
        state.loading = false;
        state.profile = action.payload;
        state.updateSuccess = true;
      })
      .addCase(updateUserProfile.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Sync email
      .addCase(syncClerkEmail.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(syncClerkEmail.fulfilled, (state, action) => {
        state.loading = false;
        state.profile = { ...state.profile, email: action.payload.email };
        state.updateSuccess = true;
      })
      .addCase(syncClerkEmail.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Upload photo
      .addCase(uploadProfilePhoto.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(uploadProfilePhoto.fulfilled, (state, action) => {
        state.loading = false;
        state.profile = { ...state.profile, profilePhoto: action.payload.photoUrl };
        state.updateSuccess = true;
      })
      .addCase(uploadProfilePhoto.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { clearError, clearUpdateSuccess, updateProfileLocally } = userProfileSlice.actions;
export default userProfileSlice.reducer;
