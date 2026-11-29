import crypto from "crypto";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { generateOTP, hashOTP, verifyOTPHash } from "../utils/generateOTP.js";
import { generateToken, getJwtSecret } from "../utils/generateToken.js";
import { sendVerificationOTP, sendPasswordResetOTP } from "../services/emailService.js";

/**
 * Helper to get clean Client URL for OAuth redirects
 */
const getClientUrl = () => {
  return (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
};

// OAuth state is an HMAC-signed, short-lived token so it can be verified
// statelessly (no session store / no extra dependency).
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

const signOAuthState = () => {
  const payload = Buffer.from(
    JSON.stringify({ ts: Date.now(), nonce: crypto.randomBytes(16).toString("hex") })
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", getJwtSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
};

const verifyOAuthState = (state) => {
  if (!state || typeof state !== "string") return false;

  const parts = state.split(".");
  if (parts.length !== 2) return false;

  const [payload, signature] = parts;
  if (!payload || !signature) return false;

  const expected = crypto
    .createHmac("sha256", getJwtSecret())
    .update(payload)
    .digest("base64url");

  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return false;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return (
      typeof data?.ts === "number" &&
      Number.isFinite(data.ts) &&
      Math.abs(Date.now() - data.ts) <= OAUTH_STATE_TTL_MS
    );
  } catch {
    return false;
  }
};

// Standard resend cooldown in seconds (matches UI timer)
const OTP_COOLDOWN_SECONDS = 45;
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emptyOtpState = () => ({
  otpHash: null,
  expiresAt: null,
  attempts: 0,
});

/**
 * Shared OTP verification helper enforcing expiry, max 5 attempts,
 * immediate invalidation on the 5th failed attempt, and constant-time HMAC check.
 */
const evaluateOtpAttempt = ({ otpRecord, submittedOtp, email, purpose, label = "verification code" }) => {
  const { otpHash, expiresAt, attempts = 0 } = otpRecord || {};

  if (!otpHash || !expiresAt) {
    return {
      ok: false,
      status: 400,
      clear: false,
      message: `No active ${label} found. Please request a new code.`,
    };
  }

  if (new Date() > new Date(expiresAt)) {
    return {
      ok: false,
      status: 400,
      clear: true,
      message: `${label.charAt(0).toUpperCase() + label.slice(1)} has expired. Please request a new code.`,
    };
  }

  if (attempts >= MAX_OTP_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      clear: true,
      message: `Maximum attempts exceeded (${MAX_OTP_ATTEMPTS}). For your security, this code has been invalidated. Please request a new code.`,
    };
  }

  const isMatch = verifyOTPHash(submittedOtp, otpHash, { email, purpose });
  if (!isMatch) {
    const newAttempts = attempts + 1;
    if (newAttempts >= MAX_OTP_ATTEMPTS) {
      return {
        ok: false,
        status: 429,
        clear: true,
        message: `Invalid ${label}. Maximum attempts (${MAX_OTP_ATTEMPTS}) exceeded; this code has been invalidated. Please request a new code.`,
      };
    }

    const remainingAttempts = MAX_OTP_ATTEMPTS - newAttempts;
    return {
      ok: false,
      status: 400,
      clear: false,
      nextAttempts: newAttempts,
      message: `Invalid ${label}. ${remainingAttempts} attempt(s) remaining.`,
    };
  }

  return { ok: true };
};

/**
 * @desc    Register a new user and send email verification OTP via Resend
 * @route   POST /api/auth/register
 * @access  Public
 */
