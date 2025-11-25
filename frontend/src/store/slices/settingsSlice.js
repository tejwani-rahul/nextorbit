import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from '../../api/axios';

// Change password
export const changePassword = createAsyncThunk(
  'settings/changePassword',
  async (passwordData, { rejectWithValue }) => {
    try {
      const response = await axios.put('/user/change-password', passwordData);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to change password');
    }
  }
);

const settingsSlice = createSlice({
  name: 'settings',
  initialState: {
    activeSection: 'profile', // profile, security, preferences
    loading: false,
    error: null,
    passwordChangeSuccess: false,
    emailChangeSuccess: false,
    preferences: {
      notifications: true,
      emailUpdates: true,
      theme: 'light',
    },
  },
  reducers: {
    setActiveSection: (state, action) => {
      state.activeSection = action.payload;
    },
    clearError: (state) => {
      state.error = null;
    },
    clearPasswordChangeSuccess: (state) => {
      state.passwordChangeSuccess = false;
    },
    clearEmailChangeSuccess: (state) => {
      state.emailChangeSuccess = false;
    },
    updatePreferences: (state, action) => {
      state.preferences = { ...state.preferences, ...action.payload };
    },
    setEmailChangeSuccess: (state, action) => {
      state.emailChangeSuccess = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // Change password
      .addCase(changePassword.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.passwordChangeSuccess = false;
      })
      .addCase(changePassword.fulfilled, (state) => {
        state.loading = false;
        state.passwordChangeSuccess = true;
      })
      .addCase(changePassword.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const {
  setActiveSection,
  clearError,
  clearPasswordChangeSuccess,
  clearEmailChangeSuccess,
  updatePreferences,
  setEmailChangeSuccess,
} = settingsSlice.actions;

export default settingsSlice.reducer;
