import { createSlice } from '@reduxjs/toolkit';

/**
 * User Metadata Slice - NOT Authentication State
 * 
 * Stores ONLY MongoDB user data fetched from backend.
 * Does NOT store authentication state (Clerk handles that via useUser() hook).
 */

const initialState = {
  user: null,
  loading: false,
  error: null,
};

const userMetadataSlice = createSlice({
  name: 'userMetadata',
  initialState,
  reducers: {
    setUser: (state, action) => {
      state.user = action.payload;
      state.error = null;
    },
    clearUser: (state) => {
      state.user = null;
      state.error = null;
    },
    setLoading: (state, action) => {
      state.loading = action.payload;
    },
    setError: (state, action) => {
      state.error = action.payload;
      state.loading = false;
    },
  },
});

export const { setUser, clearUser, setLoading, setError } = userMetadataSlice.actions;

export default userMetadataSlice.reducer;

// Selectors
export const selectUser = (state) => state.userMetadata.user;
export const selectUserLoading = (state) => state.userMetadata.loading;
export const selectUserError = (state) => state.userMetadata.error;
