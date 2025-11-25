import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import apiClient from '../../api/axios';

// ==================== ASYNC THUNKS ====================

// Enroll in a specific level
export const enrollInLevel = createAsyncThunk(
  'levelEnrollment/enrollInLevel',
  async ({ skillId, level }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(
        `/skills/${skillId}/enroll-level`,
        { level }
      );
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to enroll in level');
    }
  }
);

// Complete a level
export const completeLevel = createAsyncThunk(
  'levelEnrollment/completeLevel',
  async ({ skillId, level }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(
        `/skills/${skillId}/complete-level`,
        { level }
      );
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to complete level');
    }
  }
);

// Update topic progress
export const updateTopicProgress = createAsyncThunk(
  'levelEnrollment/updateTopicProgress',
  async ({ skillId, level, topicId, completed }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(
        `/skills/${skillId}/update-progress`,
        { level, topicId, completed }
      );
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update progress');
    }
  }
);

// Get enrollment status for a skill
export const fetchSkillEnrollment = createAsyncThunk(
  'levelEnrollment/fetchSkillEnrollment',
  async (skillId, { rejectWithValue }) => {
    try {
      const response = await apiClient.get(
        `/skills/${skillId}/enrollment-status`
      );
      return { skillId, enrollment: response.data.data };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch enrollment');
    }
  }
);

// Get all user enrollments
export const fetchMyEnrollments = createAsyncThunk(
  'levelEnrollment/fetchMyEnrollments',
  async (_, { rejectWithValue }) => {
    try {
      const response = await apiClient.get('/skills/enrollments/my');
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch enrollments');
    }
  }
);

// Unenroll from a specific level
export const unenrollFromLevel = createAsyncThunk(
  'levelEnrollment/unenrollFromLevel',
  async ({ skillId, level }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(
        `/skills/${skillId}/unenroll-level`,
        { level }
      );
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to unenroll from level');
    }
  }
);

// ==================== SLICE ====================

