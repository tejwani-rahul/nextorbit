import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';
import apiClient from '../../../api/axios';

const ENROLLMENT_CACHE_TTL_MS = 2 * 60 * 1000;

const nowTs = () => Date.now();

const isFresh = (timestamp, ttlMs) => {
  if (!Number.isFinite(Number(timestamp))) return false;
  return nowTs() - Number(timestamp) < ttlMs;
};

const normalizeSkillId = (value) => String(value || '');

const parseSkillEnrollmentArgs = (args) => {
  if (typeof args === 'object' && args !== null) {
    return {
      skillId: normalizeSkillId(args.skillId || args.id),
      forceRefresh: Boolean(args.forceRefresh),
    };
  }

  return {
    skillId: normalizeSkillId(args),
    forceRefresh: false,
  };
};

const getSkillIdFromEnrollment = (enrollment) => {
  if (!enrollment) return '';
  if (typeof enrollment.skillId === 'string') return enrollment.skillId;
  if (enrollment.skillId?._id) return String(enrollment.skillId._id);
  if (enrollment.skill?._id) return String(enrollment.skill._id);
  return '';
};

const setEnrollmentCacheEntry = (state, skillId, enrollment, fetchedAt = nowTs()) => {
  if (!skillId) return;

  state.enrollmentBySkillId[skillId] = enrollment;
  state.enrollmentFetchedAtBySkillId[skillId] = fetchedAt;
};

const setCurrentEnrollmentBySkill = (state, skillId, enrollment) => {
  if (!skillId) return;
  state.currentSkillId = skillId;
  state.currentEnrollment = enrollment;
};

const mergeEnrollmentIntoState = (state, enrollment, fetchedAt = nowTs()) => {
  const skillId = getSkillIdFromEnrollment(enrollment);
  if (!skillId) return;

  setCurrentEnrollmentBySkill(state, skillId, enrollment);
  setEnrollmentCacheEntry(state, skillId, enrollment, fetchedAt);

  const index = state.enrollments.findIndex(
    (entry) => getSkillIdFromEnrollment(entry) === skillId
  );

  if (index !== -1) {
    state.enrollments[index] = enrollment;
  } else {
    state.enrollments.push(enrollment);
  }
};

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
  async ({ skillId, level, topicId, completed, unitId }, { rejectWithValue }) => {
    try {
      const response = await apiClient.post(
        `/skills/${skillId}/update-progress`,
        { level, topicId, completed, unitId }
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
  async (args, { rejectWithValue, getState }) => {
    const { skillId, forceRefresh } = parseSkillEnrollmentArgs(args);
    if (!skillId) {
      return rejectWithValue('Skill id is required');
    }

    const state = getState().levelEnrollment;
    const cachedEnrollment = state.enrollmentBySkillId?.[skillId];
    const cachedFetchedAt = state.enrollmentFetchedAtBySkillId?.[skillId];
    if (!forceRefresh && isFresh(cachedFetchedAt, ENROLLMENT_CACHE_TTL_MS)) {
      return {
        skillId,
        enrollment: cachedEnrollment ?? null,
        fetchedAt: cachedFetchedAt,
        fromCache: true,
      };
    }

    try {
      const response = await apiClient.get(
        `/skills/${skillId}/enrollment-status`
      );
      return {
        skillId,
        enrollment: response.data?.data ?? null,
        fetchedAt: nowTs(),
        fromCache: false,
      };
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

    // Cache by skill id for fast route-to-route navigation
    enrollmentBySkillId: {},
    enrollmentFetchedAtBySkillId: {},
    currentSkillId: null,
    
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
      state.currentSkillId = null;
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
        state.successMessage = 'Successfully enrolled in level!';
        mergeEnrollmentIntoState(state, action.payload);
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
        state.successMessage = 'Level completed! 🎉';
        mergeEnrollmentIntoState(state, action.payload);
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
          const { level, topicId, completed, unitId, totalUnits } = action.meta.arg;
          const progress = state.currentEnrollment.progress;
          
          if (progress && progress[level]) {
            const topic = progress[level].find(t => t.topicId === topicId);
            if (topic) {
              if (unitId) {
                const normalizedUnitId = String(unitId);
                const currentCompletedUnits = Array.isArray(topic.completedUnitIds)
                  ? [...topic.completedUnitIds]
                  : [];
                const completedSet = new Set(currentCompletedUnits.map((id) => String(id)));

                if (completed) {
                  completedSet.add(normalizedUnitId);
                } else {
                  completedSet.delete(normalizedUnitId);
                }

                topic.completedUnitIds = Array.from(completedSet);
                if (Number.isFinite(Number(totalUnits)) && Number(totalUnits) > 0) {
                  topic.completed = topic.completedUnitIds.length >= Number(totalUnits);
                } else if (!completed) {
                  topic.completed = false;
                }
              } else {
                topic.completed = completed;
              }
              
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
        mergeEnrollmentIntoState(state, action.payload);
      })
      .addCase(updateTopicProgress.rejected, (state, action) => {
        state.progressLoading = false;
        state.progressError = action.payload;
      });

    // Fetch skill enrollment
    builder
      .addCase(fetchSkillEnrollment.pending, (state, action) => {
        const { skillId, forceRefresh } = parseSkillEnrollmentArgs(action.meta.arg);
        const cachedFetchedAt = state.enrollmentFetchedAtBySkillId[skillId];
        const useCache = !forceRefresh && isFresh(cachedFetchedAt, ENROLLMENT_CACHE_TTL_MS);

        state.enrollmentLoading = !useCache;
        state.enrollmentError = null;
      })
      .addCase(fetchSkillEnrollment.fulfilled, (state, action) => {
        state.enrollmentLoading = false;

        const { skillId, enrollment, fetchedAt } = action.payload;
        setCurrentEnrollmentBySkill(state, skillId, enrollment);
        setEnrollmentCacheEntry(state, skillId, enrollment, fetchedAt);

        if (enrollment) {
          const index = state.enrollments.findIndex(
            (entry) => getSkillIdFromEnrollment(entry) === skillId
          );

          if (index !== -1) {
            state.enrollments[index] = enrollment;
          }
        } else {
          state.enrollments = state.enrollments.filter(
            (entry) => getSkillIdFromEnrollment(entry) !== skillId
          );
        }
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

        (action.payload || []).forEach((enrollment) => {
          const skillId = getSkillIdFromEnrollment(enrollment);
          if (!skillId) return;
          setEnrollmentCacheEntry(state, skillId, enrollment, nowTs());
        });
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
        state.successMessage = 'Successfully unenrolled from level';
        mergeEnrollmentIntoState(state, action.payload);
      })
      .addCase(unenrollFromLevel.rejected, (state, action) => {
        state.enrollmentLoading = false;
        state.enrollmentError = action.payload;
      });
  },
});

// ==================== SELECTORS ====================

const selectLevelEnrollmentState = (state) => state.levelEnrollment;

export const selectEnrollments = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.enrollments
);

export const selectCurrentEnrollment = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.currentEnrollment
);

