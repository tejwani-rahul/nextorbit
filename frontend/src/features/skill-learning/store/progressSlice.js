import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import apiClient from '../../../api/axios';

// Async thunk to fetch skill learning progress
export const fetchSkillProgress = createAsyncThunk(
  'progress/fetchSkillProgress',
  async (userId, { rejectWithValue }) => {
    try {
      const response = await apiClient.get(`/user/progress/${userId}`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch skill progress');
    }
  }
);

const initialState = {
  skillProgress: [],
  loading: false,
  error: null,
};

const progressSlice = createSlice({
  name: 'progress',
  initialState,
  reducers: {
    clearProgress: (state) => {
      state.skillProgress = [];
      state.error = null;
    },
    clearProgressError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Skill Progress
      .addCase(fetchSkillProgress.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSkillProgress.fulfilled, (state, action) => {
        state.loading = false;
        state.skillProgress = action.payload;
      })
      .addCase(fetchSkillProgress.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const { clearProgress, clearProgressError } = progressSlice.actions;

// Selectors
export const selectSkillProgress = (state) => state.progress.skillProgress;
export const selectProgressLoading = (state) => state.progress.loading;
export const selectProgressError = (state) => state.progress.error;

export default progressSlice.reducer;
