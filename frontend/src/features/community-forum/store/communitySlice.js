import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../api/axios';

const DEFAULT_PAGINATION = { total: 0, page: 1, pages: 1 };
const COMMUNITY_POSTS_CACHE_TTL_MS = 30 * 1000;

const buildCommunityPostsCacheKey = ({
  communityId,
  page = 1,
  limit = 10,
  sort = 'latest',
  timeframe = 'all',
}) => `${communityId}|${page}|${limit}|${sort}|${timeframe}`;

const isCommunityPostsCacheFresh = (cacheEntry) => {
  if (!cacheEntry) {
    return false;
  }
  return Date.now() - cacheEntry.fetchedAt < COMMUNITY_POSTS_CACHE_TTL_MS;
};

const getEntityId = (entity) => (entity?.id || entity?._id || '').toString();

const patchCommunityAcrossState = (state, communityId, mutator) => {
  const targetId = String(communityId || '');
  if (!targetId) {
    return;
  }

  state.communities.forEach((community) => {
    if (getEntityId(community) === targetId) {
      mutator(community);
    }
  });

  if (state.currentCommunity && getEntityId(state.currentCommunity) === targetId) {
    mutator(state.currentCommunity);
  }

  Object.keys(state.communityDetailsBySlug).forEach((slug) => {
    const community = state.communityDetailsBySlug[slug];
    if (getEntityId(community) === targetId) {
      mutator(community);
    }
  });
};

// --- Async Thunks ---