export const registerUser = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Full name, email address, and password are required.",
      });
    }

    const trimmedName = String(name).trim();
    const cleanEmail = String(email).toLowerCase().trim();

    if (!trimmedName) {
      return res.status(400).json({
        success: false,
        message: "Full name is required.",
      });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    // Role safety: Public signups default to student, allow faculty if chosen, forbid admin self-elevation
    let safeRole = "student";
    if (role === "faculty") {
      safeRole = "faculty";
    }

    const existingUser = await User.findOne({ email: cleanEmail });

    if (existingUser) {
      if (existingUser.isVerified) {
        return res.status(400).json({
          success: false,
          message: "An account with this email address already exists. Please log in.",
        });
      }

      // Check 45-second resend cooldown for unverified accounts
      if (existingUser.lastOtpSentAt) {
        const elapsedSeconds = (Date.now() - new Date(existingUser.lastOtpSentAt).getTime()) / 1000;
        if (elapsedSeconds < OTP_COOLDOWN_SECONDS) {
          const remaining = Math.ceil(OTP_COOLDOWN_SECONDS - elapsedSeconds);
          return res.status(429).json({
            success: false,
            message: `A verification code was recently sent. Please wait ${remaining} seconds before requesting a new one.`,
            data: { email: cleanEmail, retryAfterSeconds: remaining },
          });
        }
      }

      // Generate secure 6-digit OTP and HMAC digest
      const rawOTP = generateOTP();
      const otpHash = hashOTP(rawOTP, { email: cleanEmail, purpose: "verify" });
      const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

      // Dispatch email via Resend BEFORE mutating existing unverified user record
      const emailResult = await sendVerificationOTP(cleanEmail, rawOTP, trimmedName);

      if (!emailResult.success) {
        return res.status(502).json({
          success: false,
          message: emailResult.error || "Unable to send verification email. Please try again later.",
        });
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      existingUser.name = trimmedName;
      existingUser.password = hashedPassword;
      existingUser.role = safeRole;
      existingUser.verificationOTP = {
        otpHash,
        expiresAt,
        attempts: 0,
      };
      existingUser.lastOtpSentAt = new Date();
      await existingUser.save();

      return res.status(200).json({
        success: true,
        message: "Verification email dispatched! Please check your inbox for the 6-digit code.",
        data: {
          email: cleanEmail,
          name: existingUser.name,
        },
      });
    }

    // Generate secure 6-digit OTP and HMAC digest
    const rawOTP = generateOTP();
    const otpHash = hashOTP(rawOTP, { email: cleanEmail, purpose: "verify" });
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create unverified user record first so DB constraints are enforced before email dispatch
    const user = await User.create({
      name: trimmedName,
      email: cleanEmail,
      password: hashedPassword,
      role: safeRole,
      isVerified: false,
      verificationOTP: {
        otpHash,
        expiresAt,
        attempts: 0,
      },
      lastOtpSentAt: new Date(),
    });

    // Send verification email via Resend; roll back newly created record if provider rejects
    const emailResult = await sendVerificationOTP(cleanEmail, rawOTP, user.name);

    if (!emailResult.success) {
      await User.deleteOne({ _id: user._id, isVerified: false });
      return res.status(502).json({
        success: false,
        message: emailResult.error || "Unable to send verification email. Please verify your email configuration.",
      });
    }

    res.status(201).json({
      success: true,
      message: "Registration successful! A 6-digit verification email has been dispatched to your email address.",
      data: {
        email: user.email,
        name: user.name,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Verify email address using 6-digit numeric OTP
 * @route   POST /api/auth/verify-email
 * @access  Public
 */
export const verifyEmail = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email address and 6-digit verification code are required.",
      });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const cleanOtp = String(otp).trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        success: false,
        message: "Verification code must be exactly 6 numeric digits.",
      });
    }

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No user account found with this email address.",
      });
    }

    // Security fix: Never issue a JWT for an already-verified account via verifyEmail
    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "Email is already verified. Please log in.",
      });
    }

    const evaluation = evaluateOtpAttempt({
      otpRecord: user.verificationOTP,
      submittedOtp: cleanOtp,
      email: cleanEmail,
      purpose: "verify",
      label: "verification code",
    });

    if (!evaluation.ok) {
      if (evaluation.clear) {
        user.verificationOTP = emptyOtpState();
        await user.save();
      } else if (typeof evaluation.nextAttempts === "number") {
        user.verificationOTP.attempts = evaluation.nextAttempts;
        await user.save();
      }
      return res.status(evaluation.status).json({
        success: false,
        message: evaluation.message,
      });
    }

    // OTP Verified successfully - Mark verified and invalidate OTP
    user.isVerified = true;
    user.verificationOTP = emptyOtpState();
    await user.save();

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      message: "Email verified successfully! Welcome to EduFlow.",
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar,
          isVerified: user.isVerified,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Resend Verification OTP with 45-second cooldown
 * @route   POST /api/auth/resend-otp
 * @access  Public
 */
