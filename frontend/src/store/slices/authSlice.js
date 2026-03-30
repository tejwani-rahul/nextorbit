import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import apiClient from '../../api/axios';

/**
 * Auth Slice - Manages Global Authentication State
 * 
 * This slice stores:
 * 1. Clerk authentication status (isLoaded, isSignedIn)
 * 2. Complete MongoDB user data (profile + enrollments + progress)
 * 3. User statistics (enrollments count, progress percentage)
 * 4. Loading and error states
 * 
 * Key Features:
 * - Automatically syncs Clerk users to MongoDB
 * - Loads complete user profile with enrollments
 * - Calculates user statistics
 * - Handles profile updates across Clerk + MongoDB + Redux
 * - Provides selectors for easy state access
 */

// ==================== ASYNC THUNKS ====================

/**
 * loadUserFromBackend - Complete User Data Loading
 * 
 * This is the main function for loading user data.
 * Called on: Login, Sign-up, Page refresh, Profile updates
 * 
 * Loads:
 * - User profile from MongoDB
 * - User enrollments with progress
 * - Calculates statistics
 * 
 * Usage:
 * ```
 * dispatch(loadUserFromBackend(clerkUserId))
 * ```
 */
export const loadUserFromBackend = createAsyncThunk(
  'auth/loadUserFromBackend',
  async (clerkUserId, { rejectWithValue }) => {
    try {
      console.log('[AUTH] Loading user profile from backend...');
      
      // Fetch user profile only (learningSlice handles enrollments)
      const { data: userData } = await apiClient.get('/auth/me');
      const user = userData.user;
      
      console.log('[AUTH] User profile loaded successfully:');
      
      return {
        user,
        // Remove enrollments and statistics - handled by learningSlice
      };
    } catch (error) {
      console.error('[AUTH] Failed to load user data:', error);
      return rejectWithValue(
        error.response?.data?.message || error.message || 'Failed to load user data'
      );
    }
  }
);

/**
 * syncUserToMongoDB - Initial User Sync
 * 
 * Called after successful Clerk authentication (first time only)
 * Creates or updates basic user record in MongoDB
 * Then calls loadUserFromBackend to get complete data
 */
export const syncUserToMongoDB = createAsyncThunk(
  'auth/syncUserToMongoDB',
  async (clerkUserData, { dispatch, rejectWithValue }) => {
    try {
      console.log('[AUTH] Syncing Clerk user to MongoDB...');
      
      const { data } = await apiClient.post('/auth/sync-user', {
        fullName: clerkUserData.fullName,
        email: clerkUserData.email,
        profilePhoto: clerkUserData.profilePhoto,
        signInMethod: clerkUserData.signInMethod,
      });

      // Note: loadUserFromBackend is now called by useAuth hook after sync completes
      // This prevents cascading dispatches that cause infinite loops
      
      return data.user;
    } catch (error) {
      console.error('[AUTH] Sync error:', error);
      return rejectWithValue(
        error.response?.data?.message || error.message || 'Failed to sync user data'
      );
    }
  }
);

/**
 * updateUserProfile - Update User Profile
 * 
 * Updates user profile in:
 * 1. MongoDB backend (via API)
 * 2. Redux state (triggers instant UI update)
 * 3. Clerk (should be handled separately by component using Clerk's user.update())
 * 
 * This ensures UI updates instantly everywhere and data stays in sync
 * 
 * Usage:
 * ```
 * // In component, update both Clerk and MongoDB:
 * await clerkUser.update({ firstName: name.split(' ')[0], ... })
 * dispatch(updateUserProfile({ fullName, username, bio, email, profilePhoto }))
 * ```
 */
export const updateUserProfile = createAsyncThunk(
  'auth/updateUserProfile',
  async ({ fullName, email, profilePhoto, profileBanner, username, bio }, { rejectWithValue }) => {
    try {
      console.log('[AUTH] Updating user profile in MongoDB...', { fullName, email, profilePhoto, profileBanner, username, bio });
      
      // Update MongoDB
      const { data } = await apiClient.put('/user/profile', {
        fullName,
        email,
        profilePhoto,
        profileBanner,
        username,
        bio,
      });

      const updatedUser = data?.data?.user || data?.user;
      
      console.log('[AUTH] MongoDB profile updated successfully:', updatedUser);
      
      return {
        user: updatedUser,
      };
    } catch (error) {
      console.error('[AUTH] Profile update error:', error);
      return rejectWithValue(
        error.response?.data?.message || error.message || 'Failed to update profile'
      );
    }
  }
);

/**
 * Sign Out User
 * 
 * Clears Redux state (Clerk handles actual sign out)
 */
export const signOutUser = createAsyncThunk(
  'auth/signOut',
  async (_, { rejectWithValue }) => {
    try {
      console.log('[AUTH] Signing out...');
      // Just clear Redux state
      // Clerk's signOut() method handles the actual sign out
      return null;
    } catch (error) {
      return rejectWithValue('Failed to sign out');
    }
  }
);

// ==================== INITIAL STATE ====================
const initialState = {
  // MongoDB user data
  user: null,
  
  // User enrollments with progress
  enrollments: [],
  
  // User statistics
  statistics: {
    totalEnrollments: 0,
    completedCourses: 0,
    inProgressCourses: 0,
    overallProgress: 0,
  },
  
  // Clerk auth status
  isAuthenticated: false,
  isLoaded: false,
  
  // Loading states
  loading: false,
  syncing: false,
  dataLoaded: false, // Indicates if complete user data is loaded
  
  // Error handling
  error: null,
  syncError: null,
  
  // User metadata
  userEmail: null,
  userName: null,
  userPhoto: null,
  signInMethod: null, // 'google' | 'email_password'
};