export const fetchCommunities = createAsyncThunk(
  'community/fetchCommunities',
  async ({ page = 1, limit = 20 } = {}, { rejectWithValue }) => {
    try {
      const response = await api.get(`/communities?page=${page}&limit=${limit}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch communities');
    }
  }
);

export const fetchCommunityBySlug = createAsyncThunk(
  'community/fetchCommunityBySlug',
  async (slug, { rejectWithValue }) => {
    try {
      const response = await api.get(`/communities/${slug}`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch community');
    }
  }
);

export const fetchCommunityPosts = createAsyncThunk(
  'community/fetchCommunityPosts',
  async (
    { communityId, page = 1, limit = 10, sort = 'latest', timeframe = 'all', forceRefresh = false },
    { getState, rejectWithValue, signal }
  ) => {
    if (!communityId) {
      return rejectWithValue('Community id is required');
    }

    const requestMeta = {
      communityId,
      page,
      limit,
      sort,
      timeframe,
    };

    const cacheKey = buildCommunityPostsCacheKey(requestMeta);
    const cachedEntry = getState().community.communityPostsCache[cacheKey];

    if (!forceRefresh && isCommunityPostsCacheFresh(cachedEntry)) {
      return {
        data: cachedEntry.data,
        pagination: cachedEntry.pagination,
        meta: requestMeta,
        fetchedAt: cachedEntry.fetchedAt,
        fromCache: true,
      };
    }

    try {
      const response = await api.get(`/posts/community/${communityId}`, {
        params: { page, limit, sort, timeframe },
        signal,
      });

      return {
        data: response.data?.data || [],
        pagination: response.data?.pagination || DEFAULT_PAGINATION,
        meta: requestMeta,
        fetchedAt: Date.now(),
        fromCache: false,
      };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch community posts');
    }
  }
);

export const createCommunity = createAsyncThunk(
  'community/createCommunity',
  async ({ name, description, avatar, banner }, { rejectWithValue }) => {
    try {
      const response = await api.post('/communities', { name, description, avatar, banner });
      return response.data.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create community');
    }
  }
);

export const followCommunity = createAsyncThunk(
  'community/followCommunity',
  async (communityId, { rejectWithValue }) => {
    try {
      const response = await api.post(`/communities/${communityId}/follow`);
      return { communityId, ...response.data.data };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to follow community');
    }
  }
);

export const unfollowCommunity = createAsyncThunk(
  'community/unfollowCommunity',
  async (communityId, { rejectWithValue }) => {
    try {
      const response = await api.post(`/communities/${communityId}/unfollow`);
      return { communityId, ...response.data.data };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to unfollow community');
    }
  }
);

// --- Slice ---

const initialState = {
  communities: [],
  currentCommunity: null,
  currentCommunitySlug: null,
  communityDetailsBySlug: {},
  pagination: DEFAULT_PAGINATION,
  communityPosts: [],
  communityPostsPagination: DEFAULT_PAGINATION,
  communityPostsCache: {},
  activeCommunityPostsKey: null,
  activeCommunityPostsRequestId: null,
  loading: false,
  currentCommunityLoading: false,
  postsLoading: false,
  error: null,
  postsError: null,
};

const communitySlice = createSlice({
  name: 'community',
  initialState,
  reducers: {
    clearCurrentCommunity: (state) => {
      state.currentCommunity = null;
      state.currentCommunitySlug = null;
    },
    resetCommunityPostsView: (state) => {
      state.communityPosts = [];
      state.communityPostsPagination = DEFAULT_PAGINATION;
      state.postsLoading = false;
      state.postsError = null;
      state.activeCommunityPostsKey = null;
      state.activeCommunityPostsRequestId = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch communities
      .addCase(fetchCommunities.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCommunities.fulfilled, (state, action) => {
        state.loading = false;
        state.communities = action.payload.data;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchCommunities.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch single community by slug
      .addCase(fetchCommunityBySlug.pending, (state, action) => {
        const requestedSlug = action.meta.arg;
        state.currentCommunityLoading = true;
        state.error = null;

        if (requestedSlug !== state.currentCommunitySlug) {
          state.currentCommunitySlug = requestedSlug;
          state.currentCommunity = state.communityDetailsBySlug[requestedSlug] || null;
        }
      })
      .addCase(fetchCommunityBySlug.fulfilled, (state, action) => {
        const requestedSlug = action.meta.arg;
        const community = action.payload;
        const resolvedSlug = community?.slug || requestedSlug;

        state.currentCommunityLoading = false;
        state.currentCommunity = action.payload;

        if (resolvedSlug) {
          state.communityDetailsBySlug[resolvedSlug] = community;
        }
        if (requestedSlug && requestedSlug !== resolvedSlug) {
          state.communityDetailsBySlug[requestedSlug] = community;
        }

        state.currentCommunitySlug = resolvedSlug || requestedSlug || null;
      })
      .addCase(fetchCommunityBySlug.rejected, (state, action) => {
        state.currentCommunityLoading = false;
        state.error = action.payload;
        state.currentCommunity = null;
      })
      // Fetch community posts
      .addCase(fetchCommunityPosts.pending, (state, action) => {
        const cacheKey = buildCommunityPostsCacheKey(action.meta.arg);
        const cachedEntry = state.communityPostsCache[cacheKey];

        state.postsLoading = true;
        state.postsError = null;
        state.activeCommunityPostsKey = cacheKey;
        state.activeCommunityPostsRequestId = action.meta.requestId;

        if (cachedEntry) {
          state.communityPosts = cachedEntry.data;
          state.communityPostsPagination = cachedEntry.pagination;
        } else {
          state.communityPosts = [];
          state.communityPostsPagination = DEFAULT_PAGINATION;
        }
      })
      .addCase(fetchCommunityPosts.fulfilled, (state, action) => {
        if (state.activeCommunityPostsRequestId !== action.meta.requestId) {
          return;
        }

        const { data, pagination, meta, fetchedAt } = action.payload;
        const cacheKey = buildCommunityPostsCacheKey(meta);

        state.postsLoading = false;
        state.communityPosts = data;
        state.communityPostsPagination = pagination;
        state.communityPostsCache[cacheKey] = {
          data,
          pagination,
          fetchedAt: fetchedAt || Date.now(),
        };
      })
      .addCase(fetchCommunityPosts.rejected, (state, action) => {
        if (state.activeCommunityPostsRequestId !== action.meta.requestId) {
          return;
        }

        state.postsLoading = false;
        state.postsError = action.payload;
      })
      // Create community
      .addCase(createCommunity.fulfilled, (state, action) => {
        const community = action.payload;
        state.communities.unshift(community);
        if (community?.slug) {
          state.communityDetailsBySlug[community.slug] = community;
        }
      })
      // Follow
      .addCase(followCommunity.fulfilled, (state, action) => {
        const { communityId, memberCount } = action.payload;
        patchCommunityAcrossState(state, communityId, (community) => {
          community.isFollowing = true;
          community.memberCount = memberCount;
        });
      })
      // Unfollow
      .addCase(unfollowCommunity.fulfilled, (state, action) => {
        const { communityId, memberCount } = action.payload;
        patchCommunityAcrossState(state, communityId, (community) => {
          community.isFollowing = false;
          community.memberCount = memberCount;
        });
      });
  },
});

export const { clearCurrentCommunity, resetCommunityPostsView } = communitySlice.actions;
export default communitySlice.reducer;