export const selectLoading = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.loading
);

export const selectEnrollmentLoading = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.enrollmentLoading
);

export const selectProgressLoading = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.progressLoading
);

export const selectError = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.error
);

export const selectEnrollmentError = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.enrollmentError
);

export const selectProgressError = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.progressError
);

export const selectSuccessMessage = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.successMessage
);

const selectEnrollmentCacheMap = createSelector(
  [selectLevelEnrollmentState],
  (levelEnrollmentState) => levelEnrollmentState.enrollmentBySkillId
);

export const selectEnrollmentCacheBySkill = (skillId) => createSelector(
  [selectEnrollmentCacheMap],
  (enrollmentMap) => enrollmentMap[String(skillId || '')] || null
);

// Helper selector to check if enrolled in a skill
export const selectIsEnrolledInSkill = (skillId) => createSelector(
  [selectEnrollments],
  (enrollments) => {
    const normalizedSkillId = String(skillId || '');
    if (!normalizedSkillId) return false;
    return enrollments.some((enrollment) => getSkillIdFromEnrollment(enrollment) === normalizedSkillId);
  }
);

// Helper selector to get enrollment by skill ID
export const selectEnrollmentBySkillId = (skillId) => createSelector(
  [selectEnrollments],
  (enrollments) => {
    const normalizedSkillId = String(skillId || '');
    if (!normalizedSkillId) return null;
    return enrollments.find((enrollment) => getSkillIdFromEnrollment(enrollment) === normalizedSkillId) || null;
  }
);

export const { clearError, clearSuccessMessage, clearCurrentEnrollment } = levelEnrollmentSlice.actions;
export default levelEnrollmentSlice.reducer;
