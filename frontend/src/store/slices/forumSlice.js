import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../api/axios'; // Adjust path if necessary

// Async Thunks
export const fetchPosts = createAsyncThunk('forum/fetchPosts', async ({ page = 1, sort = 'latest' }, { rejectWithValue }) => {
  try {
    const response = await api.get(`/posts?page=${page}&limit=10&sort=${sort}`);
    return response.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Failed to fetch posts');
  }
});

export const fetchPostById = createAsyncThunk('forum/fetchPostById', async (id, { rejectWithValue }) => {
  try {
    const response = await api.get(`/posts/${id}`);
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Failed to fetch post');
  }
});

export const createPost = createAsyncThunk('forum/createPost', async (postData, { rejectWithValue }) => {
  try {
    const response = await api.post('/posts', postData);
    return response.data.data;
  } catch (error) {
    return rejectWithValue({
      status: error?.status || error?.response?.status,
      message: error?.message || 'Failed to create post',
    });
  }
});

export const uploadImage = createAsyncThunk('forum/uploadImage', async (files, { rejectWithValue }) => {
  try {
    const formData = new FormData();
    if (Array.isArray(files) || files instanceof FileList) {
      Array.from(files).forEach(file => {
        formData.append('images', file);
      });
    } else {
      formData.append('images', files);
    }
    const response = await api.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Failed to upload image');
  }
});

export const likePost = createAsyncThunk('forum/likePost', async (payload, { rejectWithValue }) => {
  try {
    // If payload is an object { id, action }, use that, otherwise assume it's just the id (default like)
    const id = typeof payload === 'object' ? payload.id : payload;
    const actionData = typeof payload === 'object' && payload.action ? { action: payload.action } : {};
    
    const response = await api.post(`/posts/${id}/like`, actionData);
    return { postId: id, data: response.data.data };
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to toggle like');
  }
});

export const repostPost = createAsyncThunk('forum/repostPost', async ({ postId, repostCaption, communityId }, { rejectWithValue }) => {
  try {
    const payload = { repostCaption };
    if (communityId) {
      payload.communityId = communityId;
    }
    const response = await api.post(`/posts/${postId}/repost`, payload);
    return response.data.data;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Failed to repost');
  }
});

export const deletePost = createAsyncThunk('forum/deletePost', async (id, { rejectWithValue }) => {
  try {
    await api.delete(`/posts/${id}`);
    return id;
  } catch (error) {
    return rejectWithValue(error.response?.data?.message || 'Failed to delete post');
  }
});

const initialState = {
  posts: [],
  currentPost: null,
  pagination: { total: 0, page: 1, pages: 1 },
  loading: false,
  error: null,
  feedScrollPosition: 0,
};

const forumSlice = createSlice({
  name: 'forum',
  initialState,
  reducers: {
    setFeedScrollPosition: (state, action) => {
      state.feedScrollPosition = action.payload;
    },
    clearCurrentPost: (state) => {
      state.currentPost = null;
    },
    incrementCommentCount: (state, action) => {
      const postId = action.payload;
      
      // Update in posts list
      const postInList = state.posts.find(p => p._id === postId || p.id === postId);
      if (postInList) {
        postInList.commentCount = (postInList.commentCount || 0) + 1;
      }
      
      // Update in current post details view
      if (state.currentPost && (state.currentPost._id === postId || state.currentPost.id === postId)) {
        state.currentPost.commentCount = (state.currentPost.commentCount || 0) + 1;
      }
    },
    updateCommentCount: (state, action) => {
      const { postId, delta } = action.payload;
      const postInList = state.posts.find(p => p._id === postId || p.id === postId);
      if (postInList) {
        postInList.commentCount = Math.max(0, (postInList.commentCount || 0) + delta);
      }
      if (state.currentPost && (state.currentPost._id === postId || state.currentPost.id === postId)) {
        state.currentPost.commentCount = Math.max(0, (state.currentPost.commentCount || 0) + delta);
      }
    },
    resetPosts: (state) => {
      state.posts = [];
      state.pagination = { total: 0, page: 1, pages: 1 };
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPosts.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPosts.fulfilled, (state, action) => {
        state.loading = false;
        if (action.meta.arg.page === 1) {
           state.posts = action.payload.data;
        } else {
           state.posts = [...state.posts, ...action.payload.data];
        }
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchPosts.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchPostById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPostById.fulfilled, (state, action) => {
        state.loading = false;
        state.currentPost = action.payload;
      })
      .addCase(fetchPostById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(createPost.fulfilled, (state, action) => {
        state.posts.unshift(action.payload);
      })
      .addCase(repostPost.fulfilled, (state, action) => {
        state.posts.unshift(action.payload);
      })
      .addCase(likePost.fulfilled, (state, action) => {
        const { postId, data } = action.payload;
        const post = state.posts.find(p => p._id === postId || p.id === postId);
        if (post) {
            post.upvotes = data.upvotes;
            post.downvotes = data.downvotes;
        }
        if (state.currentPost && (state.currentPost._id === postId || state.currentPost.id === postId)) {
          state.currentPost.upvotes = data.upvotes;
          state.currentPost.downvotes = data.downvotes;
        }
      })
      .addCase(deletePost.fulfilled, (state, action) => {
        state.posts = state.posts.filter((p) => p._id !== action.payload && p.id !== action.payload);
        if (state.currentPost && (state.currentPost._id === action.payload || state.currentPost.id === action.payload)) {
          state.currentPost = null;
        }
      });
  },
});

export const { clearCurrentPost, resetPosts, incrementCommentCount, updateCommentCount, setFeedScrollPosition } = forumSlice.actions;

export default forumSlice.reducer;
