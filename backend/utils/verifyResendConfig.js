import dotenv from "dotenv";
import { getResendConfig, validateResendConfig } from "../config/resend.js";
import { sendVerificationOTP } from "../services/emailService.js";
import { generateOTP } from "./generateOTP.js";

dotenv.config();

/**
 * Diagnostic tool to verify Resend configuration without exposing secrets.
 * Usage:
 *   node utils/verifyResendConfig.js
 *   node utils/verifyResendConfig.js recipient@example.com --send
 */
const runVerification = async () => {
  console.log("=================================================");
  console.log("EDUFLOW RESEND EMAIL CONFIGURATION DIAGNOSTIC");
  console.log("=================================================\n");

  const resendConfig = getResendConfig();
  const validation = validateResendConfig();
  const hasOtpSecret = Boolean(
    process.env.OTP_HMAC_SECRET &&
      !process.env.OTP_HMAC_SECRET.toLowerCase().includes("your_")
  );
  const hasJwtSecret = Boolean(
    process.env.JWT_SECRET &&
      !process.env.JWT_SECRET.toLowerCase().includes("your_")
  );

  console.log("1. Environment Variable Validation (Values Redacted):");
  console.log(
    `   - RESEND_API_KEY    : ${resendConfig.apiKeyConfigured ? "CONFIGURED" : "MISSING / PLACEHOLDER"}`
  );
  console.log(
    `   - RESEND_FROM_EMAIL : ${resendConfig.fromEmail ? resendConfig.fromEmail : "MISSING"}`
  );
  console.log(
    `   - OTP_HMAC_SECRET   : ${hasOtpSecret ? "CONFIGURED" : "MISSING / PLACEHOLDER"}`
  );
  console.log(
    `   - JWT_SECRET        : ${hasJwtSecret ? "CONFIGURED" : "MISSING / PLACEHOLDER"}`
  );
  console.log(`   - Resend Ready      : ${validation.valid ? "YES" : "NO"}\n`);

  if (!validation.valid) {
    console.error("Configuration Errors:");
    for (const err of validation.errors) {
      console.error(`   - ${err}`);
    }
    process.exit(1);
  }

  const recipientEmail = process.argv[2];
  const shouldSend = process.argv.includes("--send");

  if (recipientEmail && shouldSend) {
    console.log(`2. Sending real test verification email to: ${recipientEmail}...`);
    const sampleOtp = generateOTP();
    const result = await sendVerificationOTP(recipientEmail, sampleOtp, "Resend Test User");

    if (!result.success) {
      console.error(`Failed to send test email via Resend: ${result.error}`);
      process.exit(1);
    }

    console.log(`Resend API accepted email! Email ID: ${result.id}`);
    console.log("Note: Acceptance means Resend queued the message; check the target inbox/spam folder to confirm delivery.");
  } else {
    console.log("Tip: To send an explicit live test email, run:");
    console.log("  node utils/verifyResendConfig.js <recipient@example.com> --send");
  }

  console.log("\n=================================================");
  process.exit(0);
};

runVerification().catch((err) => {
  console.error("Diagnostic execution error:", err.message);
  process.exit(1);
});