export const resendVerificationOTP = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email address is required.",
      });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email address.",
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "Your email address is already verified. You can log in directly.",
      });
    }

    // 45-second cooldown verification
    if (user.lastOtpSentAt) {
      const elapsedSeconds = (Date.now() - new Date(user.lastOtpSentAt).getTime()) / 1000;
      if (elapsedSeconds < OTP_COOLDOWN_SECONDS) {
        const remaining = Math.ceil(OTP_COOLDOWN_SECONDS - elapsedSeconds);
        return res.status(429).json({
          success: false,
          message: `Please wait ${remaining} seconds before requesting a new code.`,
          data: { retryAfterSeconds: remaining },
        });
      }
    }

    // Generate fresh 6-digit OTP & HMAC digest
    const rawOTP = generateOTP();
    const otpHash = hashOTP(rawOTP, { email: cleanEmail, purpose: "verify" });
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    // Dispatch email via Resend
    const emailResult = await sendVerificationOTP(user.email, rawOTP, user.name);

    if (!emailResult.success) {
      return res.status(502).json({
        success: false,
        message: emailResult.error || "Failed to send verification email via Resend. Please try again later.",
      });
    }

    // Update user record: invalidate previous OTP, store new digest, reset attempts
    user.verificationOTP = {
      otpHash,
      expiresAt,
      attempts: 0,
    };
    user.lastOtpSentAt = new Date();
    await user.save();

    res.status(200).json({
      success: true,
      message: "A new 6-digit verification email has been dispatched to your email address.",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Authenticate User via Email & Password
 * @route   POST /api/auth/login
 * @access  Public
 */
export const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email address and password are required.",
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email address. Please register first.",
      });
    }

    // Check if account was created with Google OAuth and has no password set
    if (!user.password && user.googleId) {
      return res.status(400).json({
        success: false,
        message: "This account was created using Google Sign-In. Please click 'Continue with Google' to log in.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Incorrect password. Please verify and try again, or use Forgot Password.",
      });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        message: "Your email address is not verified yet. Please enter the verification code sent to your email.",
        data: {
          email: user.email,
          isVerified: false,
        },
      });
    }

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      message: "Login successful! Welcome back.",
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar,
          isVerified: user.isVerified,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Initiate Google OAuth 2.0 Flow
 * @route   GET /api/auth/google
 * @access  Public
 */
export const googleAuth = async (req, res) => {
  const clientUrl = getClientUrl();
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL?.trim() || `${req.protocol}://${req.get("host")}/api/auth/google/callback`;

  if (!clientId || clientId === "your_google_client_id_here") {
    console.error("[Google OAuth Error] Missing GOOGLE_CLIENT_ID in backend/.env");
    return res.redirect(
      `${clientUrl}/login?error=${encodeURIComponent(
        "Google Sign-In is not configured on the server. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env."
      )}`
    );
  }

  // Sign state with the server secret so callback requests are tamper-resistant
  // and expire after the OAuth flow timeout.
  const state = signOAuthState();

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    response_type: "code",
    scope: "openid email profile",
    access_type: "offline",
    prompt: "select_account",
    state,
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  res.redirect(authUrl);
};

/**
 * @desc    Handle Google OAuth 2.0 Callback
 * @route   GET /api/auth/google/callback
 * @access  Public
 */
