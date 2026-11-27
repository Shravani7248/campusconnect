import { Resend } from "resend";
import dotenv from "dotenv";

dotenv.config();

const PLACEHOLDER_API_KEYS = [
  "re_xxxxxxxxx",
  "re_your_actual_api_key",
  "your_resend_api_key",
];

const PLACEHOLDER_FROM_PATTERNS = [
  "your-verified-domain.com",
  "your_verified_sender@example.com",
  "noreply@your-verified-domain.com",
];

let cachedClient = null;
let cachedKeySignature = null;

/**
 * Check if a string looks like an unreplaced placeholder value
 * @param {string} value
 * @param {string[]} patterns
 * @returns {boolean}
 */
const isPlaceholder = (value, patterns = []) => {
  const lower = (value || "").trim().toLowerCase();
  if (!lower) return true;
  if (lower.includes("your_") || lower.includes("xxxxx")) return true;
  return patterns.some((pattern) => lower.includes(pattern));
};

/**
 * Validate Resend environment variables without exposing secret values
 * @returns {{ apiKeyConfigured: boolean, fromEmail: string, isConfigured: boolean, errors: string[] }}
 */
export const getResendConfig = () => {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || "").trim();
  const errors = [];

  if (!apiKey || isPlaceholder(apiKey, PLACEHOLDER_API_KEYS)) {
    errors.push("RESEND_API_KEY is missing or still set to a placeholder value.");
  } else if (!apiKey.startsWith("re_")) {
    errors.push("RESEND_API_KEY format appears invalid (expected 're_' prefix).");
  }

  if (
    !fromEmail ||
    !fromEmail.includes("@") ||
    isPlaceholder(fromEmail, PLACEHOLDER_FROM_PATTERNS)
  ) {
    errors.push("RESEND_FROM_EMAIL is missing, invalid, or still set to a placeholder value.");
  }

  return {
    apiKeyConfigured: Boolean(
      apiKey && !isPlaceholder(apiKey, PLACEHOLDER_API_KEYS) && apiKey.startsWith("re_")
    ),
    fromEmail,
    isConfigured: errors.length === 0,
    errors,
  };
};

/**
 * Validate Resend configuration and return a structured result
 * @returns {{ valid: boolean, errors: string[], fromEmail: string }}
 */
export const validateResendConfig = () => {
  const config = getResendConfig();
  return {
    valid: config.isConfigured,
    errors: config.errors,
    fromEmail: config.fromEmail,
  };
};

/**
 * Retrieve or initialize the official Resend SDK client
 * @returns {Resend}
 */
export const getResendClient = () => {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const config = getResendConfig();

  if (!config.isConfigured) {
    throw new Error(config.errors.join(" "));
  }

  if (!cachedClient || cachedKeySignature !== apiKey) {
    cachedClient = new Resend(apiKey);
    cachedKeySignature = apiKey;
  }

  return cachedClient;
};

/**
 * Reset cached Resend client instance (useful in tests or env reloads)
 */
export const resetResendClient = () => {
  cachedClient = null;
  cachedKeySignature = null;
};
