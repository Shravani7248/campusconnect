import { getResendClient, getResendConfig } from "../config/resend.js";
import {
  generateVerificationEmailHTML,
  generateVerificationEmailText,
} from "../templates/emailVerificationTemplate.js";
import {
  generatePasswordResetEmailHTML,
  generatePasswordResetEmailText,
} from "../templates/passwordResetTemplate.js";

/**
 * Mask an email address for safe diagnostic server logs
 * e.g. "student1@gmail.com" -> "st***1@gmail.com"
 * @param {string} email
 * @returns {string}
 */
const maskEmail = (email = "") => {
  if (!email || !email.includes("@")) return "***";
  const [local, domain] = email.split("@");
  if (local.length <= 2) return `${local[0] || "*"}*@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
};

/**
 * Format actionable, user-safe error messages from Resend API errors
 * without exposing API keys or sensitive payloads
 * @param {object|Error} err
 * @returns {string}
 */
const formatResendError = (err) => {
  const msg = err?.message || String(err || "Failed to send email via Resend");
  const name = err?.name || "";
  const statusCode = err?.statusCode;

  if (
    name === "missing_api_key" ||
    name === "invalid_api_key" ||
    name === "restricted_api_key" ||
    statusCode === 401
  ) {
    return "Email service authentication failed. Please verify RESEND_API_KEY in backend/.env.";
  }

  if (name === "invalid_from_address" || name === "validation_error") {
    return `Email sender validation failed: ${msg}`;
  }

  if (
    name === "rate_limit_exceeded" ||
    name === "daily_quota_exceeded" ||
    name === "monthly_quota_exceeded" ||
    statusCode === 429
  ) {
    return "Email service rate limit or quota exceeded. Please try again later.";
  }

  return msg;
};

/**
 * Core transactional email dispatcher using the official Resend SDK.
 * Sends directly and dynamically to the exact recipient email address passed in.
 * Never logs OTPs, never uses hardcoded test recipients, and never fakes success.
 *
 * @param {object} options
 * @param {string} options.to Destination recipient email address
 * @param {string} options.subject Email subject line
 * @param {string} options.html HTML email body
 * @param {string} options.text Plain-text email body
 * @param {string} [options.label="Email"] Informational label for safe logging
 * @param {string} [options.idempotencyKey] Optional Resend idempotency key
 * @returns {Promise<{success: boolean, accepted?: boolean, id?: string, messageId?: string, provider?: string, error?: string, code?: string}>}
 */
export const sendEmail = async ({
  to,
  subject,
  html,
  text,
  label = "Email",
  idempotencyKey,
}) => {
  const dynamicRecipient = (to || "").trim().toLowerCase();

  if (!dynamicRecipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dynamicRecipient)) {
    return {
      success: false,
      error: "Invalid recipient email address.",
    };
  }

  const config = getResendConfig();
  if (!config.isConfigured) {
    console.error(
      `[Resend] Configuration error while preparing ${label} for ${maskEmail(dynamicRecipient)}: ${config.errors.join(" ")}`
    );
    return {
      success: false,
      error: "Email delivery service is not configured on the server. Please configure RESEND_API_KEY and RESEND_FROM_EMAIL.",
      code: "RESEND_NOT_CONFIGURED",
    };
  }

  try {
    const resend = getResendClient();
    const requestOptions = idempotencyKey ? { idempotencyKey } : undefined;

    const { data, error } = await resend.emails.send(
      {
        from: config.fromEmail,
        to: dynamicRecipient,
        subject,
        html,
        text,
      },
      requestOptions
    );

    if (error) {
      const formattedError = formatResendError(error);
      console.error(
        `[Resend] ${label} rejected for ${maskEmail(dynamicRecipient)} (${error.name || "error"}): ${error.message}`
      );
      return {
        success: false,
        accepted: false,
        error: formattedError,
        code: error.name || "RESEND_API_ERROR",
      };
    }

    if (!data?.id) {
      console.error(
        `[Resend] ${label} response missing email ID for ${maskEmail(dynamicRecipient)}`
      );
      return {
        success: false,
        accepted: false,
        error: "Email provider returned an unexpected empty response.",
        code: "RESEND_EMPTY_RESPONSE",
      };
    }

    // Distinguish API acceptance from final inbox delivery
    console.log(
      `[Resend] ${label} accepted by Resend API for ${maskEmail(dynamicRecipient)} (Email ID: ${data.id})`
    );

    return {
      success: true,
      accepted: true,
      id: data.id,
      messageId: data.id,
      provider: "resend",
    };
  } catch (err) {
    const formattedError = formatResendError(err);
    console.error(
      `[Resend] ${label} transport error for ${maskEmail(dynamicRecipient)}: ${err?.message || "Unknown error"}`
    );
    return {
      success: false,
      accepted: false,
      error: formattedError,
      code: err?.name || "RESEND_NETWORK_ERROR",
    };
  }
};

/**
 * Send 6-digit Email Verification OTP dynamically to the registering user's email
 * @param {string} email Registered user's email address
 * @param {string} otp 6-digit numeric OTP
 * @param {string} [name="Student"] Registered user's display name
 * @returns {Promise<{success: boolean, accepted?: boolean, id?: string, messageId?: string, error?: string}>}
 */
export const sendVerificationOTP = async (email, otp, name = "Student") => {
  const cleanEmail = (email || "").trim().toLowerCase();
  const cleanName = (name || "Student").trim();

  const html = generateVerificationEmailHTML({
    name: cleanName,
    otp,
    expiresInMinutes: 10,
  });
  const text = generateVerificationEmailText({
    name: cleanName,
    otp,
    expiresInMinutes: 10,
  });

  return sendEmail({
    to: cleanEmail,
    subject: "Verify Your EduFlow Account",
    html,
    text,
    label: "Verification OTP",
  });
};

/**
 * Send 6-digit Password Reset OTP dynamically to the user's registered email
 * @param {string} email Registered user's email address
 * @param {string} otp 6-digit numeric OTP
 * @param {string} [name="User"] Registered user's display name
 * @returns {Promise<{success: boolean, accepted?: boolean, id?: string, messageId?: string, error?: string}>}
 */
export const sendPasswordResetOTP = async (email, otp, name = "User") => {
  const cleanEmail = (email || "").trim().toLowerCase();
  const cleanName = (name || "User").trim();

  const html = generatePasswordResetEmailHTML({
    name: cleanName,
    otp,
    expiresInMinutes: 10,
  });
  const text = generatePasswordResetEmailText({
    name: cleanName,
    otp,
    expiresInMinutes: 10,
  });

  return sendEmail({
    to: cleanEmail,
    subject: "Reset Your EduFlow Password",
    html,
    text,
    label: "Password Reset OTP",
  });
};

export const sendCourseEnrollmentConfirmation = async ({
  email,
  name = "Student",
  courseTitle,
  enrollmentId,
}) => {
  const cleanName = String(name || "Student").trim();
  const cleanTitle = String(courseTitle || "Your course").trim();
  const subject = `Enrollment confirmed: ${cleanTitle}`;
  const text = `Hi ${cleanName}, you have been enrolled in ${cleanTitle}.`;
  const html = `<p>Hi ${cleanName},</p><p>You have been successfully enrolled in <strong>${cleanTitle}</strong>.</p>`;

  return sendEmail({
    to: email,
    subject,
    text,
    html,
    label: "Course Enrollment",
    idempotencyKey: `course-enrollment-${String(enrollmentId)}`,
  });
};

export const sendInstructorEnrollmentNotification = async ({
  email,
  instructorName = "Instructor",
  studentName,
  courseTitle,
  enrollmentId,
}) => {
  const subject = `New enrollment: ${courseTitle}`;
  const text = `${studentName} enrolled in ${courseTitle}.`;
  const html = `<p>Hi ${instructorName},</p><p><strong>${studentName}</strong> enrolled in <strong>${courseTitle}</strong>.</p>`;

  return sendEmail({
    to: email,
    subject,
    text,
    html,
    label: "Instructor Enrollment Notification",
    idempotencyKey: `instructor-course-enrollment-${String(enrollmentId)}`,
  });
};

export const sendWeeklyProgressSummary = async ({
  email,
  name = "Student",
  weekLabel,
  summaries,
  referenceId,
}) => {
  const cleanName = String(name || "Student").trim();
  const rows = summaries
    .map((item) => `${item.title}: ${item.progressPercent}%`)
    .join("\n");
  const subject = `Your weekly Course Progress Summary - ${weekLabel}`;
  const text = `Hi ${cleanName},\n\n${rows || "No active course progress."}`;
  const html = `<p>Hi ${cleanName},</p><p><strong>Weekly course progress</strong></p><ul>${summaries
    .map((item) => `<li>${item.title}: ${item.progressPercent}%</li>`)
    .join("")}</ul>`;

  return sendEmail({
    to: email,
    subject,
    text,
    html,
    label: "Weekly Progress Summary",
    idempotencyKey: `weekly-progress-${String(referenceId)}-${String(weekLabel)}`,
  });
};
