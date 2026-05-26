import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../../api/axios';

const STALE_ACTIVITY_MS = 60 * 1000;

export const fetchCommunityActivity = createAsyncThunk(
  'communityActivity/fetchCommunityActivity',
  async (
    { communitiesLimit = 6, postsLimit = 4, notificationsLimit = 4, force = false } = {},
    { rejectWithValue }
  ) => {
    try {
      const response = await api.get('/communities/me/activity', {
        params: {
          communitiesLimit,
          postsLimit,
          notificationsLimit,
          force,
        },
      });
      return response.data?.data || {};
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to load community activity');
    }
  },
  {
    condition: (arg, { getState }) => {
      if (arg?.force) return true;
      const { lastFetchedAt, loading } = getState().communityActivity;
      if (loading) return false;
      if (lastFetchedAt && Date.now() - lastFetchedAt < STALE_ACTIVITY_MS) return false;
      return true;
    },
  }
);

const initialState = {
  joinedCommunities: [],
  latestPosts: [],
  recentInteractions: [],
  unreadInteractions: 0,
  loading: false,
  error: null,
  lastFetchedAt: null,
};

const communityActivitySlice = createSlice({
  name: 'communityActivity',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCommunityActivity.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCommunityActivity.fulfilled, (state, action) => {
        state.loading = false;
        state.joinedCommunities = action.payload.joinedCommunities || [];
        state.latestPosts = action.payload.latestPosts || [];
        state.recentInteractions = action.payload.recentInteractions || [];
        state.unreadInteractions = Number(action.payload.unreadInteractions || 0);
        state.lastFetchedAt = Date.now();
      })
      .addCase(fetchCommunityActivity.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Failed to load community activity';
      });
  },
});

export default communityActivitySlice.reducer;
