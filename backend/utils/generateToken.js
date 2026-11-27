import jwt from "jsonwebtoken";

const PLACEHOLDER_JWT_SECRETS = [
  "your_jwt_secret_key_here",
  "your_strong_random_jwt_secret",
  "campusconnect_default_jwt_secret_key_2026",
  "campusconnect_super_secret_jwt_key_2026",
];

/**
 * Validate and return JWT_SECRET from environment variables.
 * Never falls back to a hardcoded default secret.
 * @returns {string}
 */
export const getJwtSecret = () => {
  const secret = (process.env.JWT_SECRET || "").trim();
  const lower = secret.toLowerCase();

  if (
    !secret ||
    lower.includes("your_") ||
    PLACEHOLDER_JWT_SECRETS.includes(lower)
  ) {
    throw new Error(
      "JWT_SECRET is missing or insecure. Set a strong random JWT_SECRET in backend/.env."
    );
  }

  if (process.env.NODE_ENV === "production" && secret.length < 32) {
    throw new Error(
      "JWT_SECRET must be at least 32 characters in production."
    );
  }

  return secret;
};

/**
 * Generate JWT token for authenticated, verified user
 * @param {string} id User MongoDB _id
 * @returns {string} JWT Token
 */
export const generateToken = (id) => {
  const secret = getJwtSecret();
  return jwt.sign({ id }, secret, {
    expiresIn: "30d",
  });
};