export const googleAuthCallback = async (req, res) => {
  const clientUrl = getClientUrl();
  const { code, error, state } = req.query;

  // Reject missing/expired/forged state before touching the code exchange.
  if (!verifyOAuthState(state)) {
    return res.redirect(
      `${clientUrl}/login?error=${encodeURIComponent(
        "Invalid or expired Google sign-in attempt. Please try again."
      )}`
    );
  }

  // Handle user cancellation or access denial
  if (error) {
    const errorMsg = error === "access_denied"
      ? "Google Sign-In was cancelled."
      : `Google authentication failed: ${error}`;
    return res.redirect(`${clientUrl}/login?error=${encodeURIComponent(errorMsg)}`);
  }

  if (!code) {
    return res.redirect(`${clientUrl}/login?error=${encodeURIComponent("Authorization code not received from Google.")}`);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL?.trim() || `${req.protocol}://${req.get("host")}/api/auth/google/callback`;

  if (!clientId || !clientSecret) {
    return res.redirect(
      `${clientUrl}/login?error=${encodeURIComponent("Server Google OAuth credentials are not properly configured.")}`
    );
  }

  try {
    // 1. Exchange authorization code for tokens
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error("[Google OAuth Token Exchange Failed]:", tokenData);
      return res.redirect(
        `${clientUrl}/login?error=${encodeURIComponent(
          tokenData.error_description || "Failed to exchange code with Google."
        )}`
      );
    }

    // 2. Fetch Google user profile
    const userInfoResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const profile = await userInfoResponse.json();

    if (!userInfoResponse.ok || !profile.email) {
      console.error("[Google Profile Fetch Failed]:", profile);
      return res.redirect(`${clientUrl}/login?error=${encodeURIComponent("Could not retrieve email from Google profile.")}`);
    }

    const { sub: googleId, email, name, picture, email_verified } = profile;
    if (!googleId || !email || email_verified !== true) {
      return res.redirect(
        `${clientUrl}/login?error=${encodeURIComponent(
          "Google did not provide a verified email account."
        )}`
      );
    }
    const cleanEmail = email.toLowerCase().trim();

    // 3. Find or link or create user
    let user = await User.findOne({ googleId });

    if (!user) {
      // Check if user exists by email address (link safely)
      user = await User.findOne({ email: cleanEmail });

      if (user) {
        // Link Google ID to existing account and verify email
        user.googleId = googleId;
        user.isVerified = true;
        if (!user.avatar && picture) user.avatar = picture;
        // CRITICAL: Preserve existing roles (faculty/admin remain faculty/admin)
        await user.save();
      } else {
        // New Google registration: Assign student role as requested
        user = await User.create({
          name: name || cleanEmail.split("@")[0],
          email: cleanEmail,
          googleId,
          avatar: picture || null,
          role: "student", // new public registrations assigned student role
          isVerified: true, // Google verifies email
          authProvider: "google",
        });
      }
    } else {
      // Existing Google user: update avatar if changed
      if (picture && user.avatar !== picture) {
        user.avatar = picture;
        await user.save();
      }
    }

    // 4. Generate CampusConnect JWT token
    const token = generateToken(user._id);

    // 5. Redirect to frontend auth callback handler
    const safeUserData = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
    };

    const redirectUrl = `${clientUrl}/auth/callback?token=${encodeURIComponent(token)}&user=${encodeURIComponent(
      JSON.stringify(safeUserData)
    )}`;

    res.redirect(redirectUrl);
  } catch (error) {
    console.error("[Google OAuth Callback Exception]:", error);
    res.redirect(
      `${clientUrl}/login?error=${encodeURIComponent(
        error.message || "An unexpected error occurred during Google Sign-In."
      )}`
    );
  }
};

/**
 * @desc    Verify Google ID Token from client-side Google Identity Services
 * @route   POST /api/auth/google/credential
 * @access  Public
 */