const levelEnrollmentSlice = createSlice({
  name: 'levelEnrollment',
  initialState: {
    // All user enrollments
    enrollments: [],
    
    // Current skill enrollment (for detail view)
    currentEnrollment: null,
    
    // Loading states
    loading: false,
    enrollmentLoading: false,
    progressLoading: false,
    
    // Error states
    error: null,
    enrollmentError: null,
    progressError: null,
    
    // Success messages
    successMessage: null,
  },
  reducers: {
    clearError: (state) => {
      state.error = null;
      state.enrollmentError = null;
      state.progressError = null;
    },
    clearSuccessMessage: (state) => {
      state.successMessage = null;
    },
    clearCurrentEnrollment: (state) => {
      state.currentEnrollment = null;
    },
  },
  extraReducers: (builder) => {
    // Enroll in level
    builder
      .addCase(enrollInLevel.pending, (state) => {
        state.enrollmentLoading = true;
        state.enrollmentError = null;
      })
      .addCase(enrollInLevel.fulfilled, (state, action) => {
        state.enrollmentLoading = false;
        state.currentEnrollment = action.payload;
        state.successMessage = 'Successfully enrolled in level!';
        
        // Update enrollments list
        const index = state.enrollments.findIndex(
          e => e.skillId._id === action.payload.skillId._id
        );
        if (index !== -1) {
          state.enrollments[index] = action.payload;
        } else {
          state.enrollments.push(action.payload);
        }
      })
      .addCase(enrollInLevel.rejected, (state, action) => {
        state.enrollmentLoading = false;
        state.enrollmentError = action.payload;
      });

    // Complete level
    builder
      .addCase(completeLevel.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(completeLevel.fulfilled, (state, action) => {
        state.loading = false;
        state.currentEnrollment = action.payload;
        state.successMessage = 'Level completed! 🎉';
        
        // Update enrollments list
        const index = state.enrollments.findIndex(
          e => e.skillId._id === action.payload.skillId._id
        );
        if (index !== -1) {
          state.enrollments[index] = action.payload;
        }
      })
      .addCase(completeLevel.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Update topic progress
    builder
      .addCase(updateTopicProgress.pending, (state, action) => {
        state.progressLoading = true;
        state.progressError = null;
        
        // OPTIMISTIC UPDATE: Immediately update UI
        if (state.currentEnrollment) {
          const { level, topicId, completed } = action.meta.arg;
          const progress = state.currentEnrollment.progress;
          
          if (progress && progress[level]) {
            const topic = progress[level].find(t => t.topicId === topicId);
            if (topic) {
              topic.completed = completed;
              
              // Recalculate completion
              const totalTopics = progress[level].length;
              const completedTopics = progress[level].filter(t => t.completed).length;
              state.currentEnrollment.completedTopics = completedTopics;
              state.currentEnrollment.totalTopics = totalTopics;
              state.currentEnrollment.completion = totalTopics > 0 
                ? Math.round((completedTopics / totalTopics) * 100) 
                : 0;
            }
          }
        }
      })
      .addCase(updateTopicProgress.fulfilled, (state, action) => {
        state.progressLoading = false;
        state.currentEnrollment = action.payload;
        
        // Update enrollments list
        const index = state.enrollments.findIndex(
          e => e.skillId._id === action.payload.skillId._id
        );
        if (index !== -1) {
          state.enrollments[index] = action.payload;
        }
      })
      .addCase(updateTopicProgress.rejected, (state, action) => {
        state.progressLoading = false;
        state.progressError = action.payload;
      });

    // Fetch skill enrollment
    builder
      .addCase(fetchSkillEnrollment.pending, (state) => {
        state.enrollmentLoading = true;
        state.enrollmentError = null;
      })
      .addCase(fetchSkillEnrollment.fulfilled, (state, action) => {
        state.enrollmentLoading = false;
        state.currentEnrollment = action.payload.enrollment;
      })
      .addCase(fetchSkillEnrollment.rejected, (state, action) => {
        state.enrollmentLoading = false;
        state.enrollmentError = action.payload;
      });

    // Fetch all enrollments
    builder
      .addCase(fetchMyEnrollments.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMyEnrollments.fulfilled, (state, action) => {
        state.loading = false;
        state.enrollments = action.payload;
      })
      .addCase(fetchMyEnrollments.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Unenroll from level
    builder
      .addCase(unenrollFromLevel.pending, (state) => {
        state.enrollmentLoading = true;
        state.enrollmentError = null;
      })
      .addCase(unenrollFromLevel.fulfilled, (state, action) => {
        state.enrollmentLoading = false;
        state.currentEnrollment = action.payload;
        state.successMessage = 'Successfully unenrolled from level';
        
        // Update enrollments list
        const index = state.enrollments.findIndex(
          e => e.skillId._id === action.payload.skillId._id
        );
        if (index !== -1) {
          state.enrollments[index] = action.payload;
        }
      })
      .addCase(unenrollFromLevel.rejected, (state, action) => {
        state.enrollmentLoading = false;
        state.enrollmentError = action.payload;
      });
  },
});

// ==================== SELECTORS ====================

export const selectEnrollments = (state) => state.levelEnrollment.enrollments;
export const selectCurrentEnrollment = (state) => state.levelEnrollment.currentEnrollment;
export const selectLoading = (state) => state.levelEnrollment.loading;
export const selectEnrollmentLoading = (state) => state.levelEnrollment.enrollmentLoading;
export const selectProgressLoading = (state) => state.levelEnrollment.progressLoading;
export const selectError = (state) => state.levelEnrollment.error;
export const selectEnrollmentError = (state) => state.levelEnrollment.enrollmentError;
export const selectProgressError = (state) => state.levelEnrollment.progressError;
export const selectSuccessMessage = (state) => state.levelEnrollment.successMessage;

// Helper selector to check if enrolled in a skill
export const selectIsEnrolledInSkill = (skillId) => (state) => {
  return state.levelEnrollment.enrollments.some(
    e => e.skillId._id === skillId || e.skillId === skillId
  );
};

// Helper selector to get enrollment by skill ID
export const selectEnrollmentBySkillId = (skillId) => (state) => {
  return state.levelEnrollment.enrollments.find(
    e => e.skillId._id === skillId || e.skillId === skillId
  );
};

export const { clearError, clearSuccessMessage, clearCurrentEnrollment } = levelEnrollmentSlice.actions;
export default levelEnrollmentSlice.reducer;
