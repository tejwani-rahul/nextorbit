import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import apiClient from '../../../api/axios';

// Async thunks
export const enrollInCourse = createAsyncThunk(
  'enrollment/enrollInCourse',
  async (skillId, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(`/skills/${skillId}/enroll`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to enroll in course');
    }
  }
);

export const updateCourseProgress = createAsyncThunk(
  'enrollment/updateProgress',
  async ({ skillId, completedTopicId, completedTopicIds }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(
        `/skills/${skillId}/progress`,
        { completedTopicId, completedTopicIds }
      );
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update progress');
    }
  }
);

export const fetchMyEnrollments = createAsyncThunk(
  'enrollment/fetchMyEnrollments',
  async (_, { rejectWithValue }) => {
    try {
      const response = await apiClient.get('/enrollments/me');
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch enrollments');
    }
  }
);

export const fetchCourseEnrollment = createAsyncThunk(
  'enrollment/fetchCourseEnrollment',
  async (skillId, { rejectWithValue }) => {
    try {
      const response = await apiClient.get(`/skills/${skillId}/enrollment`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Not enrolled');
    }
  }
);

export const unenrollFromCourse = createAsyncThunk(
  'enrollment/unenrollFromCourse',
  async (skillId, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(`/skills/${skillId}/unenroll`);
      return { skillId, ...response.data.data };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to unenroll');
    }
  }
);

const initialState = {
  enrollments: [],
  currentEnrollment: null,
  loading: false,
  error: null,
};

const enrollmentSlice = createSlice({
  name: 'enrollment',
  initialState,
  reducers: {
    clearCurrentEnrollment: (state) => {
      state.currentEnrollment = null;
    },
    clearEnrollmentError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Enroll In Course
      .addCase(enrollInCourse.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(enrollInCourse.fulfilled, (state, action) => {
        state.loading = false;
        state.currentEnrollment = action.payload;
        // Add to enrollments if not already there
        const exists = state.enrollments.find(e => e._id === action.payload._id);
        if (!exists) {
          state.enrollments.unshift(action.payload);
        }
      })
      .addCase(enrollInCourse.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Update Progress
      .addCase(updateCourseProgress.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateCourseProgress.fulfilled, (state, action) => {
        state.loading = false;
        state.currentEnrollment = action.payload;
        // Update in enrollments array
        const index = state.enrollments.findIndex(e => e._id === action.payload._id);
        if (index !== -1) {
          state.enrollments[index] = action.payload;
        }
      })
      .addCase(updateCourseProgress.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch My Enrollments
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
      })
      // Fetch Course Enrollment
      .addCase(fetchCourseEnrollment.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCourseEnrollment.fulfilled, (state, action) => {
        state.loading = false;
        state.currentEnrollment = action.payload;
      })
      .addCase(fetchCourseEnrollment.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
        state.currentEnrollment = null;
      })
      // Unenroll From Course
      .addCase(unenrollFromCourse.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(unenrollFromCourse.fulfilled, (state, action) => {
        state.loading = false;
        const { skillId } = action.payload;
        
        // Always remove the enrollment from state
        state.enrollments = state.enrollments.filter(e => e.skillId._id !== skillId);
        
        // Clear current enrollment if it matches
        if (state.currentEnrollment?.skillId?._id === skillId) {
          state.currentEnrollment = null;
        }
      })
      .addCase(unenrollFromCourse.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { clearCurrentEnrollment, clearEnrollmentError } = enrollmentSlice.actions;

// Selectors
export const selectEnrollments = (state) => state.enrollment.enrollments;
export const selectCurrentEnrollment = (state) => state.enrollment.currentEnrollment;
export const selectEnrollmentLoading = (state) => state.enrollment.loading;
export const selectEnrollmentError = (state) => state.enrollment.error;

export default enrollmentSlice.reducer;
