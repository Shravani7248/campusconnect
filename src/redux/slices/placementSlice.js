import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

export const fetchPlacements = createAsyncThunk(
  "placements/fetchPlacements",
  async (params = {}, { rejectWithValue }) => {
    try {
      const response = await api.get("/placements", { params });
      return {
        list: Array.isArray(response.data.data) ? response.data.data : [],
        openCount: Number(response.data.openCount) || 0,
      };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch placement drives."
      );
    }
  }
);

export const createPlacement = createAsyncThunk(
  "placements/createPlacement",
  async (payload, { rejectWithValue }) => {
    try {
      const response = await api.post("/placements", payload);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to create placement drive."
      );
    }
  }
);

export const updatePlacement = createAsyncThunk(
  "placements/updatePlacement",
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/placements/${id}`, payload);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to update placement drive."
      );
    }
  }
);

export const deletePlacement = createAsyncThunk(
  "placements/deletePlacement",
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/placements/${id}`);
      return id;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to delete placement drive."
      );
    }
  }
);

export const applyToPlacement = createAsyncThunk(
  "placements/applyToPlacement",
  async ({ id, resumeUrl }, { rejectWithValue }) => {
    try {
      const response = await api.post(`/placements/${id}/apply`, { resumeUrl });
      return { placementId: id, application: response.data.data };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to submit application."
      );
    }
  }
);

export const fetchMyApplications = createAsyncThunk(
  "placements/fetchMyApplications",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get("/placements/my-applications");
      return Array.isArray(response.data.data) ? response.data.data : [];
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch your applications."
      );
    }
  }
);

const placementSlice = createSlice({
  name: "placements",
  initialState: {
    list: [],
    openCount: 0,
    myApplications: [],
    loading: false,
    applying: false,
    error: null,
    successMessage: null,
  },
  reducers: {
    clearPlacementError: (state) => {
      state.error = null;
    },
    clearPlacementSuccess: (state) => {
      state.successMessage = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPlacements.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPlacements.fulfilled, (state, action) => {
        state.loading = false;
        state.list = action.payload.list;
        state.openCount = action.payload.openCount;
      })
      .addCase(fetchPlacements.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(createPlacement.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createPlacement.fulfilled, (state, action) => {
        state.loading = false;
        state.list.unshift(action.payload);
        state.successMessage = "Placement drive created successfully";
      })
      .addCase(createPlacement.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(updatePlacement.fulfilled, (state, action) => {
        const index = state.list.findIndex((p) => p._id === action.payload._id);
        if (index !== -1) state.list[index] = action.payload;
        state.successMessage = "Placement drive updated successfully";
      })
      .addCase(updatePlacement.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(deletePlacement.fulfilled, (state, action) => {
        state.list = state.list.filter((p) => p._id !== action.payload);
        state.successMessage = "Placement drive deleted successfully";
      })
      .addCase(deletePlacement.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(applyToPlacement.pending, (state) => {
        state.applying = true;
        state.error = null;
      })
      .addCase(applyToPlacement.fulfilled, (state, action) => {
        state.applying = false;
        state.myApplications.unshift({
          _id: action.payload.application._id,
          placement: state.list.find((p) => p._id === action.payload.placementId) || {
            _id: action.payload.placementId,
          },
          status: action.payload.application.status,
          appliedAt: action.payload.application.appliedAt,
        });
        state.successMessage = "Application submitted successfully";
      })
      .addCase(applyToPlacement.rejected, (state, action) => {
        state.applying = false;
        state.error = action.payload;
      })
      .addCase(fetchMyApplications.fulfilled, (state, action) => {
        state.myApplications = action.payload;
      });
  },
});

export const { clearPlacementError, clearPlacementSuccess } = placementSlice.actions;

export default placementSlice.reducer;