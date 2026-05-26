import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';
import apiClient from '../../../api/axios';

const ENROLLMENTS_CACHE_TTL_MS = 2 * 60 * 1000;

const nowTs = () => Date.now();

const isFresh = (timestamp, ttlMs) => {
  if (!Number.isFinite(Number(timestamp))) return false;
  return nowTs() - Number(timestamp) < ttlMs;
};

const parseFetchEnrollmentsArg = (arg) => {
  if (typeof arg === 'object' && arg !== null) {
    return {
      clerkUserId: String(arg.clerkUserId || arg.userId || ''),
      forceRefresh: Boolean(arg.forceRefresh),
    };
  }

  return {
    clerkUserId: String(arg || ''),
    forceRefresh: false,
  };
};

const inFlightLearningProgressRequests = new Map();

const fetchLearningProgressFromApi = async (clerkUserId) => {
  const normalizedUserId = String(clerkUserId || '');
  if (!normalizedUserId) return [];

  const existingRequest = inFlightLearningProgressRequests.get(normalizedUserId);
  if (existingRequest) {
    return existingRequest;
  }

  const requestPromise = apiClient
    .get(`/user/learning-progress/${normalizedUserId}`)
    .then(({ data }) => data?.data || [])
    .finally(() => {
      inFlightLearningProgressRequests.delete(normalizedUserId);
    });

  inFlightLearningProgressRequests.set(normalizedUserId, requestPromise);
  return requestPromise;
};

/**
 * Learning Slice - Centralized Enrollment & Progress Management
 * 
 * Single source of truth for:
 * - User enrollments
 * - Course progress
 * - Level completion
 * - Statistics
 */

// ==================== ASYNC THUNKS ====================

/**
 * Fetch all user enrollments with progress (NEW SYSTEM - SkillEnrollment)
 */
export const fetchEnrollments = createAsyncThunk(
  'learning/fetchEnrollments',
  async (arg, { rejectWithValue, getState }) => {
    const { clerkUserId, forceRefresh } = parseFetchEnrollmentsArg(arg);

    if (!clerkUserId) {
      return {
        enrollments: [],
        fetchedAt: nowTs(),
        clerkUserId: '',
        fromCache: true,
      };
    }

    const state = getState().learning;
    const canUseCache = !forceRefresh
      && state.lastFetchedUserId === clerkUserId
      && isFresh(state.lastFetchedAt, ENROLLMENTS_CACHE_TTL_MS)
      && Array.isArray(state.enrollments);

    if (canUseCache) {
      return {
        enrollments: state.enrollments,
        fetchedAt: state.lastFetchedAt,
        clerkUserId,
        fromCache: true,
      };
    }

    try {
      const enrollments = await fetchLearningProgressFromApi(clerkUserId);
      return {
        enrollments,
        fetchedAt: nowTs(),
        clerkUserId,
        fromCache: false,
      };
    } catch (error) {
      console.error('[LEARNING] Failed to fetch enrollments:', error);
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch enrollments');
    }
  }
);

/**
 * Sync learning progress - Call after any enrollment or completion
 */
export const syncLearningProgress = createAsyncThunk(
  'learning/syncProgress',
  async (clerkUserId, { rejectWithValue }) => {
    const normalizedUserId = String(clerkUserId || '');
    if (!normalizedUserId) {
      return [];
    }

    try {
      return await fetchLearningProgressFromApi(normalizedUserId);
    } catch (error) {
      console.error('[LEARNING] Failed to sync progress:', error);
      return rejectWithValue(error.response?.data?.message || 'Failed to sync progress');
    }
  }
);

/**
 * Enroll in a level
 */
