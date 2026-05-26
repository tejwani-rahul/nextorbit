import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';
import apiClient from '../../../api/axios';

const SKILL_LIST_CACHE_TTL_MS = 5 * 60 * 1000;
const SKILL_DETAIL_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_DETAIL_CACHE_ITEMS = 4;

const nowTs = () => Date.now();

const isFresh = (timestamp, ttlMs) => {
  if (!Number.isFinite(Number(timestamp))) return false;
  return nowTs() - Number(timestamp) < ttlMs;
};

const getSkillId = (skill) => String(skill?._id || skill?.id || '');

const parseListArgs = (args = {}) => ({
  trending: Boolean(args?.trending),
  forceRefresh: Boolean(args?.forceRefresh),
});

const parseSkillDetailArgs = (args) => {
  if (typeof args === 'object' && args !== null) {
    return {
      skillId: String(args.skillId || args.id || ''),
      forceRefresh: Boolean(args.forceRefresh),
    };
  }

  return {
    skillId: String(args || ''),
    forceRefresh: false,
  };
};

const toSkillSummary = (skill = {}) => ({
  _id: skill._id,
  id: skill.id,
  name: skill.name,
  description: skill.description,
  category: skill.category,
  icon: skill.icon,
  slug: skill.slug,
  difficulty: skill.difficulty,
  enrollmentCount: skill.enrollmentCount,
  trending: skill.trending,
  status: skill.status,
  isLLMGenerated: skill.isLLMGenerated,
  levels: Array.isArray(skill.levels) ? skill.levels : [],
  totalEstimatedTime: skill.totalEstimatedTime || null,
});

const upsertSummaryInList = (list = [], summary = {}) => {
  const summaryId = getSkillId(summary);
  if (!summaryId) return list;

  const index = list.findIndex((item) => getSkillId(item) === summaryId);
  if (index === -1) return list;

  const next = [...list];
  next[index] = {
    ...next[index],
    ...summary,
  };
  return next;
};

const setBoundedSkillDetailCache = (state, skillId, skill, fetchedAt) => {
  if (!skillId) return;

  state.detailCacheById[skillId] = { skill, fetchedAt };
  state.detailCacheOrder = state.detailCacheOrder.filter((id) => id !== skillId);
  state.detailCacheOrder.unshift(skillId);

  while (state.detailCacheOrder.length > MAX_DETAIL_CACHE_ITEMS) {
    const evicted = state.detailCacheOrder.pop();
    if (evicted) {
      delete state.detailCacheById[evicted];
    }
  }
};

const emptyGenerationState = {
  isGenerating: false,
  status: 'idle', // 'idle' | 'generating' | 'completed' | 'failed'
  skillName: '',
  phase: '',
  message: '',
  error: null,
  targetUrl: null, // stored on completion so navbar navigates user to the right skill page
  startedAt: null,
};

// Async thunks
export const fetchSkills = createAsyncThunk(
  'skills/fetchSkills',
  async (args = {}, { rejectWithValue, getState }) => {
    const { trending, forceRefresh } = parseListArgs(args);
    const listKey = trending ? 'trending' : 'all';

    const state = getState().skills;
    const cacheEntry = state.listCache[listKey];
    if (!forceRefresh && Array.isArray(cacheEntry?.items) && isFresh(cacheEntry.fetchedAt, SKILL_LIST_CACHE_TTL_MS)) {
      return {
        listKey,
        skills: cacheEntry.items,
        fetchedAt: cacheEntry.fetchedAt,
        fromCache: true,
      };
    }

    try {
      const query = trending ? '?trending=true' : '';
      const response = await apiClient.get(`/skills${query}`);
      const skills = Array.isArray(response.data?.data)
        ? response.data.data.map(toSkillSummary)
        : [];

      return {
        listKey,
        skills,
        fetchedAt: nowTs(),
        fromCache: false,
      };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch skills');
    }
  }
);

