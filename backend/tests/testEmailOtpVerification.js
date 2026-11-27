import dotenv from "dotenv";
import crypto from "crypto";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import {
  generateOTP,
  hashOTP,
  verifyOTPHash,
  getOtpHmacSecret,
} from "../utils/generateOTP.js";
import { generateToken, getJwtSecret } from "../utils/generateToken.js";
import { resetResendClient } from "../config/resend.js";
import {
  registerUser,
  verifyEmail,
  resendVerificationOTP,
  loginUser,
  forgotPassword,
  verifyResetOTP,
  resetPassword,
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";

dotenv.config();

// Ensure deterministic, strong test secrets exist if .env is not yet populated
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes("your_")) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
}
if (!process.env.OTP_HMAC_SECRET || process.env.OTP_HMAC_SECRET.includes("your_")) {
  process.env.OTP_HMAC_SECRET = crypto.randomBytes(32).toString("hex");
}

const createMockReqRes = (body = {}, headers = {}, params = {}) => {
  const req = {
    body,
    headers,
    params,
    protocol: "http",
    get: () => "localhost:5000",
  };
  let responseData = null;
  let responseStatus = 200;
  let nextCalled = false;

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

  return {
    req,
    res,
    markNext: () => {
      nextCalled = true;
    },
    getResult: () => ({ status: responseStatus, data: responseData, nextCalled }),
  };
};

const nextErr = (err) => {
  console.error("Test Error in next():", err);
};

