import { configureStore } from "@reduxjs/toolkit";
import authReducer, { logout } from "./slices/authSlice";
import studentReducer from "./slices/studentSlice";
import courseReducer from "./slices/courseSlice";
import placementReducer from "./slices/placementSlice";
import eventReducer from "./slices/eventSlice";
import notificationReducer from "./slices/notificationSlice";
import dashboardReducer from "./slices/dashboardSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    students: studentReducer,
    courses: courseReducer,
    placements: placementReducer,
    events: eventReducer,
    notifications: notificationReducer,
    dashboard: dashboardReducer,
  },
});

// Keep Redux in sync when the Axios interceptor detects an expired/invalid session.
// api.js emits this event instead of importing the slice (avoids a circular import).
if (typeof window !== "undefined") {
  window.addEventListener("campusconnect:auth-expired", () => {
    store.dispatch(logout());
  });
}

export default store;
