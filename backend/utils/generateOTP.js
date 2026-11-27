import crypto from "crypto";

const PLACEHOLDER_HMAC_PATTERNS = [
  "your_separate_strong_random_secret",
  "your_otp_hmac_secret",
  "your_",
  "changeme",
];

/**
 * Retrieve and validate the server-side OTP HMAC secret from environment variables.
 * Never falls back to a hardcoded default secret.
 * @returns {string}
 */
export const getOtpHmacSecret = () => {
  const secret = (process.env.OTP_HMAC_SECRET || "").trim();
  const lower = secret.toLowerCase();

  if (
    !secret ||
    PLACEHOLDER_HMAC_PATTERNS.some((pattern) => lower.includes(pattern))
  ) {
    throw new Error(
      "OTP_HMAC_SECRET is not configured. Set a strong random OTP_HMAC_SECRET in backend/.env."
    );
  }

  if (process.env.NODE_ENV === "production" && secret.length < 32) {
    throw new Error(
      "OTP_HMAC_SECRET must be at least 32 characters in production."
    );
  }

  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (resendKey && secret === resendKey) {
    throw new Error(
      "OTP_HMAC_SECRET must be separate from RESEND_API_KEY."
    );
  }

  return secret;
};

/**
 * Build deterministic user- and purpose-scoped HMAC input payload
 * @param {string} otp
 * @param {string|{email?: string, userId?: string, purpose?: string}} context
 * @returns {string}
 */
const buildOtpHmacPayload = (otp, context = {}) => {
  const ctx =
    typeof context === "string" ? { email: context } : context || {};
  const purpose = String(ctx.purpose || "verify").trim().toLowerCase();
  const email = String(ctx.email || "").trim().toLowerCase();
  const userId = String(ctx.userId || "").trim();
  const cleanOtp = String(otp || "").trim();

  return `${purpose}:${email}:${userId}:${cleanOtp}`;
};

/**
 * Generate a 6-digit cryptographically secure numeric OTP
 * @returns {string} 6-digit OTP string (e.g. "481920")
 */
export const generateOTP = () => {
  const otpNumber = crypto.randomInt(100000, 1000000);
  return otpNumber.toString();
};

/**
 * Compute an HMAC-SHA256 digest for an OTP bound to user-specific context
 * @param {string} otp 6-digit OTP string
 * @param {string|{email?: string, userId?: string, purpose?: string}} [context]
 * @returns {string} 64-character HMAC-SHA256 hex digest
 */
export const hashOTP = (otp, context = {}) => {
  const secret = getOtpHmacSecret();
  const payload = buildOtpHmacPayload(otp, context);
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
};

/**
 * Constant-time verification of a submitted OTP against a stored HMAC-SHA256 hex digest
 * @param {string} otp Submitted 6-digit OTP
 * @param {string} storedHash Stored 64-char hex digest from MongoDB
 * @param {string|{email?: string, userId?: string, purpose?: string}} [context]
 * @returns {boolean}
 */
export const verifyOTPHash = (otp, storedHash, context = {}) => {
  if (!otp || !storedHash || typeof storedHash !== "string") {
    return false;
  }

  const cleanStoredHash = storedHash.trim();
  if (!/^[a-f0-9]{64}$/i.test(cleanStoredHash)) {
    return false;
  }

  const computedHex = hashOTP(otp, context);
  const expectedBuffer = Buffer.from(computedHex, "hex");
  const storedBuffer = Buffer.from(cleanStoredHash, "hex");

  if (expectedBuffer.length !== storedBuffer.length || expectedBuffer.length !== 32) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, storedBuffer);
};