const runAllTests = async () => {
  console.log("==========================================================");
  console.log("AUTOMATED TEST SUITE: RESEND EMAIL OTP & SECURITY AUDIT");
  console.log("Note: Resend HTTP calls are mocked via fetch interception.");
  console.log("==========================================================\n");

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

  // Setup Resend fetch mock & console spy
  const originalFetch = globalThis.fetch;
  const originalConsoleLog = console.log;
  const capturedEmails = [];
  const capturedLogs = [];
  let simulateResendFailure = false;

  const installMocks = () => {
    process.env.RESEND_API_KEY = "re_test_mock_key_12345678901234567890";
    process.env.RESEND_FROM_EMAIL = "EduFlow <noreply@verified-test.edu>";
    resetResendClient();

    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes("api.resend.com/emails")) {
        if (simulateResendFailure) {
          return new Response(
            JSON.stringify({
              name: "invalid_api_key",
              message: "API key is invalid",
              statusCode: 401,
            }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          );
        }
        const payload = JSON.parse(options.body || "{}");
        const otpMatch = String(payload.text || "").match(/\b(\d{6})\b/);
        capturedEmails.push({
          from: payload.from,
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
          extractedOtp: otpMatch ? otpMatch[1] : null,
        });
        return new Response(
          JSON.stringify({ id: `mock_resend_${Date.now()}_${capturedEmails.length}` }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return originalFetch(url, options);
    };
  };

  const restoreMocks = () => {
    globalThis.fetch = originalFetch;
    console.log = originalConsoleLog;
    resetResendClient();
  };

  installMocks();

  // ---------------------------------------------------------------------
  // Test 1: Cryptographic 6-Digit OTP & HMAC-SHA256 Hashing
  // ---------------------------------------------------------------------
  console.log("Test 1: Cryptographic OTP Generation & Context-Bound HMAC-SHA256");
  const rawOTP = generateOTP();
  assert(/^\d{6}$/.test(rawOTP), "OTP is strictly 6 numeric digits");

  const hmac1 = hashOTP(rawOTP, { email: "alice@example.com", purpose: "verify" });
  const hmac2 = hashOTP(rawOTP, { email: "bob@example.com", purpose: "verify" });
  const hmacReset = hashOTP(rawOTP, { email: "alice@example.com", purpose: "reset" });
  assert(hmac1.length === 64, "HMAC-SHA256 produces 64-character hex digest");
  assert(hmac1 !== hmac2, "Same OTP produces distinct digests for different user emails");
  assert(hmac1 !== hmacReset, "Same OTP produces distinct digests for verify vs reset purpose");
  assert(
    verifyOTPHash(rawOTP, hmac1, { email: "alice@example.com", purpose: "verify" }),
    "verifyOTPHash validates matching digest using timingSafeEqual"
  );
  assert(
    !verifyOTPHash("000000", hmac1, { email: "alice@example.com", purpose: "verify" }),
    "verifyOTPHash rejects wrong OTP"
  );
  assert(
    !verifyOTPHash(rawOTP, "short", { email: "alice@example.com", purpose: "verify" }),
    "verifyOTPHash safely rejects malformed digest length"
  );

  // ---------------------------------------------------------------------
  // Test 2: Registration + Resend Acceptance + No Terminal OTP Leak
  // ---------------------------------------------------------------------
  console.log("\nTest 2: Registration, Dynamic Recipient, & Zero Terminal OTP Exposure");
  const email1 = `student.one.${Date.now()}@example.com`;
  const email2 = `student.two.${Date.now()}@example.com`;
  const password = "CampusPassword2026!";

  // Spy console.log during registration
  console.log = (...args) => {
    capturedLogs.push(args.join(" "));
  };
  const reg1 = createMockReqRes({
    name: "Alice Student",
    email: email1.toUpperCase(),
    password,
    role: "student",
  });
  await registerUser(reg1.req, reg1.res, nextErr);

  const reg2 = createMockReqRes({
    name: "Bob Student",
    email: email2,
    password,
    role: "student",
  });
  await registerUser(reg2.req, reg2.res, nextErr);
  console.log = originalConsoleLog;

  const reg1Res = reg1.getResult();
  const reg2Res = reg2.getResult();
  const mail1 = capturedEmails.find((e) => e.to === email1);
  const mail2 = capturedEmails.find((e) => e.to === email2);

  assert(reg1Res.status === 201 && reg1Res.data.data?.email === email1, "User 1 registered with normalized email");
  assert(reg2Res.status === 201 && reg2Res.data.data?.email === email2, "User 2 registered with normalized email");
  assert(Boolean(mail1 && mail1.extractedOtp), "Resend received dynamic email for User 1 with 6-digit OTP");
  assert(Boolean(mail2 && mail2.extractedOtp), "Resend received dynamic email for User 2 with 6-digit OTP");
  assert(mail1.extractedOtp !== mail2.extractedOtp, "User 1 and User 2 received distinct OTPs");
  assert(
    !JSON.stringify(reg1Res.data).includes(mail1.extractedOtp),
    "Registration API response does not expose OTP"
  );
  assert(
    !capturedLogs.some((line) => line.includes(mail1.extractedOtp) || line.includes(mail2.extractedOtp)),
    "Backend terminal logs do not contain plaintext OTP values"
  );

  // ---------------------------------------------------------------------
  // Test 3: Failed Resend Delivery Rollback (No Orphan Account)
  // ---------------------------------------------------------------------
  console.log("\nTest 3: Invalid Resend Credentials Failure & DB Rollback");
  const failEmail = `fail.user.${Date.now()}@example.com`;
  simulateResendFailure = true;
  const failReg = createMockReqRes({
    name: "Fail User",
    email: failEmail,
    password,
    role: "student",
  });
  await registerUser(failReg.req, failReg.res, nextErr);
  simulateResendFailure = false;

  const failRegRes = failReg.getResult();
  const orphanUser = await User.findOne({ email: failEmail });
  assert(failRegRes.status === 502 && failRegRes.data.success === false, "Invalid Resend credentials return failure (HTTP 502)");
  assert(orphanUser === null, "Failed email delivery rolls back newly created DB record (no orphan user)");

  // ---------------------------------------------------------------------
  // Test 4: Unverified User Blocked from Login & Protected Routes
  // ---------------------------------------------------------------------
  console.log("\nTest 4: Unverified Account Access Enforcement");
  const loginUnverified = createMockReqRes({ email: email1, password });
  await loginUser(loginUnverified.req, loginUnverified.res, nextErr);
  const loginUnvRes = loginUnverified.getResult();
  assert(loginUnvRes.status === 403 && !loginUnvRes.data.data?.token, "Unverified user cannot log in (HTTP 403)");

  const dbUser1 = await User.findOne({ email: email1 });
  const unverifiedJwt = generateToken(dbUser1._id);
  const protectUnverified = createMockReqRes({}, { authorization: `Bearer ${unverifiedJwt}` });
  await protect(protectUnverified.req, protectUnverified.res, protectUnverified.markNext);
  const protectUnvRes = protectUnverified.getResult();
  assert(
    protectUnvRes.status === 403 && !protectUnvRes.nextCalled,
    "protect() middleware rejects unverified user's JWT with HTTP 403"
  );

  // ---------------------------------------------------------------------
  // Test 5: Cross-Account OTP Rejection & 5th Attempt Immediate Invalidation
  // ---------------------------------------------------------------------
  console.log("\nTest 5: Cross-Account Isolation & 5-Attempt Lockout");
  const crossAttempt = createMockReqRes({ email: email1, otp: mail2.extractedOtp });
  await verifyEmail(crossAttempt.req, crossAttempt.res, nextErr);
  assert(crossAttempt.getResult().status === 400, "User 2's OTP cannot verify User 1's account");

  // Trigger attempts 2, 3, 4, and 5
  for (let i = 2; i <= 4; i++) {
    const wrong = createMockReqRes({ email: email1, otp: "000000" });
    await verifyEmail(wrong.req, wrong.res, nextErr);
    assert(wrong.getResult().status === 400, `Incorrect OTP attempt ${i} rejected with HTTP 400`);
  }

  const fifthWrong = createMockReqRes({ email: email1, otp: "000000" });
  await verifyEmail(fifthWrong.req, fifthWrong.res, nextErr);
  const fifthRes = fifthWrong.getResult();
  const userAfterFifth = await User.findOne({ email: email1 });
  assert(fifthRes.status === 429, "5th failed verification attempt returns HTTP 429 lockout");
  assert(
    userAfterFifth.verificationOTP.otpHash === null && userAfterFifth.verificationOTP.expiresAt === null,
    "5th failed attempt immediately invalidates stored OTP hash and expiry"
  );

  // ---------------------------------------------------------------------
  // Test 6: Resend Cooldown, Previous OTP Invalidation & API Safety
  // ---------------------------------------------------------------------
  console.log("\nTest 6: Resend Cooldown & Previous OTP Invalidation");
  const immediateResend = createMockReqRes({ email: email1 });
  await resendVerificationOTP(immediateResend.req, immediateResend.res, nextErr);
  assert(immediateResend.getResult().status === 429, "Resend during 45s cooldown rejected with HTTP 429");

  // Fast-forward lastOtpSentAt past 45s
  await User.updateOne({ _id: dbUser1._id }, { lastOtpSentAt: new Date(Date.now() - 50 * 1000) });
  // Ensure User 1 had an active old OTP to test invalidation
  const oldOtp = "654321";
  await User.updateOne(
    { _id: dbUser1._id },
    {
      verificationOTP: {
        otpHash: hashOTP(oldOtp, { email: email1, purpose: "verify" }),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        attempts: 0,
      },
    }
  );

  const validResend = createMockReqRes({ email: email1 });
  await resendVerificationOTP(validResend.req, validResend.res, nextErr);
  const resendRes = validResend.getResult();
  const resendMail = capturedEmails.filter((e) => e.to === email1).pop();
  assert(resendRes.status === 200, "Resend succeeds after 45s cooldown");
  assert(!JSON.stringify(resendRes.data).includes(resendMail.extractedOtp), "Resend response does not expose OTP");

  const staleOtpTry = createMockReqRes({ email: email1, otp: oldOtp });
  await verifyEmail(staleOtpTry.req, staleOtpTry.res, nextErr);
  assert(staleOtpTry.getResult().status === 400, "Previous OTP is invalid after resend");

  // ---------------------------------------------------------------------
  // Test 7: Expired OTP Rejection
  // ---------------------------------------------------------------------
  console.log("\nTest 7: Expired OTP Enforcement");
  await User.updateOne(
    { _id: dbUser1._id },
    {
      verificationOTP: {
        otpHash: hashOTP("112233", { email: email1, purpose: "verify" }),
        expiresAt: new Date(Date.now() - 60 * 1000),
        attempts: 0,
      },
    }
  );
  const expiredTry = createMockReqRes({ email: email1, otp: "112233" });
  await verifyEmail(expiredTry.req, expiredTry.res, nextErr);
  assert(expiredTry.getResult().status === 400, "Expired OTP is rejected and cleared");

  // ---------------------------------------------------------------------
  // Test 8: Valid Verification, Replay Protection & Already-Verified Bypass Fix
  // ---------------------------------------------------------------------
  console.log("\nTest 8: Valid Verification, Replay Block, & Critical JWT Bypass Fix");
  const finalOtp = "789123";
  await User.updateOne(
    { _id: dbUser1._id },
    {
      verificationOTP: {
        otpHash: hashOTP(finalOtp, { email: email1, purpose: "verify" }),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        attempts: 0,
      },
    }
  );
  const validVerify = createMockReqRes({ email: email1, otp: finalOtp });
  await verifyEmail(validVerify.req, validVerify.res, nextErr);
  const validVerifyRes = validVerify.getResult();
  const verifiedUser1 = await User.findOne({ email: email1 });
  assert(validVerifyRes.status === 200 && Boolean(validVerifyRes.data.data?.token), "Valid OTP activates account and issues JWT");
  assert(verifiedUser1.isVerified === true && verifiedUser1.verificationOTP.otpHash === null, "Account verified and OTP cleared");

  // Critical security test: Already-verified user submitting arbitrary OTP MUST NOT receive JWT
  const bypassTry = createMockReqRes({ email: email1, otp: "000000" });
  await verifyEmail(bypassTry.req, bypassTry.res, nextErr);
  const bypassRes = bypassTry.getResult();
  assert(
    bypassRes.status === 400 && !bypassRes.data.data?.token,
    "Already-verified user cannot obtain JWT via verifyEmail (critical bypass fixed)"
  );

  // Verified user login + protect middleware
  const loginVerified = createMockReqRes({ email: email1, password });
  await loginUser(loginVerified.req, loginVerified.res, nextErr);
  const loginVerifiedRes = loginVerified.getResult();
  assert(loginVerifiedRes.status === 200 && Boolean(loginVerifiedRes.data.data?.token), "Verified user can log in");

  const protectVerified = createMockReqRes({}, { authorization: `Bearer ${loginVerifiedRes.data.data.token}` });
  await protect(protectVerified.req, protectVerified.res, protectVerified.markNext);
  assert(protectVerified.getResult().nextCalled === true, "protect() permits verified user with valid JWT");

  const protectBadJwt = createMockReqRes({}, { authorization: "Bearer invalid.jwt.token" });
  await protect(protectBadJwt.req, protectBadJwt.res, protectBadJwt.markNext);
  assert(protectBadJwt.getResult().status === 401, "protect() rejects invalid JWT with HTTP 401");

  // ---------------------------------------------------------------------
  // Test 9: Password Reset OTP Flow & 5-Attempt Invalidation
  // ---------------------------------------------------------------------
  console.log("\nTest 9: Password Reset via Resend, 5-Attempt Lockout, & Completion");
  const forgotReq = createMockReqRes({ email: email1 });
  await forgotPassword(forgotReq.req, forgotReq.res, nextErr);
  const resetMail1 = capturedEmails.filter((e) => e.to === email1).pop();
  assert(forgotReq.getResult().status === 200 && Boolean(resetMail1?.extractedOtp), "Password reset email sent via Resend");

  // 5 incorrect reset attempts invalidate resetOTP
  for (let i = 1; i <= 5; i++) {
    const badReset = createMockReqRes({ email: email1, otp: "999999" });
    await verifyResetOTP(badReset.req, badReset.res, nextErr);
    if (i < 5) {
      assert(badReset.getResult().status === 400, `Reset OTP wrong attempt ${i} rejected (HTTP 400)`);
    } else {
      assert(badReset.getResult().status === 429, "5th wrong reset OTP attempt invalidates code (HTTP 429)");
    }
  }

  // Request fresh reset OTP (after advancing cooldown)
  await User.updateOne({ _id: dbUser1._id }, { lastResetOtpSentAt: new Date(Date.now() - 50 * 1000) });
  const forgotReq2 = createMockReqRes({ email: email1 });
  await forgotPassword(forgotReq2.req, forgotReq2.res, nextErr);
  const resetMail2 = capturedEmails.filter((e) => e.to === email1).pop();

  const validResetCheck = createMockReqRes({ email: email1, otp: resetMail2.extractedOtp });
  await verifyResetOTP(validResetCheck.req, validResetCheck.res, nextErr);
  assert(validResetCheck.getResult().status === 200, "Valid reset OTP verified");

  const newPass = "NewSecurePass2026!";
  const doReset = createMockReqRes({ email: email1, otp: resetMail2.extractedOtp, newPassword: newPass });
  await resetPassword(doReset.req, doReset.res, nextErr);
  const resetUser = await User.findOne({ email: email1 });
  assert(doReset.getResult().status === 200 && resetUser.resetOTP.otpHash === null, "Password reset succeeds and clears resetOTP");

  const loginNewPass = createMockReqRes({ email: email1, password: newPass });
  await loginUser(loginNewPass.req, loginNewPass.res, nextErr);
  assert(loginNewPass.getResult().status === 200, "User can log in with new password");

  // ---------------------------------------------------------------------
  // Test 10: Missing JWT_SECRET / OTP_HMAC_SECRET Fail Safely in Production
  // ---------------------------------------------------------------------
  console.log("\nTest 10: Missing Secrets Fail Safely");
  const savedJwtSecret = process.env.JWT_SECRET;
  const savedHmacSecret = process.env.OTP_HMAC_SECRET;
  const savedNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = "production";
  delete process.env.JWT_SECRET;
  let jwtThrew = false;
  try {
    getJwtSecret();
  } catch {
    jwtThrew = true;
  }
  assert(jwtThrew, "Missing JWT_SECRET throws error in production (no default fallback)");

  delete process.env.OTP_HMAC_SECRET;
  let hmacThrew = false;
  try {
    getOtpHmacSecret();
  } catch {
    hmacThrew = true;
  }
  assert(hmacThrew, "Missing OTP_HMAC_SECRET throws error (no default fallback)");

  process.env.JWT_SECRET = savedJwtSecret;
  process.env.OTP_HMAC_SECRET = savedHmacSecret;
  process.env.NODE_ENV = savedNodeEnv;

  // Cleanup DB test users
  await User.deleteMany({ email: { $in: [email1, email2, failEmail] } });
  restoreMocks();

  console.log("\n==========================================================");
  console.log(`TEST SUMMARY: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log("==========================================================");

  await mongoose.disconnect();
  process.exit(passedTests === totalTests ? 0 : 1);
};

runAllTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
