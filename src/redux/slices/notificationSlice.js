import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

export const fetchNotifications = createAsyncThunk(
  "notifications/fetchNotifications",
  async (params = {}, { rejectWithValue }) => {
    try {
      const response = await api.get("/notifications", { params });
      return {
        list: Array.isArray(response.data.data) ? response.data.data : [],
        unreadCount: Number(response.data.unreadCount) || 0,
        pagination: response.data.pagination || {
          page: 1,
          limit: 20,
          total: 0,
          pages: 1,
        },
      };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch notifications."
      );
    }
  }
);

export const fetchUnreadCount = createAsyncThunk(
  "notifications/fetchUnreadCount",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get("/notifications/unread-count");
      return Number(response.data.unreadCount) || 0;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch unread count."
      );
    }
  }
);

export const markNotificationRead = createAsyncThunk(
  "notifications/markNotificationRead",
  async (id, { rejectWithValue }) => {
    try {
      const response = await api.patch(`/notifications/${id}/read`);
      return {
        notification: response.data.data,
        unreadCount: Number(response.data.unreadCount) || 0,
      };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to mark notification as read."
      );
    }
  }
);

export const markAllNotificationsRead = createAsyncThunk(
  "notifications/markAllNotificationsRead",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.patch("/notifications/read-all");
      return {
        modifiedCount: Number(response.data.modifiedCount) || 0,
      };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to mark all as read."
      );
    }
  }
);

export const deleteNotification = createAsyncThunk(
  "notifications/deleteNotification",
  async (id, { rejectWithValue }) => {
    try {
      const response = await api.delete(`/notifications/${id}`);
      return {
        id,
        unreadCount: Number(response.data.unreadCount) || 0,
      };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to delete notification."
      );
    }
  }
);

export const clearReadNotifications = createAsyncThunk(
  "notifications/clearReadNotifications",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.delete("/notifications/clear-read");
      return {
        deletedCount: Number(response.data.deletedCount) || 0,
        unreadCount: Number(response.data.unreadCount) || 0,
      };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to clear read notifications."
      );
    }
  }
);

const notificationSlice = createSlice({
  name: "notifications",
  initialState: {
    list: [],
    unreadCount: 0,
    pagination: { page: 1, limit: 20, total: 0, pages: 1 },
    loading: false,
    error: null,
    successMessage: null,
  },
  reducers: {
    clearNotificationError: (state) => {
      state.error = null;
    },
    clearNotificationSuccess: (state) => {
      state.successMessage = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.loading = false;
        state.list = action.payload.list;
        state.unreadCount = action.payload.unreadCount;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchUnreadCount.fulfilled, (state, action) => {
        state.unreadCount = action.payload;
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const updated = action.payload.notification;
        const idx = state.list.findIndex((n) => n._id === updated._id);
        if (idx !== -1) state.list[idx] = updated;
        state.unreadCount = action.payload.unreadCount;
        state.successMessage = "Notification marked as read";
      })
      .addCase(markNotificationRead.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        const now = new Date().toISOString();
        state.list = state.list.map((n) => ({
          ...n,
          isRead: true,
          readAt: n.readAt || now,
        }));
        state.unreadCount = 0;
        state.successMessage = "All notifications marked as read";
      })
      .addCase(markAllNotificationsRead.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(deleteNotification.fulfilled, (state, action) => {
        state.list = state.list.filter((n) => n._id !== action.payload.id);
        state.unreadCount = action.payload.unreadCount;
        state.pagination.total = Math.max(0, state.pagination.total - 1);
        state.successMessage = "Notification deleted";
      })
      .addCase(deleteNotification.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(clearReadNotifications.fulfilled, (state, action) => {
        state.list = state.list.filter((n) => !n.isRead);
        state.unreadCount = action.payload.unreadCount;
        state.pagination.total = state.list.length;
        state.successMessage =
          action.payload.deletedCount > 0
            ? `Cleared ${action.payload.deletedCount} read notification(s)`
            : "No read notifications to clear";
      })
      .addCase(clearReadNotifications.rejected, (state, action) => {
        state.error = action.payload;
      });
  },
});

export const { clearNotificationError, clearNotificationSuccess } =
  notificationSlice.actions;

export default notificationSlice.reducer;
