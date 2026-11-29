import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../../services/api";

export const fetchEvents = createAsyncThunk(
  "events/fetchEvents",
  async (params = {}, { rejectWithValue }) => {
    try {
      const response = await api.get("/events", { params });
      return {
        list: Array.isArray(response.data.data) ? response.data.data : [],
        upcomingCount: Number(response.data.upcomingCount) || 0,
      };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch events."
      );
    }
  }
);

export const fetchEventById = createAsyncThunk(
  "events/fetchEventById",
  async (id, { rejectWithValue }) => {
    try {
      const response = await api.get(`/events/${id}`);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch event details."
      );
    }
  }
);

export const createEvent = createAsyncThunk(
  "events/createEvent",
  async (payload, { rejectWithValue }) => {
    try {
      const response = await api.post("/events", payload);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to create event."
      );
    }
  }
);

export const updateEvent = createAsyncThunk(
  "events/updateEvent",
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      const response = await api.put(`/events/${id}`, payload);
      return response.data.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to update event."
      );
    }
  }
);

export const deleteEvent = createAsyncThunk(
  "events/deleteEvent",
  async (id, { rejectWithValue }) => {
    try {
      await api.delete(`/events/${id}`);
      return id;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to delete event."
      );
    }
  }
);

export const registerForEvent = createAsyncThunk(
  "events/registerForEvent",
  async (eventId, { rejectWithValue }) => {
    try {
      const response = await api.post(`/events/${eventId}/register`);
      return { eventId, registration: response.data.data };
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to register for event."
      );
    }
  }
);

export const cancelEventRegistration = createAsyncThunk(
  "events/cancelEventRegistration",
  async (eventId, { rejectWithValue }) => {
    try {
      await api.delete(`/events/${eventId}/register`);
      return eventId;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to cancel registration."
      );
    }
  }
);

export const fetchMyRegistrations = createAsyncThunk(
  "events/fetchMyRegistrations",
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get("/events/my-registrations");
      return Array.isArray(response.data.data) ? response.data.data : [];
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch your registrations."
      );
    }
  }
);

const eventSlice = createSlice({
  name: "events",
  initialState: {
    list: [],
    upcomingCount: 0,
    selectedEvent: null,
    myRegistrations: [],
    loading: false,
    registering: false,
    error: null,
    successMessage: null,
  },
  reducers: {
    clearEventError: (state) => {
      state.error = null;
    },
    clearEventSuccess: (state) => {
      state.successMessage = null;
    },
    clearSelectedEvent: (state) => {
      state.selectedEvent = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // fetchEvents
      .addCase(fetchEvents.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchEvents.fulfilled, (state, action) => {
        state.loading = false;
        state.list = action.payload.list;
        state.upcomingCount = action.payload.upcomingCount;
      })
      .addCase(fetchEvents.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // fetchEventById
      .addCase(fetchEventById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchEventById.fulfilled, (state, action) => {
        state.loading = false;
        state.selectedEvent = action.payload;
      })
      .addCase(fetchEventById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // createEvent
      .addCase(createEvent.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createEvent.fulfilled, (state, action) => {
        state.loading = false;
        state.list.unshift(action.payload);
        state.successMessage = "Event created successfully";
      })
      .addCase(createEvent.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // updateEvent
      .addCase(updateEvent.fulfilled, (state, action) => {
        const index = state.list.findIndex(
          (e) => e._id === action.payload._id
        );
        if (index !== -1) state.list[index] = action.payload;
        state.successMessage = "Event updated successfully";
      })
      .addCase(updateEvent.rejected, (state, action) => {
        state.error = action.payload;
      })
      // deleteEvent
      .addCase(deleteEvent.fulfilled, (state, action) => {
        state.list = state.list.filter((e) => e._id !== action.payload);
        state.successMessage = "Event deleted successfully";
      })
      .addCase(deleteEvent.rejected, (state, action) => {
        state.error = action.payload;
      })
      // registerForEvent
      .addCase(registerForEvent.pending, (state) => {
        state.registering = true;
        state.error = null;
      })
      .addCase(registerForEvent.fulfilled, (state, action) => {
        state.registering = false;
        state.successMessage = "Registered for event successfully";
        // Update the selected event's registration status if viewing it
        if (
          state.selectedEvent &&
          state.selectedEvent._id === action.payload.eventId
        ) {
          state.selectedEvent.isRegistered = true;
          state.selectedEvent.registrationCount =
            (state.selectedEvent.registrationCount || 0) + 1;
        }
      })
      .addCase(registerForEvent.rejected, (state, action) => {
        state.registering = false;
        state.error = action.payload;
      })
      // cancelEventRegistration
      .addCase(cancelEventRegistration.fulfilled, (state, action) => {
        state.successMessage = "Registration cancelled successfully";
        state.myRegistrations = state.myRegistrations.filter(
          (r) => (r.event?._id || r.event) !== action.payload
        );
        if (
          state.selectedEvent &&
          state.selectedEvent._id === action.payload
        ) {
          state.selectedEvent.isRegistered = false;
          state.selectedEvent.registrationCount = Math.max(
            0,
            (state.selectedEvent.registrationCount || 1) - 1
          );
        }
      })
      .addCase(cancelEventRegistration.rejected, (state, action) => {
        state.error = action.payload;
      })
      // fetchMyRegistrations
      .addCase(fetchMyRegistrations.fulfilled, (state, action) => {
        state.myRegistrations = action.payload;
      });
  },
});

export const { clearEventError, clearEventSuccess, clearSelectedEvent } =
  eventSlice.actions;

export default eventSlice.reducer;
