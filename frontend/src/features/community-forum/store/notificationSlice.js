import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../../api/axios';

// ---------------------------------------------------------------------------
// Cache durations (ms) — prevents duplicate fetches, not used for polling
// ---------------------------------------------------------------------------
const STALE_LIST_MS = 5 * 60_000;  // 5 min — full notification list
const STALE_COUNT_MS = 5 * 60_000; // 5 min — unread count

function normalizeListArgs(arg) {
  return {
    page: Number(arg?.page ?? 1),
    limit: Number(arg?.limit ?? 20),
    force: Boolean(arg?.force),
  };
}

function getNotificationIdentity(notif) {
  return notif?.id || notif?._id || null;
}

function mergeNotifications(existingItems, incomingItems) {
  const merged = [...existingItems];
  const seen = new Set(existingItems.map((notif) => getNotificationIdentity(notif)).filter(Boolean));

  incomingItems.forEach((notif) => {
    const identity = getNotificationIdentity(notif);
    if (!identity || !seen.has(identity)) {
      merged.push(notif);
      if (identity) seen.add(identity);
    }
  });

  return merged;
}

// ---------------------------------------------------------------------------
// Async Thunks
// ---------------------------------------------------------------------------

export const fetchNotifications = createAsyncThunk(
  'notifications/fetchNotifications',
  async ({ page = 1, limit = 20 } = {}, { rejectWithValue }) => {
    try {
      const res = await api.get(`/notifications?page=${page}&limit=${limit}`);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to fetch notifications');
    }
  },
  {
    // Skip if we already have fresh data (unless force = true)
    condition: (arg, { getState }) => {
      const { page, limit, force } = normalizeListArgs(arg);
      if (force || page > 1) return true;

      const queryKey = `${page}:${limit}`;
      const { lastFetchedAt, lastListQueryKey } = getState().notifications;
      if (lastListQueryKey !== queryKey) return true;
      if (lastFetchedAt && Date.now() - lastFetchedAt < STALE_LIST_MS) return false;
      return true;
    },
  }
);

export const fetchUnreadCount = createAsyncThunk(
  'notifications/fetchUnreadCount',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.get('/notifications/count');
      return res.data.unreadCount;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to fetch unread count');
    }
  },
  {
    condition: (arg, { getState }) => {
      if (arg?.force) return true;
      const { lastCountFetchedAt } = getState().notifications;
      if (lastCountFetchedAt && Date.now() - lastCountFetchedAt < STALE_COUNT_MS) return false;
      return true;
    },
  }
);

export const markNotificationRead = createAsyncThunk(
  'notifications/markRead',
  async (id, { rejectWithValue }) => {
    try {
      await api.put(`/notifications/${id}/read`);
      return id;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to mark as read');
    }
  }
);

export const markAllNotificationsRead = createAsyncThunk(
  'notifications/markAllRead',
  async (_, { rejectWithValue }) => {
    try {
      await api.put('/notifications/read-all');
      return true;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to mark all as read');
    }
  }
);

export const deleteNotification = createAsyncThunk(
  'notifications/deleteOne',
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/notifications/${id}`);
      return id;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to delete notification');
    }
  }
);

export const deleteAllNotifications = createAsyncThunk(
  'notifications/deleteAll',
  async (_, { rejectWithValue }) => {
    try {
      await api.delete('/notifications');
      return true;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to delete all notifications');
    }
  }
);

// ---------------------------------------------------------------------------
// Slice
// ---------------------------------------------------------------------------

const notificationSlice = createSlice({
  name: 'notifications',
  initialState: {
    items: [],
    unreadCount: 0,
    loading: false,
    error: null,
    pagination: {
      page: 1,
      pages: 1,
      total: 0,
    },
    lastFetchedAt: null,
    lastListQueryKey: null,
    lastCountFetchedAt: null,
  },
  reducers: {
    clearNotificationError: (state) => {
      state.error = null;
    },
    // Optimistic: mark a notification read instantly in the UI
    optimisticMarkRead: (state, action) => {
      const id = action.payload;
      const notif = state.items.find((n) => (n.id || n._id) === id);
      if (notif && !notif.read) {
        notif.read = true;
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      }
    },
    // Optimistic: remove a notification from the list
    optimisticDelete: (state, action) => {
      const id = action.payload;
      const idx = state.items.findIndex((n) => (n.id || n._id) === id);
      if (idx !== -1) {
        if (!state.items[idx].read) {
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
        state.items.splice(idx, 1);
        state.pagination.total = Math.max(0, state.pagination.total - 1);
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // --- fetchNotifications ---
      .addCase(fetchNotifications.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        const { page, limit } = normalizeListArgs(action.meta.arg);
        const incomingItems = action.payload.data || [];

        state.loading = false;
        state.items = page > 1
          ? mergeNotifications(state.items, incomingItems)
          : incomingItems;
        state.unreadCount = action.payload.unreadCount ?? state.unreadCount;
        state.pagination = action.payload.pagination || state.pagination;
        state.lastFetchedAt = Date.now();
        state.lastListQueryKey = `${page}:${limit}`;
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      // --- fetchUnreadCount ---
      .addCase(fetchUnreadCount.fulfilled, (state, action) => {
        state.unreadCount = action.payload;
        state.lastCountFetchedAt = Date.now();
      })

      // --- markRead ---
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const id = action.payload;
        const notif = state.items.find((n) => (n.id || n._id) === id);
        if (notif && !notif.read) {
          notif.read = true;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
      })

      // --- markAllRead ---
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        state.items.forEach((n) => {
          n.read = true;
        });
        state.unreadCount = 0;
      })

      // --- deleteOne ---
      .addCase(deleteNotification.fulfilled, (state, action) => {
        const id = action.payload;
        const idx = state.items.findIndex((n) => (n.id || n._id) === id);
        if (idx !== -1) {
          if (!state.items[idx].read) {
            state.unreadCount = Math.max(0, state.unreadCount - 1);
          }
          state.items.splice(idx, 1);
          state.pagination.total = Math.max(0, state.pagination.total - 1);
        }
      })

      // --- deleteAll ---
      .addCase(deleteAllNotifications.fulfilled, (state) => {
        state.items = [];
        state.unreadCount = 0;
        state.pagination = { page: 1, pages: 1, total: 0 };
      });
  },
});

export const {
  clearNotificationError,
  optimisticMarkRead,
  optimisticDelete,
} = notificationSlice.actions;

export default notificationSlice.reducer;
