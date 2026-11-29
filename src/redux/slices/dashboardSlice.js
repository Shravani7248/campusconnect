import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

export const fetchDashboardStats = createAsyncThunk(
  "dashboard/fetchStats",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get("/dashboard/stats");
      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch dashboard stats."
      );
    }
  }
);

export const fetchDashboardAnalytics = createAsyncThunk(
  "dashboard/fetchAnalytics",
  async (params = {}, { rejectWithValue }) => {
    try {
      const response = await api.get("/dashboard/analytics", { params });
      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch dashboard analytics."
      );
    }
  }
);

const dashboardSlice = createSlice({
  name: "dashboard",
  initialState: {
    statsRole: null,
    stats: null,
    recentActivities: [],
    analyticsRole: null,
    analytics: null,
    loadingStats: false,
    loadingAnalytics: false,
    errorStats: null,
    errorAnalytics: null,
  },
  reducers: {
    clearDashboardErrors: (state) => {
      state.errorStats = null;
      state.errorAnalytics = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDashboardStats.pending, (state) => {
        state.loadingStats = true;
        state.errorStats = null;
      })
      .addCase(fetchDashboardStats.fulfilled, (state, action) => {
        state.loadingStats = false;
        state.statsRole = action.payload.role;
        state.stats = action.payload.data?.stats || {};
        state.recentActivities = action.payload.data?.recentActivities || [];
      })
      .addCase(fetchDashboardStats.rejected, (state, action) => {
        state.loadingStats = false;
        state.errorStats = action.payload;
      })
      .addCase(fetchDashboardAnalytics.pending, (state) => {
        state.loadingAnalytics = true;
        state.errorAnalytics = null;
      })
      .addCase(fetchDashboardAnalytics.fulfilled, (state, action) => {
        state.loadingAnalytics = false;
        state.analyticsRole = action.payload.role;
        state.analytics = action.payload.data || {};
      })
      .addCase(fetchDashboardAnalytics.rejected, (state, action) => {
        state.loadingAnalytics = false;
        state.errorAnalytics = action.payload;
      });
  },
});

export const { clearDashboardErrors } = dashboardSlice.actions;

export default dashboardSlice.reducer;