// ==================== SLICE ====================
const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    // Set Clerk auth status
    setAuthStatus: (state, action) => {
      state.isAuthenticated = action.payload.isSignedIn;
      state.isLoaded = action.payload.isLoaded;
    },
    
    // Set user from Clerk (temporary until MongoDB loads)
    setClerkUser: (state, action) => {
      const clerkUser = action.payload;
      if (clerkUser) {
        state.userEmail = clerkUser.primaryEmailAddress?.emailAddress || null;
        state.userName = clerkUser.fullName || 
                        `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim();
        state.userPhoto = clerkUser.imageUrl || null;
        
        // Detect sign-in method - safely convert Clerk objects to primitives
        const hasPassword = clerkUser.passwordEnabled === true;
        const hasGoogleAccount = clerkUser.externalAccounts ? 
          Array.from(clerkUser.externalAccounts).some(account => account.provider === 'google') : 
          false;
        
        state.signInMethod = hasGoogleAccount ? 'google' : hasPassword ? 'email_password' : null;
      }
    },
    
    // Update enrollments (called when user enrolls/unenrolls)
    updateEnrollments: (state, action) => {
      state.enrollments = action.payload;
      // Recalculate statistics
      const totalEnrollments = action.payload.length;
      const overallProgress = totalEnrollments > 0
        ? Math.round(action.payload.reduce((sum, e) => sum + (e.progressPercentage || 0), 0) / totalEnrollments)
        : 0;
      
      state.statistics = {
        totalEnrollments,
        completedCourses: action.payload.filter(e => e.status === 'completed').length,
        inProgressCourses: action.payload.filter(e => e.status === 'in-progress').length,
        overallProgress,
      };
    },
    
    // Clear all auth state
    clearAuth: (state) => {
      return { ...initialState };
    },
    
    // Set error
    setAuthError: (state, action) => {
      state.error = action.payload;
      state.loading = false;
    },
    
    // Clear error
    clearAuthError: (state) => {
      state.error = null;
      state.syncError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // ==================== syncUserToMongoDB ====================
      .addCase(syncUserToMongoDB.pending, (state) => {
        state.syncing = true;
        state.syncError = null;
      })
      .addCase(syncUserToMongoDB.fulfilled, (state, action) => {
        state.syncing = false;
        state.syncError = null;
        // Store the user data returned from sync
        state.user = action.payload;
      })
      .addCase(syncUserToMongoDB.rejected, (state, action) => {
        state.syncing = false;
        state.syncError = action.payload;
      })
      
      // ==================== loadUserFromBackend ====================
      .addCase(loadUserFromBackend.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadUserFromBackend.fulfilled, (state, action) => {
        state.user = action.payload.user;
        // enrollments and statistics are now handled by learningSlice
        state.dataLoaded = true;
        state.loading = false;
        state.error = null;
      })
      .addCase(loadUserFromBackend.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
        state.dataLoaded = false;
      })
      
      // ==================== updateUserProfile ====================
      .addCase(updateUserProfile.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateUserProfile.fulfilled, (state, action) => {
        // Update MongoDB user object - THIS TRIGGERS RE-RENDERS
        state.user = {
          ...state.user,
          ...action.payload.user,
          fullName: action.payload.fullName || action.payload.user.fullName,
          profilePhoto: action.payload.profilePhoto || action.payload.user.profilePhoto,
        };
        // Update display fields immediately for components using these selectors
        state.userName = action.payload.fullName || action.payload.user.fullName || state.userName;
        state.userPhoto = action.payload.profilePhoto || action.payload.user.profilePhoto || state.userPhoto;
        state.userEmail = action.payload.user.email || state.userEmail;
        state.loading = false;
        state.error = null;
        console.log('[AUTH] Profile updated in Redux, UI will re-render');
      })
      .addCase(updateUserProfile.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      
      // ==================== signOutUser ====================
      .addCase(signOutUser.fulfilled, (state) => {
        return { ...initialState };
      });
  },
});

// ==================== ACTIONS ====================
export const {
  setAuthStatus,
  setClerkUser,
  updateEnrollments,
  clearAuth,
  setAuthError,
  clearAuthError,
} = authSlice.actions;

// ==================== SELECTORS ====================
export const selectAuth = (state) => state.auth;
export const selectUser = (state) => state.auth.user;
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated;
export const selectIsAuthLoaded = (state) => state.auth.isLoaded;
export const selectAuthLoading = (state) => state.auth.loading;
export const selectAuthSyncing = (state) => state.auth.syncing;
export const selectAuthError = (state) => state.auth.error;
export const selectSyncError = (state) => state.auth.syncError;
export const selectUserEmail = (state) => state.auth.userEmail;
export const selectUserName = (state) => state.auth.userName;
export const selectUserPhoto = (state) => state.auth.userPhoto;
export const selectSignInMethod = (state) => state.auth.signInMethod;

// New Selectors for Enhanced Features
export const selectEnrollments = (state) => state.auth.enrollments;
export const selectStatistics = (state) => state.auth.statistics;
export const selectDataLoaded = (state) => state.auth.dataLoaded;

// ==================== REDUCER ====================
export default authSlice.reducer;