export const enrollInLevel = createAsyncThunk(
  'learning/enrollInLevel',
  async ({ skillId, level }, { dispatch, getState, rejectWithValue }) => {
    try {
      const { data } = await apiClient.post(`/skills/${skillId}/enroll-level`, { level });
      
      // Immediately sync progress to update UI everywhere
      const state = getState();
      const clerkUserId = state.auth.user?.clerkUserId;
      if (clerkUserId) {
        dispatch(syncLearningProgress(clerkUserId));
      }
      
      return data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to enroll in level');
    }
  }
);

/**
 * Complete a level
 */
export const completeLevel = createAsyncThunk(
  'learning/completeLevel',
  async ({ skillId, level }, { dispatch, getState, rejectWithValue }) => {
    try {
      const { data } = await apiClient.post(`/skills/${skillId}/complete-level`, { level });
      
      // Immediately sync progress
      const state = getState();
      const clerkUserId = state.auth.user?.clerkUserId;
      if (clerkUserId) {
        dispatch(syncLearningProgress(clerkUserId));
      }
      
      return data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to complete level');
    }
  }
);

/**
 * Update topic progress
 */
export const updateTopicProgress = createAsyncThunk(
  'learning/updateTopicProgress',
  async ({ skillId, level, topicId, completed }, { dispatch, getState, rejectWithValue }) => {
    try {
      const { data } = await apiClient.post(`/skills/${skillId}/update-progress`, {
        level,
        topicId,
        completed,
      });
      
      // Sync progress in background (don't await)
      const state = getState();
      const clerkUserId = state.auth.user?.clerkUserId;
      if (clerkUserId) {
        dispatch(syncLearningProgress(clerkUserId));
      }
      
      return data;
    } catch (error) {
      console.error('[LEARNING] Failed to update topic progress:', error);
      return rejectWithValue(error.response?.data?.message || 'Failed to update progress');
    }
  }
);

/**
 * Unenroll from course (delete all progress)
 */
export const unenrollFromCourse = createAsyncThunk(
  'learning/unenrollFromCourse',
  async (skillId, { dispatch, getState, rejectWithValue }) => {
    try {
      const { data } = await apiClient.post(`/skills/${skillId}/unenroll`);
      
      // Sync progress to update UI everywhere
      const state = getState();
      const clerkUserId = state.auth.user?.clerkUserId;
      if (clerkUserId) {
        await dispatch(syncLearningProgress(clerkUserId));
      }
      
      return { skillId, ...data };
    } catch (error) {
      console.error('[LEARNING] Failed to unenroll:', error);
      return rejectWithValue(error.response?.data?.message || 'Failed to unenroll');
    }
  }
);

// ==================== SLICE ====================

const initialState = {
  enrollments: [],
  lastFetchedAt: 0,
  lastFetchedUserId: null,
  statistics: {
    totalEnrolled: 0,
    completedCourses: 0,
    inProgressCourses: 0,
    specializations: 0,
    beginnerCompleted: 0,
    intermediateInProgress: 0,
    sectionsCompleted: 0,
    overallProgress: 0,
    subCourses: {
      total: 0,
      completed: 0,
      inProgress: 0,
    },
  },
  loading: false,
  syncing: false,
  error: null,
};

