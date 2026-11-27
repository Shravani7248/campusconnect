import dotenv from "dotenv";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import { generateOTP, hashOTP } from "../utils/generateOTP.js";
import { generateToken, getJwtSecret } from "../utils/generateToken.js";
import { resetResendClient } from "../config/resend.js";
import { sendVerificationOTP } from "../services/emailService.js";
import { verifyEmail } from "../controllers/authController.js";

dotenv.config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes("your_")) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
}
if (!process.env.OTP_HMAC_SECRET || process.env.OTP_HMAC_SECRET.includes("your_")) {
  process.env.OTP_HMAC_SECRET = crypto.randomBytes(32).toString("hex");
}

const createMockReqRes = (body = {}, headers = {}, params = {}, query = {}) => {
  const req = { body, headers, params, query, protocol: "http", get: (h) => (h === "host" ? "localhost:5000" : "") };
  let responseData = null;
  let responseStatus = 200;

  const res = {
    status(code) {
      responseStatus = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
  };

  return { req, res, getResult: () => ({ status: responseStatus, data: responseData }) };
};

const nextErr = (err) => {
  console.error("Test Error in next():", err);
};

const runComprehensiveTests = async () => {
  console.log("\n========================================================");
  console.log("  EDUFLOW EMAIL OTP & GOOGLE OAUTH TEST SUITE           ");
  console.log("========================================================\n");

  await connectDB();

  const originalFetch = globalThis.fetch;
  const useRealResend = process.env.RUN_REAL_RESEND_TEST === "true";

  if (!useRealResend) {
    process.env.RESEND_API_KEY = "re_test_mock_key_12345678901234567890";
    process.env.RESEND_FROM_EMAIL = "EduFlow <noreply@verified-test.edu>";
    resetResendClient();
    globalThis.fetch = async (url) => {
      if (String(url).includes("api.resend.com/emails")) {
        return new Response(JSON.stringify({ id: `mock_oauth_test_${Date.now()}` }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return originalFetch(url);
    };
  }

  const sampleOtp = generateOTP();
  if (!/^\d{6}$/.test(sampleOtp)) throw new Error("OTP must be 6 digits numeric");

  const testRecipient = process.env.TEST_RECIPIENT_EMAIL || "test.verification.user@example.com";
  const emailResult = await sendVerificationOTP(testRecipient, sampleOtp, "Test User");
  if (!emailResult.success) {
    throw new Error(`Resend service test failed: ${emailResult.error}`);
  }
  console.log(`  - Resend Email Acceptance Verified (ID: ${emailResult.id})`);

  const testEmail = `student.lifecycle.${Date.now()}@campusconnect.edu`;
  const correctOTP = "839201";
  const hashedCorrectOTP = hashOTP(correctOTP, { email: testEmail, purpose: "verify" });

  const user = await User.create({
    name: "Lifecycle Test Student",
    email: testEmail,
    password: await (await import("bcryptjs")).default.hash("Password123!", 10),
    role: "student",
    isVerified: false,
    verificationOTP: {
      otpHash: hashedCorrectOTP,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      attempts: 0,
    },
    lastOtpSentAt: new Date(),
  });

  const goodAttempt = createMockReqRes({ email: testEmail, otp: correctOTP });
  await verifyEmail(goodAttempt.req, goodAttempt.res, nextErr);
  const verifiedUser = await User.findById(user._id);
  if (!verifiedUser.isVerified || verifiedUser.verificationOTP.otpHash !== null) {
    throw new Error("User was not properly verified and OTP cleared");
  }

  const googleEmail1 = `new.google.user.${Date.now()}@gmail.com`;
  const newGoogleUser = await User.create({
    name: "Google Student",
    email: googleEmail1,
    googleId: `google_sub_${Date.now()}`,
    role: "student",
    isVerified: true,
    authProvider: "google",
  });

  const googleJwt = generateToken(newGoogleUser._id);
  const decoded = jwt.verify(googleJwt, getJwtSecret());
  if (decoded.id !== newGoogleUser._id.toString()) {
    throw new Error("JWT subject mismatch");
  }

  await User.deleteMany({ _id: { $in: [user._id, newGoogleUser._id] } });
  globalThis.fetch = originalFetch;
  resetResendClient();

  console.log("  ALL OAUTH & RESEND LIFECYCLE CHECKS PASSED!");
  process.exit(0);
};

runComprehensiveTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