export const fetchSkillById = createAsyncThunk(
  'skills/fetchSkillById',
  async (args, { rejectWithValue, getState }) => {
    const { skillId, forceRefresh } = parseSkillDetailArgs(args);

    if (!skillId) {
      return rejectWithValue('Skill id is required');
    }

    const cached = getState().skills.detailCacheById[skillId];
    if (!forceRefresh && cached?.skill && isFresh(cached.fetchedAt, SKILL_DETAIL_CACHE_TTL_MS)) {
      return {
        skillId,
        skill: cached.skill,
        fetchedAt: cached.fetchedAt,
        fromCache: true,
      };
    }

    try {
      const response = await apiClient.get(`/skills/${skillId}`);
      return {
        skillId,
        skill: response.data.data,
        fetchedAt: nowTs(),
        fromCache: false,
      };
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
  listCache: {
    trending: { items: [], fetchedAt: 0 },
    all: { items: [], fetchedAt: 0 },
  },
  activeListKey: 'trending',
  currentSkill: null,
  currentSkillId: null,
  detailCacheById: {},
  detailCacheOrder: [],
  currentEnrollment: null,
  userEnrollments: [],
  listLoading: false,
  detailLoading: false,
  loading: false,
  error: null,
  generation: { ...emptyGenerationState },
};

const skillsSlice = createSlice({
  name: 'skills',
  initialState,
  reducers: {
    startSkillGeneration: (state, action) => {
      // Full reset first so no stale fields (e.g. targetUrl from a previous run) bleed in
      state.generation = {
        ...emptyGenerationState,
        isGenerating: true,
        status: 'generating',
        skillName: action.payload?.skillName || '',
        phase: action.payload?.phase || '',
        message: action.payload?.message || '',
        startedAt: Date.now(),
      };
    },
    updateSkillGeneration: (state, action) => {
      state.generation = {
        ...state.generation,
        ...action.payload,
      };
    },
    finishSkillGeneration: (state, action) => {
      // Keep skillName so navbar can show a clickable indicator.
      // Store targetUrl so the navbar can navigate directly to the skill page.
      state.generation.isGenerating = false;
      state.generation.status = 'completed';
      state.generation.error = null;
      if (action.payload?.targetUrl) {
        state.generation.targetUrl = action.payload.targetUrl;
      }
    },
    failSkillGeneration: (state, action) => {
      state.generation.isGenerating = false;
      state.generation.status = 'failed';
      state.generation.error = action.payload || { message: 'Generation failed' };
    },
    dismissSkillGeneration: (state) => {
      // Fully reset — called when user has acknowledged the result on-page
      state.generation = { ...emptyGenerationState };
    },
    clearCurrentSkill: (state) => {
      state.currentSkill = null;
      state.currentSkillId = null;
      state.currentEnrollment = null;
    },
    clearSkillListCache: (state) => {
      state.listCache = {
        trending: { items: [], fetchedAt: 0 },
        all: { items: [], fetchedAt: 0 },
      };
      state.skills = [];
    },
    clearSkillDetailCache: (state) => {
      state.detailCacheById = {};
      state.detailCacheOrder = [];
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Skills
      .addCase(fetchSkills.pending, (state, action) => {
        const { trending = false, forceRefresh = false } = parseListArgs(action.meta.arg);
        const listKey = trending ? 'trending' : 'all';
        const cacheEntry = state.listCache[listKey];
        const shouldUseCache = !forceRefresh
          && Array.isArray(cacheEntry?.items)
          && isFresh(cacheEntry.fetchedAt, SKILL_LIST_CACHE_TTL_MS);

        state.listLoading = !shouldUseCache;
        state.loading = state.listLoading || state.detailLoading;
        state.error = null;
      })
      .addCase(fetchSkills.fulfilled, (state, action) => {
        state.listLoading = false;
        state.loading = state.listLoading || state.detailLoading;

        const { listKey, skills, fetchedAt } = action.payload;
        state.activeListKey = listKey;
        state.skills = skills;
        state.listCache[listKey] = {
          items: skills,
          fetchedAt,
        };
      })
      .addCase(fetchSkills.rejected, (state, action) => {
        state.listLoading = false;
        state.loading = state.listLoading || state.detailLoading;
        state.error = action.payload;
      })
      // Fetch Skill By ID
      .addCase(fetchSkillById.pending, (state, action) => {
        const { skillId, forceRefresh } = parseSkillDetailArgs(action.meta.arg);
        const cached = state.detailCacheById[skillId];
        const shouldUseCache = !forceRefresh
          && cached?.skill
          && isFresh(cached.fetchedAt, SKILL_DETAIL_CACHE_TTL_MS);

        state.detailLoading = !shouldUseCache;
        state.loading = state.listLoading || state.detailLoading;
        state.error = null;
      })
      .addCase(fetchSkillById.fulfilled, (state, action) => {
        state.detailLoading = false;
        state.loading = state.listLoading || state.detailLoading;

        const { skillId, skill, fetchedAt } = action.payload;
        state.currentSkillId = skillId;
        state.currentSkill = skill;

        setBoundedSkillDetailCache(state, skillId, skill, fetchedAt);

        const summary = toSkillSummary(skill);
        state.skills = upsertSummaryInList(state.skills, summary);
        state.listCache.trending.items = upsertSummaryInList(state.listCache.trending.items, summary);
        state.listCache.all.items = upsertSummaryInList(state.listCache.all.items, summary);
      })
      .addCase(fetchSkillById.rejected, (state, action) => {
        state.detailLoading = false;
        state.loading = state.listLoading || state.detailLoading;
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

export const {
  startSkillGeneration,
  updateSkillGeneration,
  finishSkillGeneration,
  failSkillGeneration,
  dismissSkillGeneration,
  clearCurrentSkill,
  clearSkillListCache,
  clearSkillDetailCache,
  clearError,
} = skillsSlice.actions;

// Selectors
const selectSkillsState = (state) => state.skills;

export const selectSkills = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.skills
);

export const selectCurrentSkill = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.currentSkill
);

export const selectCurrentSkillId = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.currentSkillId
);

export const selectCurrentEnrollment = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.currentEnrollment
);

export const selectUserEnrollments = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.userEnrollments
);

export const selectSkillListCacheMeta = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.listCache
);

export const selectSkillDetailCacheSize = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.detailCacheOrder.length
);

export const selectSkillsLoading = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.loading || skillsState.listLoading || skillsState.detailLoading
);

export const selectSkillsError = createSelector(
  [selectSkillsState],
  (skillsState) => skillsState.error
);

export const selectSkillGeneration = (state) => state.skills.generation;

export const makeSelectSkillListByKey = (listKey = 'trending') => createSelector(
  [selectSkillListCacheMeta],
  (listCache) => listCache[listKey]?.items || []
);

export const makeSelectSkillDetailById = (skillId) => createSelector(
  [selectSkillsState],
  (skillsState) => {
    const normalizedId = String(skillId || '');
    if (!normalizedId) return null;

    const cachedSkill = skillsState.detailCacheById?.[normalizedId]?.skill;
    if (cachedSkill) return cachedSkill;

    return skillsState.skills.find((skill) => getSkillId(skill) === normalizedId) || null;
  }
);

export default skillsSlice.reducer;
