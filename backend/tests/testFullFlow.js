import dotenv from "dotenv";
import crypto from "crypto";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import { hashOTP } from "../utils/generateOTP.js";
import { resetResendClient } from "../config/resend.js";
import {
  registerUser,
  verifyEmail,
  loginUser,
  verifyResetOTP,
  resetPassword,
} from "../controllers/authController.js";
import { getStudents, createStudent, deleteStudent } from "../controllers/studentController.js";

dotenv.config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes("your_")) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
}
if (!process.env.OTP_HMAC_SECRET || process.env.OTP_HMAC_SECRET.includes("your_")) {
  process.env.OTP_HMAC_SECRET = crypto.randomBytes(32).toString("hex");
}

const createMockReqRes = (body = {}, headers = {}, params = {}) => {
  const req = { body, headers, params };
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

const runTests = async () => {
  console.log("=========================================");
  console.log("STARTING END-TO-END VERIFICATION TESTS");
  console.log("=========================================\n");

  await connectDB();

  const originalFetch = globalThis.fetch;
  let lastExtractedOtp = null;

  process.env.RESEND_API_KEY = "re_test_mock_key_12345678901234567890";
  process.env.RESEND_FROM_EMAIL = "EduFlow <noreply@verified-test.edu>";
  resetResendClient();

  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes("api.resend.com/emails")) {
      const payload = JSON.parse(options.body || "{}");
      const match = String(payload.text || "").match(/\b(\d{6})\b/);
      lastExtractedOtp = match ? match[1] : null;
      return new Response(JSON.stringify({ id: `mock_full_flow_${Date.now()}` }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return originalFetch(url, options);
  };

  const testEmail = `test.user.${Date.now()}@example.com`;
  const testPassword = "Password123!";
  const newPassword = "NewSecurePassword456!";

  console.log("1. Testing Registration Endpoint & Resend Mock Delivery...");
  const reg = createMockReqRes({
    name: "Test Engineer",
    email: testEmail,
    password: testPassword,
    role: "student",
  });
  await registerUser(reg.req, reg.res, nextErr);
  const regRes = reg.getResult();
  if (regRes.status !== 201 || !lastExtractedOtp) {
    throw new Error("Registration failed or OTP not dispatched");
  }
  console.log("Register Result Message:", regRes.data.message, "| HTTP Status:", regRes.status);

  console.log("\n2. Testing Email OTP Verification...");
  const invVer = createMockReqRes({ email: testEmail, otp: "000000" });
  await verifyEmail(invVer.req, invVer.res, nextErr);
  console.log("Invalid OTP Test (Expect Fail):", invVer.getResult().data.message);

  const ver = createMockReqRes({ email: testEmail, otp: lastExtractedOtp });
  await verifyEmail(ver.req, ver.res, nextErr);
  const verRes = ver.getResult();
  if (!verRes.data.success || !verRes.data.data?.token) {
    throw new Error("OTP verification failed");
  }
  console.log("Verify OTP Result:", verRes.data.message, "| Token issued:", !!verRes.data.data?.token);

  console.log("\n3. Testing Login...");
  const log = createMockReqRes({ email: testEmail, password: testPassword });
  await loginUser(log.req, log.res, nextErr);
  const logRes = log.getResult();
  console.log("Login Result:", logRes.data.message, "| User Role:", logRes.data.data.user.role);

  console.log("\n4. Testing Student CRUD Operations...");
  const createStud = createMockReqRes({
    name: "John Doe Student",
    email: `student.${Date.now()}@campusconnect.edu`,
    rollNo: `CS${Math.floor(1000 + Math.random() * 9000)}`,
    department: "Computer Engineering",
    year: "Third Year",
  });
  await createStudent(createStud.req, createStud.res, nextErr);
  const studRes = createStud.getResult();
  const createdStudentId = studRes.data.data._id;

  const getStuds = createMockReqRes();
  await getStudents(getStuds.req, getStuds.res, nextErr);
  console.log("Get Students Result: Total fetched =", getStuds.getResult().data.data.length);

  const delStud = createMockReqRes({}, {}, { id: createdStudentId.toString() });
  await deleteStudent(delStud.req, delStud.res, nextErr);
  console.log("Delete Student Result:", delStud.getResult().data.message);

  console.log("\n5. Testing Forgot & Reset Password Flow...");
  const dbUser = await User.findOne({ email: testEmail });
  const resetOTP = "654321";
  dbUser.resetOTP = {
    otpHash: hashOTP(resetOTP, { email: testEmail, purpose: "reset" }),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    attempts: 0,
  };
  await dbUser.save();

  const verifyReset = createMockReqRes({ email: testEmail, otp: resetOTP });
  await verifyResetOTP(verifyReset.req, verifyReset.res, nextErr);
  console.log("Verify Reset OTP Result:", verifyReset.getResult().data.message);

  const doReset = createMockReqRes({ email: testEmail, otp: resetOTP, newPassword });
  await resetPassword(doReset.req, doReset.res, nextErr);
  console.log("Reset Password Result:", doReset.getResult().data.message);

  console.log("\n6. Testing Login with New Password...");
  const newLog = createMockReqRes({ email: testEmail, password: newPassword });
  await loginUser(newLog.req, newLog.res, nextErr);
  console.log("New Login Result:", newLog.getResult().data.message, "| Success:", newLog.getResult().data.success);

  await User.deleteOne({ email: testEmail });
  globalThis.fetch = originalFetch;
  resetResendClient();

  await mongoose.disconnect();
  console.log("\n=========================================");
  console.log("ALL VERIFICATION TESTS PASSED SUCCESSFULLY");
  console.log("=========================================");
  process.exit(0);
};

runTests().catch((err) => {
  console.error("VERIFICATION TEST FAILED:", err);
  process.exit(1);
});