export const googleTokenAuth = async (req, res, next) => {
  try {
    const { credential } = req.body;

    if (!credential) {
      return res.status(400).json({
        success: false,
        message: "Google ID token credential is required.",
      });
    }

    // Verify token with Google tokeninfo endpoint
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    const payload = await response.json();

    if (!response.ok || payload.error) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired Google credential.",
      });
    }

    const { sub: googleId, email, name, picture, email_verified } = payload;
    if (!googleId || !email || (email_verified !== true && email_verified !== "true")) {
      return res.status(401).json({
        success: false,
        message: "Google did not provide a verified email account.",
      });
    }
    const cleanEmail = email.toLowerCase().trim();

    // Reject tokens minted for a different Google application (audience check).
    const expectedClientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
    if (!expectedClientId || expectedClientId === "your_google_client_id_here") {
      return res.status(500).json({
        success: false,
        message: "Google Sign-In is not configured on the server.",
      });
    }
    if (payload.aud !== expectedClientId) {
      return res.status(401).json({
        success: false,
        message: "Google credential was not issued for this application.",
      });
    }

    let user = await User.findOne({ googleId });

    if (!user) {
      user = await User.findOne({ email: cleanEmail });

      if (user) {
        user.googleId = googleId;
        user.isVerified = true;
        if (!user.avatar && picture) user.avatar = picture;
        await user.save();
      } else {
        user = await User.create({
          name: name || cleanEmail.split("@")[0],
          email: cleanEmail,
          googleId,
          avatar: picture || null,
          role: "student",
          isVerified: true,
          authProvider: "google",
        });
      }
    } else {
      if (picture && user.avatar !== picture) {
        user.avatar = picture;
        await user.save();
      }
    }

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      message: "Google authentication successful.",
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar,
          isVerified: user.isVerified,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

const DEFAULT_NOTIFICATION_PREFERENCES = {
  emailNotifications: true,
  courseNotifications: true,
  placementNotifications: true,
  eventNotifications: true,
  systemNotifications: true,
};

const formatUserProfile = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  isVerified: user.isVerified,
  avatar: user.avatar || null,
  authProvider: user.authProvider || "local",
  notificationPreferences: {
    emailNotifications:
      user.notificationPreferences?.emailNotifications ??
      DEFAULT_NOTIFICATION_PREFERENCES.emailNotifications,
    courseNotifications:
      user.notificationPreferences?.courseNotifications ??
      DEFAULT_NOTIFICATION_PREFERENCES.courseNotifications,
    placementNotifications:
      user.notificationPreferences?.placementNotifications ??
      DEFAULT_NOTIFICATION_PREFERENCES.placementNotifications,
    eventNotifications:
      user.notificationPreferences?.eventNotifications ??
      DEFAULT_NOTIFICATION_PREFERENCES.eventNotifications,
    systemNotifications:
      user.notificationPreferences?.systemNotifications ??
      DEFAULT_NOTIFICATION_PREFERENCES.systemNotifications,
  },
});

/**
 * @desc    Get Current User Profile
 * @route   GET /api/auth/me
 * @access  Private
 */
export const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: formatUserProfile(req.user),
    },
  });
};

/**
 * @desc    Update Current User Profile & Notification Preferences
 * @route   PUT /api/auth/me
 * @access  Private
 */
