import express from "express";
import {
  registerUser,
  verifyEmail,
  resendVerificationOTP,
  loginUser,
  getMe,
  updateMe,
  changePassword,
  forgotPassword,
  verifyResetOTP,
  resetPassword,
  googleAuth,
  googleAuthCallback,
  googleTokenAuth,
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import {
  authLimiter,
  registerLimiter,
  otpLimiter,
  verifyOtpLimiter,
  loginLimiter,
} from "../middleware/rateLimitMiddleware.js";

const router = express.Router();

// Apply general rate limiting to all auth endpoints
router.use(authLimiter);

// Public Email/Password & OTP Endpoints
router.post("/register", registerLimiter, registerUser);
router.post("/verify-email", verifyOtpLimiter, verifyEmail);
router.post("/resend-otp", otpLimiter, resendVerificationOTP);
router.post("/login", loginLimiter, loginUser);
router.post("/forgot-password", otpLimiter, forgotPassword);
router.post("/verify-reset-otp", verifyOtpLimiter, verifyResetOTP);
router.post("/reset-password", verifyOtpLimiter, resetPassword);

// Google OAuth 2.0 Endpoints
router.get("/google", googleAuth);
router.get("/google/callback", googleAuthCallback);
router.post("/google/credential", googleTokenAuth);

// Protected Auth Endpoints
router.get("/me", protect, getMe);
router.put("/me", protect, updateMe);
router.post("/change-password", protect, changePassword);

export default router;
