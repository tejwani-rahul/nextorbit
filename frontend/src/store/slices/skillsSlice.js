import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import apiClient from '../../api/axios';

// Async thunks
export const fetchSkills = createAsyncThunk(
  'skills/fetchSkills',
  async ({ trending = false } = {}, { rejectWithValue }) => {
    try {
      const query = trending ? '?trending=true' : '';
      const response = await apiClient.get(`/skills${query}`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch skills');
    }
  }
);

export const fetchSkillById = createAsyncThunk(
  'skills/fetchSkillById',
  async (skillId, { rejectWithValue }) => {
    try {
      const response = await apiClient.get(`/skills/${skillId}`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch skill details');
    }
  }
);

export const enrollInSkill = createAsyncThunk(
  'skills/enrollInSkill',
  async (skillId, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(`/skills/${skillId}/enroll`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to enroll in course');
    }
  }
);

export const updateSkillProgress = createAsyncThunk(
  'skills/updateProgress',
  async ({ skillId, level, topicTitle, action }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(
        `/skills/${skillId}/progress`,
        { level, topicTitle, action }
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update progress');
    }
  }
);

export const fetchUserEnrollments = createAsyncThunk(
  'skills/fetchUserEnrollments',
  async (userId, { rejectWithValue }) => {
    try {
      const response = await apiClient.get(`/user/${userId}/enrollments`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch enrollments');
    }
  }
);

export const fetchSkillEnrollment = createAsyncThunk(
  'skills/fetchSkillEnrollment',
  async (skillId, { rejectWithValue }) => {
    try {
      const response = await apiClient.get(`/skills/${skillId}/enrollment`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Not enrolled');
    }
  }
);

const initialState = {
  skills: [],
  currentSkill: null,
  currentEnrollment: null,
  userEnrollments: [],
  loading: false,
  error: null,
};

const skillsSlice = createSlice({
  name: 'skills',
  initialState,
  reducers: {
    clearCurrentSkill: (state) => {
      state.currentSkill = null;
      state.currentEnrollment = null;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Skills
      .addCase(fetchSkills.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSkills.fulfilled, (state, action) => {
        state.loading = false;
        state.skills = action.payload;
      })
      .addCase(fetchSkills.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch Skill By ID
      .addCase(fetchSkillById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSkillById.fulfilled, (state, action) => {
        state.loading = false;
        state.currentSkill = action.payload;
      })
      .addCase(fetchSkillById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Enroll In Skill
      .addCase(enrollInSkill.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(enrollInSkill.fulfilled, (state, action) => {
        state.loading = false;
        state.currentEnrollment = action.payload.enrollment;
      })
      .addCase(enrollInSkill.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Update Progress
      .addCase(updateSkillProgress.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateSkillProgress.fulfilled, (state, action) => {
        state.loading = false;
        state.currentEnrollment = action.payload.enrollment;
      })
      .addCase(updateSkillProgress.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch User Enrollments
      .addCase(fetchUserEnrollments.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchUserEnrollments.fulfilled, (state, action) => {
        state.loading = false;
        state.userEnrollments = action.payload;
      })
      .addCase(fetchUserEnrollments.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch Skill Enrollment
      .addCase(fetchSkillEnrollment.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSkillEnrollment.fulfilled, (state, action) => {
        state.loading = false;
        state.currentEnrollment = action.payload;
      })
      .addCase(fetchSkillEnrollment.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
        state.currentEnrollment = null;
      });
  },
});

export const { clearCurrentSkill, clearError } = skillsSlice.actions;

// Selectors
export const selectSkills = (state) => state.skills.skills;
export const selectCurrentSkill = (state) => state.skills.currentSkill;
export const selectCurrentEnrollment = (state) => state.skills.currentEnrollment;
export const selectUserEnrollments = (state) => state.skills.userEnrollments;
export const selectSkillsLoading = (state) => state.skills.loading;
export const selectSkillsError = (state) => state.skills.error;

export default skillsSlice.reducer;