export const updateMe = async (req, res, next) => {
  try {
    const { name, email, notificationPreferences } = req.body || {};

    const user = await User.findById(req.user._id).select("-password -verificationOTP -resetOTP");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Preserve email verification security: reject direct email changes
    if (email !== undefined) {
      const cleanEmail = String(email).toLowerCase().trim();
      if (cleanEmail && cleanEmail !== user.email) {
        return res.status(400).json({
          success: false,
          message: "Email address cannot be changed directly because it is tied to your verified account identity.",
        });
      }
    }

    // Update name if provided
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (cleanName.length < 2 || cleanName.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Name must be between 2 and 100 characters.",
        });
      }
      user.name = cleanName;
    }

    // Update notification preferences if provided
    if (notificationPreferences !== undefined) {
      if (
        typeof notificationPreferences !== "object" ||
        notificationPreferences === null ||
        Array.isArray(notificationPreferences)
      ) {
        return res.status(400).json({
          success: false,
          message: "notificationPreferences must be an object.",
        });
      }

      const allowedPrefKeys = [
        "emailNotifications",
        "courseNotifications",
        "placementNotifications",
        "eventNotifications",
        "systemNotifications",
      ];

      const currentPrefs = formatUserProfile(user).notificationPreferences;
      for (const key of allowedPrefKeys) {
        if (notificationPreferences[key] !== undefined) {
          if (typeof notificationPreferences[key] !== "boolean") {
            return res.status(400).json({
              success: false,
              message: `${key} must be a boolean value.`,
            });
          }
          currentPrefs[key] = notificationPreferences[key];
        }
      }

      user.notificationPreferences = currentPrefs;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: "Profile and preferences updated successfully.",
      data: {
        user: formatUserProfile(user),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Change Current User Password
 * @route   POST /api/auth/change-password
 * @access  Private
 */
export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required.",
      });
    }

    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters long.",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from your current password.",
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (!user.password) {
      return res.status(400).json({
        success: false,
        message: "Password change is not available for Google OAuth accounts without a local password.",
      });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password changed successfully.",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Request Password Reset OTP with 45s cooldown
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
export const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email address is required.",
      });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      // Ambiguous response to prevent email enumeration
      return res.status(200).json({
        success: true,
        message: "If an account exists with this email address, a password reset code has been sent.",
      });
    }

    // 45-second cooldown check (decoupled from verification OTP cooldown)
    if (user.lastResetOtpSentAt) {
      const elapsedSeconds = (Date.now() - new Date(user.lastResetOtpSentAt).getTime()) / 1000;
      if (elapsedSeconds < OTP_COOLDOWN_SECONDS) {
        const remaining = Math.ceil(OTP_COOLDOWN_SECONDS - elapsedSeconds);
        return res.status(429).json({
          success: false,
          message: `Please wait ${remaining} seconds before requesting a new password reset code.`,
          data: { retryAfterSeconds: remaining },
        });
      }
    }

    const rawOTP = generateOTP();
    const otpHash = hashOTP(rawOTP, { email: cleanEmail, purpose: "reset" });
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    const emailResult = await sendPasswordResetOTP(user.email, rawOTP, user.name);

    if (!emailResult.success) {
      return res.status(502).json({
        success: false,
        message: emailResult.error || "Failed to send password reset email via Resend. Please try again later.",
      });
    }

    user.resetOTP = {
      otpHash,
      expiresAt,
      attempts: 0,
    };
    user.lastResetOtpSentAt = new Date();
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password reset code sent! Please check your email inbox.",
      data: {
        email: user.email,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Verify Reset Password OTP
 * @route   POST /api/auth/verify-reset-otp
 * @access  Public
 */
export const verifyResetOTP = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email address and 6-digit reset code are required.",
      });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const cleanOtp = String(otp).trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        success: false,
        message: "Reset code must be exactly 6 numeric digits.",
      });
    }

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset code.",
      });
    }

    const evaluation = evaluateOtpAttempt({
      otpRecord: user.resetOTP,
      submittedOtp: cleanOtp,
      email: cleanEmail,
      purpose: "reset",
      label: "password reset code",
    });

    if (!evaluation.ok) {
      if (evaluation.clear) {
        user.resetOTP = emptyOtpState();
        await user.save();
      } else if (typeof evaluation.nextAttempts === "number") {
        user.resetOTP.attempts = evaluation.nextAttempts;
        await user.save();
      }
      return res.status(evaluation.status).json({
        success: false,
        message: evaluation.message,
      });
    }

    res.status(200).json({
      success: true,
      message: "Reset code verified. You may now enter your new password.",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Set new password after OTP verification
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
export const resetPassword = async (req, res, next) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Email address, verification code, and new password are required.",
      });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const cleanOtp = String(otp).trim();

    if (!/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        success: false,
        message: "Reset code must be exactly 6 numeric digits.",
      });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters.",
      });
    }

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset session.",
      });
    }

    const evaluation = evaluateOtpAttempt({
      otpRecord: user.resetOTP,
      submittedOtp: cleanOtp,
      email: cleanEmail,
      purpose: "reset",
      label: "password reset code",
    });

    if (!evaluation.ok) {
      if (evaluation.clear) {
        user.resetOTP = emptyOtpState();
        await user.save();
      } else if (typeof evaluation.nextAttempts === "number") {
        user.resetOTP.attempts = evaluation.nextAttempts;
        await user.save();
      }
      return res.status(evaluation.status).json({
        success: false,
        message: evaluation.message,
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    user.resetOTP = emptyOtpState();
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password reset successfully! You can now log in with your new password.",
    });
  } catch (error) {
    next(error);
  }
};