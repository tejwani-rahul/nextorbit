import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../api/axios';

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
  pagination: { total: 0, page: 1, pages: 1 },
  loading: false,
  error: null,
};

const communitySlice = createSlice({
  name: 'community',
  initialState,
  reducers: {
    clearCurrentCommunity: (state) => {
      state.currentCommunity = null;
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
      .addCase(fetchCommunityBySlug.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCommunityBySlug.fulfilled, (state, action) => {
        state.loading = false;
        state.currentCommunity = action.payload;
      })
      .addCase(fetchCommunityBySlug.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Create community
      .addCase(createCommunity.fulfilled, (state, action) => {
        state.communities.unshift(action.payload);
      })
      // Follow
      .addCase(followCommunity.fulfilled, (state, action) => {
        const { communityId, memberCount } = action.payload;
        const c = state.communities.find(x => (x.id || x._id) === communityId);
        if (c) {
          c.isFollowing = true;
          c.memberCount = memberCount;
        }
        if (state.currentCommunity && (state.currentCommunity.id || state.currentCommunity._id) === communityId) {
          state.currentCommunity.isFollowing = true;
          state.currentCommunity.memberCount = memberCount;
        }
      })
      // Unfollow
      .addCase(unfollowCommunity.fulfilled, (state, action) => {
        const { communityId, memberCount } = action.payload;
        const c = state.communities.find(x => (x.id || x._id) === communityId);
        if (c) {
          c.isFollowing = false;
          c.memberCount = memberCount;
        }
        if (state.currentCommunity && (state.currentCommunity.id || state.currentCommunity._id) === communityId) {
          state.currentCommunity.isFollowing = false;
          state.currentCommunity.memberCount = memberCount;
        }
      });
  },
});

export const { clearCurrentCommunity } = communitySlice.actions;
export default communitySlice.reducer;
