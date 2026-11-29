import cron from "node-cron";
import Enrollment from "../models/Enrollment.js";
import NotificationAttempt from "../models/NotificationAttempt.js";
import { sendWeeklyProgressSummary } from "../services/emailService.js";

let overlapLock = false;

const getAsiaKolkataWeekLabel = () => {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const date = new Date(`${values.year}-${values.month}-${values.day}T12:00:00Z`);
  const utcDay = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - utcDay);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
};

export const runWeeklyProgressJob = async () => {
  if (overlapLock) return { skipped: true, reason: "overlap" };

  overlapLock = true;
  const weekLabel = getAsiaKolkataWeekLabel();
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  try {
    const enrollments = await Enrollment.find()
      .populate("student")
      .populate("course");

    const byStudent = new Map();
    for (const enrollment of enrollments) {
      if (
        !enrollment.student ||
        enrollment.student.isActive === false ||
        !enrollment.student.isVerified ||
        !enrollment.course ||
        enrollment.course.status !== "active" ||
        !enrollment.course.isPublished
      ) {
        continue;
      }

      const studentId = String(enrollment.student._id);
      if (!byStudent.has(studentId)) byStudent.set(studentId, []);
      byStudent.get(studentId).push({
        title: enrollment.course.title,
        progressPercent: enrollment.progressPercent || 0,
      });
    }

    for (const [studentId, summaries] of byStudent) {
      const student = await Enrollment.findOne({ student: studentId })
        .populate("student")
        .then((enrollment) => enrollment?.student);

      if (!student?.email) continue;

      const referenceId = `${weekLabel}:${studentId}`;
      const existing = await NotificationAttempt.findOne({
        type: "weekly_progress",
        recipient: studentId,
        referenceId,
        status: "accepted",
      });
      if (existing) {
        skipped++;
        continue;
      }

      const result = await sendWeeklyProgressSummary({
        email: student.email,
        name: student.name,
        weekLabel,
        summaries,
        referenceId,
      });

      await NotificationAttempt.create({
        type: "weekly_progress",
        recipient: studentId,
        referenceId,
        status: result.success ? "accepted" : "failed",
        providerMessageId: result.messageId || "",
        errorCode: result.code || "",
      });

      if (result.success) sent++;
      else failed++;
    }

    return { sent, skipped, failed, weekLabel };
  } finally {
    overlapLock = false;
  }
};

export const startWeeklyProgressJob = () => {
  if (process.env.WEEKLY_PROGRESS_CRON_ENABLED !== "true") return null;

  const schedule =
    process.env.WEEKLY_PROGRESS_CRON?.trim() || "0 9 * * 1";
  const timezone =
    process.env.WEEKLY_PROGRESS_TIMEZONE?.trim() || "Asia/Kolkata";

  if (!cron.validate(schedule)) {
    console.error("[Weekly Progress] Invalid cron schedule:", schedule);
    return null;
  }

  return cron.schedule(
    schedule,
    () => {
      runWeeklyProgressJob().catch((error) => {
        console.error("[Weekly Progress] Job failed:", error.message);
      });
    },
    { timezone }
  );
};
