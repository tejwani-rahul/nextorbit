import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import apiClient from '../../api/axios';

/**
 * Career Roadmap Slice - Centralized Caching for User Roadmaps
 * 
 * Stores the list of enrolled career roadmaps so they load instantly
 * when navigating between dashboard tabs.
 */

// ==================== ASYNC THUNKS ====================

export const fetchCareerRoadmaps = createAsyncThunk(
    'careerRoadmap/fetchRoadmaps',
    async (_, { rejectWithValue }) => {
        try {
            const { data } = await apiClient.get('/roadmap/user/all');
            return data.roadmaps || [];
        } catch (error) {
            console.error('[CAREER_ROADMAP] Failed to fetch roadmaps:', error);
            return rejectWithValue(error.response?.data?.error || 'Failed to fetch roadmaps');
        }
    },
    {
        condition: (_, { getState }) => {
            const { careerRoadmap } = getState();
            // Prevent concurrent fetches if a request is already in-flight.
            if (careerRoadmap.isFetching) return false;

            // Only fetch if we haven't fetched before, or if data is older than 5 minutes
            if (careerRoadmap.lastFetched) {
                const now = Date.now();
                const isStale = now - careerRoadmap.lastFetched > 5 * 60 * 1000; // 5 mins
                return isStale;
            }
            return true;
        }
    }
);

// Delete a roadmap
export const deleteCareerRoadmap = createAsyncThunk(
    'careerRoadmap/deleteRoadmap',
    async (enrollmentId, { rejectWithValue }) => {
        try {
            await apiClient.delete(`/roadmap/enrollment/${enrollmentId}`);
            return enrollmentId;
        } catch (error) {
            console.error('[CAREER_ROADMAP] Failed to delete roadmap:', error);
            return rejectWithValue(error.response?.data?.error || 'Failed to delete roadmap');
        }
    }
);

// ==================== SLICE ====================

const initialState = {
    roadmaps: [],
    loading: false,
    isFetching: false,
    error: null,
    lastFetched: null, // To prevent over-fetching
};

const careerRoadmapSlice = createSlice({
    name: 'careerRoadmap',
    initialState,
    reducers: {
        clearCareerRoadmaps: (state) => {
            state.roadmaps = [];
            state.loading = false;
            state.isFetching = false;
            state.error = null;
            state.lastFetched = null;
        },
        updateRoadmapProgressLocally: (state, action) => {
            // Optimistically update progress in the list view
            const { enrollmentId, unitId, isCompleted } = action.payload;
            const roadmap = state.roadmaps.find(r => r.enrollmentId === enrollmentId);
            if (roadmap) {
                // Ensure completedUnits array exists
                if (!roadmap.completedUnits) roadmap.completedUnits = [];

                if (isCompleted && !roadmap.completedUnits.includes(unitId)) {
                    roadmap.completedUnits.push(unitId);
                } else if (!isCompleted) {
                    roadmap.completedUnits = roadmap.completedUnits.filter(id => id !== unitId);
                }
            }
        },
        addRoadmapLocally: (state, action) => {
            // Add a newly enrolled roadmap to the top of the list
            // Avoid duplicates just in case
            const exists = state.roadmaps.some(r => r.enrollmentId === action.payload.enrollmentId);
            if (!exists) {
                state.roadmaps.unshift(action.payload);
            }
        }
    },
    extraReducers: (builder) => {
        builder
            // Fetch Roadmaps
            .addCase(fetchCareerRoadmaps.pending, (state) => {
                state.isFetching = true;
                // Only set loading true if we don't have roadmaps yet to avoid spinner flash
                if (state.roadmaps.length === 0) {
                    state.loading = true;
                }
                state.error = null;
            })
            .addCase(fetchCareerRoadmaps.fulfilled, (state, action) => {
                state.roadmaps = action.payload;
                state.loading = false;
                state.isFetching = false;
                state.lastFetched = Date.now();
            })
            .addCase(fetchCareerRoadmaps.rejected, (state, action) => {
                state.loading = false;
                state.isFetching = false;
                state.error = action.payload;
            })

            // Delete Roadmap
            .addCase(deleteCareerRoadmap.fulfilled, (state, action) => {
                state.roadmaps = state.roadmaps.filter(r => r.enrollmentId !== action.payload);
            });
    },
});

// ==================== ACTIONS ====================

export const { clearCareerRoadmaps, updateRoadmapProgressLocally, addRoadmapLocally } = careerRoadmapSlice.actions;

// ==================== SELECTORS ====================

export const selectCareerRoadmaps = (state) => state.careerRoadmap.roadmaps;
export const selectCareerRoadmapsLoading = (state) => state.careerRoadmap.loading;
export const selectCareerRoadmapsError = (state) => state.careerRoadmap.error;
export const selectCareerRoadmapById = (enrollmentId) => (state) =>
    state.careerRoadmap.roadmaps.find(r => r.enrollmentId === enrollmentId);

export default careerRoadmapSlice.reducer;
