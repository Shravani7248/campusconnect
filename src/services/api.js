import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request Interceptor: Attach JWT Bearer Token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("campusconnect_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Public auth endpoints where a 401 means "bad credentials", not "expired session".
// Those must NOT clear an existing signed-in session.
const PUBLIC_AUTH_ENDPOINTS =
  /\/auth\/(login|register|verify-email|resend-otp|forgot-password|verify-reset-otp|reset-password|google)/;

const AUTH_STORAGE_KEYS = [
  "campusconnect_token",
  "campusconnect_user",
  "campusconnect_pending_email",
  "campusconnect_otp_cooldown_until",
  "token",
  "user",
  "authToken",
];

const clearAuthStorage = () => {
  try {
    AUTH_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem("campusconnect_token");
    sessionStorage.removeItem("campusconnect_user");
  } catch {
    // Storage can be unavailable (private mode); Redux state is still cleared below.
  }
};

// Notify the Redux store so ProtectedRoute re-renders and redirects to /login.
// Using an event avoids a circular import between api.js and authSlice.js.
const notifyAuthExpired = () => {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent("campusconnect:auth-expired"));
  }
};

// Response Interceptor: Handle Unauthorized / Expired Token
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || "";
    const isPublicAuthCall = PUBLIC_AUTH_ENDPOINTS.test(requestUrl);

    if (error.response?.status === 401 && !isPublicAuthCall) {
      // Session is invalid/expired: clear storage AND Redux, then let
      // ProtectedRoute perform the redirect (no hard reload, no redirect loop).
      clearAuthStorage();
      notifyAuthExpired();
    }
    return Promise.reject(error);
  }
);

export default api;
