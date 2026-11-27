import dotenv from "dotenv";
import crypto from "crypto";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import { resetResendClient } from "../config/resend.js";
import { registerUser, verifyEmail } from "../controllers/authController.js";

dotenv.config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes("your_")) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
}
if (!process.env.OTP_HMAC_SECRET || process.env.OTP_HMAC_SECRET.includes("your_")) {
  process.env.OTP_HMAC_SECRET = crypto.randomBytes(32).toString("hex");
}

const createMockReqRes = (body = {}) => {
  let responseData = null;
  let responseStatus = 200;
  return {
    req: { body, protocol: "http", get: () => "localhost:5000" },
    res: {
      status(code) {
        responseStatus = code;
        return this;
      },
      json(data) {
        responseData = data;
        return this;
      },
    },
    getResult: () => ({ status: responseStatus, data: responseData }),
  };
};

const runMultiUserTests = async () => {
  console.log("===============================================================");
  console.log("MULTI-USER EMAIL OTP ISOLATION & DYNAMIC RECIPIENT TEST SUITE");
  console.log("===============================================================\n");

  await connectDB();

  let passedTests = 0;
  let totalTests = 0;

  const assert = (condition, title) => {
    totalTests++;
    if (condition) {
      console.log(`  [PASS] ${title}`);
      passedTests++;
    } else {
      console.error(`  [FAIL] ${title}`);
    }
  };

  // Mock Resend API over fetch to capture per-user email deliveries
  const originalFetch = globalThis.fetch;
  const capturedByRecipient = new Map();

  process.env.RESEND_API_KEY = "re_test_mock_key_12345678901234567890";
  process.env.RESEND_FROM_EMAIL = "EduFlow <noreply@verified-test.edu>";
  resetResendClient();

  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes("api.resend.com/emails")) {
      const payload = JSON.parse(options.body || "{}");
      const otpMatch = String(payload.text || "").match(/\b(\d{6})\b/);
      capturedByRecipient.set(payload.to, {
        to: payload.to,
        otp: otpMatch ? otpMatch[1] : null,
      });
      return new Response(
        JSON.stringify({ id: `mock_multi_${Date.now()}_${capturedByRecipient.size}` }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return originalFetch(url, options);
  };

  const timestamp = Date.now();
  const userA = {
    name: "Alice Johnson",
    email: `alice.${timestamp}@gmail.com`,
    password: "PasswordAlice123!",
    role: "student",
  };
  const userB = {
    name: "Bob Williams",
    email: `bob.${timestamp}@yahoo.com`,
    password: "PasswordBob456!",
    role: "student",
  };
  const userC = {
    name: "Carol Davis",
    email: `carol.${timestamp}@outlook.com`,
    password: "PasswordCarol789!",
    role: "student",
  };

  await User.deleteMany({ email: { $in: [userA.email, userB.email, userC.email] } });

  console.log("1. Testing Registration & Dynamic Recipient Dispatch for 3 Different Users...");
  for (const [label, userInput] of [
    ["User A", userA],
    ["User B", userB],
    ["User C", userC],
  ]) {
    const reg = createMockReqRes(userInput);
    await registerUser(reg.req, reg.res, (err) => console.error(err));
    const res = reg.getResult();
    assert(res.status === 201, `${label} registered successfully (HTTP 201)`);
    assert(res.data.data?.email === userInput.email, `${label} payload reflects dynamic email`);
  }

  console.log("\n2. Verifying Independent Database Records & OTP Uniqueness...");
  const dbUserA = await User.findOne({ email: userA.email });
  const dbUserB = await User.findOne({ email: userB.email });
  const dbUserC = await User.findOne({ email: userC.email });

  const otpA = capturedByRecipient.get(userA.email)?.otp;
  const otpB = capturedByRecipient.get(userB.email)?.otp;
  const otpC = capturedByRecipient.get(userC.email)?.otp;

  assert(Boolean(otpA && otpB && otpC), "All 3 users received 6-digit OTPs at their own email addresses");
  assert(
    dbUserA.verificationOTP.otpHash !== dbUserB.verificationOTP.otpHash &&
      dbUserB.verificationOTP.otpHash !== dbUserC.verificationOTP.otpHash,
    "All 3 users have distinct HMAC-SHA256 digests in MongoDB"
  );

  console.log("\n3. Testing Cross-Account Security (One user's OTP cannot verify another user)...");
  const crossAttempt = createMockReqRes({ email: userB.email, otp: otpA });
  await verifyEmail(crossAttempt.req, crossAttempt.res, (err) => console.error(err));
  assert(crossAttempt.getResult().status === 400, "User A's OTP is rejected when verifying User B");

  const refreshedUserB = await User.findOne({ email: userB.email });
  assert(refreshedUserB.isVerified === false, "User B remains unverified after cross-account attempt");
  assert(refreshedUserB.verificationOTP.attempts === 1, "User B attempts counter incremented to 1");

  console.log("\n4. Verifying User A with User A's OTP...");
  const validAttemptA = createMockReqRes({ email: userA.email, otp: otpA });
  await verifyEmail(validAttemptA.req, validAttemptA.res, (err) => console.error(err));
  const verifiedUserA = await User.findOne({ email: userA.email });
  const stillUnverifiedUserC = await User.findOne({ email: userC.email });

  assert(validAttemptA.getResult().status === 200, "User A verified successfully with their own OTP");
  assert(verifiedUserA.isVerified === true, "User A isVerified marked true");
  assert(verifiedUserA.verificationOTP.otpHash === null, "User A OTP invalidated after use");
  assert(stillUnverifiedUserC.isVerified === false, "User C remains unverified");

  await User.deleteMany({ email: { $in: [userA.email, userB.email, userC.email] } });
  globalThis.fetch = originalFetch;
  resetResendClient();

  console.log("\n===============================================================");
  console.log(`MULTI-USER TEST RESULTS: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log("===============================================================");

  await mongoose.disconnect();
  process.exit(passedTests === totalTests ? 0 : 1);
};

runMultiUserTests().catch((err) => {
  console.error("Multi-user test execution error:", err);
  process.exit(1);
});
