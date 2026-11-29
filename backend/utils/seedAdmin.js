import bcrypt from "bcryptjs";
import User from "../models/User.js";

const isPlaceholderPassword = (password) => {
  const lower = (password || "").toLowerCase();
  return (
    !lower ||
    lower.includes("your_") ||
    lower.includes("changeme") ||
    lower === "adminpassword123!"
  );
};

/**
 * Seed the initial Administrator account.
 *
 * Create-only: an existing administrator is NEVER modified. This prevents the
 * historical bug where the admin password was reset on every server start.
 *
 * Production requires an explicit, strong ADMIN_PASSWORD (>= 12 chars).
 * Development may fall back to a local-only default for convenience.
 */
export const seedAdminUser = async () => {
  try {
    const isProduction = process.env.NODE_ENV === "production";
    const adminEmail = (process.env.ADMIN_EMAIL || "admin@campusconnect.edu").toLowerCase().trim();
    const adminName = process.env.ADMIN_NAME || "System Administrator";
    const configuredPassword = (process.env.ADMIN_PASSWORD || "").trim();

    if (isProduction) {
      if (configuredPassword.length < 12 || isPlaceholderPassword(configuredPassword)) {
        console.warn(
          "[ADMIN SEED SKIPPED] ADMIN_PASSWORD is missing or too weak. Set a strong ADMIN_PASSWORD (>= 12 chars) in backend/.env to seed the initial administrator."
        );
        return;
      }
    }

    const existingAdmin = await User.findOne({ email: adminEmail });

    if (existingAdmin) {
      // Create-only: never overwrite an existing account's password or role.
      return;
    }

    const passwordToUse = isProduction
      ? configuredPassword
      : configuredPassword || "AdminPassword123!";

    if (isPlaceholderPassword(passwordToUse) && !isProduction) {
      // In development only, a local default is acceptable; it is never logged.
    }

    const hashedPassword = await bcrypt.hash(passwordToUse, 10);

    await User.create({
      name: adminName,
      email: adminEmail,
      password: hashedPassword,
      role: "admin",
      isVerified: true,
    });

    console.log("[ADMIN SEED] Initial administrator account created.");
    console.log(`[ADMIN SEED] Email: ${adminEmail}`);
    console.log("[ADMIN SEED] Role: admin");
  } catch (error) {
    // Duplicate-key race: another instance created it first — safe to ignore.
    if (error?.code === 11000) return;
    console.error("Failed to seed initial Administrator account:", error.message);
  }
};