const learningSlice = createSlice({
  name: 'learning',
  initialState,
  reducers: {
    clearLearningData: (state) => {
      return { ...initialState };
    },
    clearLearningError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // ==================== fetchEnrollments ====================
      .addCase(fetchEnrollments.pending, (state, action) => {
        const { clerkUserId, forceRefresh } = parseFetchEnrollmentsArg(action.meta.arg);
        const canUseCache = !forceRefresh
          && state.lastFetchedUserId === clerkUserId
          && isFresh(state.lastFetchedAt, ENROLLMENTS_CACHE_TTL_MS)
          && Array.isArray(state.enrollments);

        state.loading = !canUseCache;
        state.error = null;
      })
      .addCase(fetchEnrollments.fulfilled, (state, action) => {
        state.enrollments = action.payload.enrollments;
        state.statistics = calculateStatistics(action.payload.enrollments);
        state.lastFetchedAt = action.payload.fetchedAt;
        state.lastFetchedUserId = action.payload.clerkUserId || state.lastFetchedUserId;
        state.loading = false;
      })
      .addCase(fetchEnrollments.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      
      // ==================== syncLearningProgress ====================
      .addCase(syncLearningProgress.pending, (state) => {
        state.syncing = true;
      })
      .addCase(syncLearningProgress.fulfilled, (state, action) => {
        state.enrollments = action.payload;
        state.statistics = calculateStatistics(action.payload);
        state.lastFetchedAt = nowTs();
        state.lastFetchedUserId = action.meta.arg || state.lastFetchedUserId;
        state.syncing = false;
      })
      .addCase(syncLearningProgress.rejected, (state, action) => {
        state.syncing = false;
        state.error = action.payload;
      })
      
      // ==================== enrollInLevel ====================
      .addCase(enrollInLevel.pending, (state) => {
        state.loading = true;
      })
      .addCase(enrollInLevel.fulfilled, (state) => {
        state.loading = false;
        // Data will be updated by syncLearningProgress
      })
      .addCase(enrollInLevel.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      
      // ==================== completeLevel ====================
      .addCase(completeLevel.pending, (state) => {
        state.loading = true;
      })
      .addCase(completeLevel.fulfilled, (state) => {
        state.loading = false;
        // Data will be updated by syncLearningProgress
      })
      .addCase(completeLevel.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      
      // ==================== updateTopicProgress ====================
      .addCase(updateTopicProgress.pending, (state, action) => {
        state.syncing = true;
        // OPTIMISTIC UPDATE: Immediately update UI
        const { skillId, level, topicId, completed } = action.meta.arg;
        const enrollment = state.enrollments.find((entry) => entry?.skill?._id === skillId && entry.level === level);
        if (enrollment && enrollment.progress && enrollment.progress[level]) {
          const topic = enrollment.progress[level].find(t => t.topicId === topicId);
          if (topic) {
            topic.completed = completed;
            // Recalculate completion
            const totalTopics = enrollment.progress[level].length;
            const completedTopics = enrollment.progress[level].filter(t => t.completed).length;
            enrollment.completedTopics = completedTopics;
            enrollment.totalTopics = totalTopics;
            enrollment.completion = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
          }
        }
      })
      .addCase(updateTopicProgress.fulfilled, (state) => {
        state.syncing = false;
        // Data will be updated by syncLearningProgress
      })
      .addCase(updateTopicProgress.rejected, (state, action) => {
        state.syncing = false;
        state.error = action.payload;
        // Note: Could add rollback logic here if needed
      })
      
      // ==================== unenrollFromCourse ====================
      .addCase(unenrollFromCourse.pending, (state) => {
        state.loading = true;
      })
      .addCase(unenrollFromCourse.fulfilled, (state, action) => {
        state.loading = false;
        const { skillId } = action.payload;
        // Remove all enrollments for this skill (all levels)
        state.enrollments = state.enrollments.filter(e => {
          const currentSkillId = e.skillId || e.skill?._id || e.skill;
          return currentSkillId !== skillId;
        });
        // Recalculate statistics
        state.statistics = calculateStatistics(state.enrollments);
      })
      .addCase(unenrollFromCourse.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

// ==================== HELPER FUNCTIONS ====================

/**
 * Calculate statistics from enrollments
 * NOTE: Backend now returns SUB-COURSES and SPECIALIZATIONS
 * - Sub-courses: Individual level courses (Python - Beginner, Python - Intermediate, etc.)
 * - Specializations: Bundles created when all 3 sub-courses of a skill are completed
 */
function calculateStatistics(enrollments) {
  if (!enrollments || enrollments.length === 0) {
    return {
      totalEnrolled: 0,
      completedCourses: 0,
      inProgressCourses: 0,
      specializations: 0,
      beginnerCompleted: 0,
      intermediateInProgress: 0,
      sectionsCompleted: 0,
      overallProgress: 0,
      subCourses: {
        total: 0,
        completed: 0,
        inProgress: 0,
      },
    };
  }

  // Separate sub-courses and specializations
  const subCourses = enrollments.filter(e => e.isSubCourse);
  const specializations = enrollments.filter(e => e.isSpecialization);
  
  // Count sub-courses
  const subCoursesTotal = subCourses.length;
  const subCoursesCompleted = subCourses.filter(e => e.completed === true).length;
  const subCoursesInProgress = subCourses.filter(e => e.status === 'in-progress').length;
  
  // Total enrolled = sub-courses (don't double count specializations)
  const totalEnrolled = subCoursesTotal;
  const completedCourses = subCoursesCompleted;
  const inProgressCourses = subCoursesInProgress;
  
  // Count beginner sub-courses completed
  const beginnerCompleted = subCourses.filter(
    e => e.level === 'beginner' && e.completed === true
  ).length;
  
  // Count intermediate in progress
  const intermediateInProgress = subCourses.filter(
    e => e.level === 'intermediate' && e.status === 'in-progress'
  ).length;
  
  // Count total completed topics across all sub-courses
  const sectionsCompleted = subCourses.reduce(
    (sum, e) => sum + (e.completedTopics || 0), 0
  );
  
  // Calculate overall progress (average across all sub-courses, not including specializations)
  const overallProgress = subCoursesTotal > 0 
    ? Math.round(subCourses.reduce((sum, e) => sum + (e.progressPercentage || 0), 0) / subCoursesTotal)
    : 0;

  return {
    totalEnrolled,
    completedCourses,
    inProgressCourses,
    specializations: specializations.length,
    beginnerCompleted,
    intermediateInProgress,
    sectionsCompleted,
    overallProgress,
    subCourses: {
      total: subCoursesTotal,
      completed: subCoursesCompleted,
      inProgress: subCoursesInProgress,
    },
  };
}

// ==================== ACTIONS ====================

export const { clearLearningData, clearLearningError } = learningSlice.actions;

// ==================== SELECTORS ====================

const selectLearningState = (state) => state.learning;

export const selectEnrollments = createSelector(
  [selectLearningState],
  (learningState) => learningState.enrollments
);

export const selectLearningStatistics = createSelector(
  [selectLearningState],
  (learningState) => learningState.statistics
);

export const selectLearningLoading = createSelector(
  [selectLearningState],
  (learningState) => learningState.loading
);

export const selectLearningSyncing = createSelector(
  [selectLearningState],
  (learningState) => learningState.syncing
);

export const selectLearningError = createSelector(
  [selectLearningState],
  (learningState) => learningState.error
);

// Get only sub-courses (not specializations)
export const selectSubCourses = createSelector(
  [selectEnrollments],
  (enrollments) => enrollments.filter((entry) => entry.isSubCourse)
);

// Get only specializations
export const selectSpecializations = createSelector(
  [selectEnrollments],
  (enrollments) => enrollments.filter((entry) => entry.isSpecialization)
);

// Get in-progress sub-courses
export const selectInProgressSubCourses = createSelector(
  [selectSubCourses],
  (subCourses) => subCourses.filter((entry) => entry.status === 'in-progress')
);

// Get completed sub-courses
export const selectCompletedSubCourses = createSelector(
  [selectSubCourses],
  (subCourses) => subCourses.filter((entry) => entry.completed === true)
);

// Get specific enrollment by skill ID
export const selectEnrollmentBySkill = (skillId) => createSelector(
  [selectEnrollments],
  (enrollments) => {
    const normalizedSkillId = String(skillId || '');
    if (!normalizedSkillId) return null;
    return enrollments.find((entry) => String(entry?.skill?._id || '') === normalizedSkillId) || null;
  }
);

// ==================== REDUCER ====================

export default learningSlice.reducer;
