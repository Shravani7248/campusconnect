import dotenv from "dotenv";
dotenv.config({ path: new URL("../.env", import.meta.url) });

import express from "express";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import Event from "../models/Event.js";
import dashboardRoutes from "../routes/dashboardRoutes.js";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";
import { getJwtSecret } from "../utils/generateToken.js";

const app = express();
app.use(express.json());
app.use("/api/dashboard", dashboardRoutes);
app.use(notFound);
app.use(errorHandler);

const makeToken = (userId) =>
  jwt.sign({ id: userId }, getJwtSecret(), { expiresIn: "1h" });

const request = async (baseUrl, method, path, { token } = {}) => {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { method, headers });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

let server;
const createdUserIds = [];
const createdCourseIds = [];
const createdEnrollmentIds = [];
const createdEventIds = [];

try {
  await connectDB();

  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const suffix = Date.now();
  const [adminUser, faculty1, faculty2, student1] = await User.create([
    {
      name: "Dash Admin",
      email: `test_dash_admin_${suffix}@example.com`,
      password: "Password123!",
      role: "admin",
      isVerified: true,
    },
    {
      name: "Dash Faculty 1",
      email: `test_dash_fac1_${suffix}@example.com`,
      password: "Password123!",
      role: "faculty",
      isVerified: true,
    },
    {
      name: "Dash Faculty 2",
      email: `test_dash_fac2_${suffix}@example.com`,
      password: "Password123!",
      role: "faculty",
      isVerified: true,
    },
    {
      name: "Dash Student 1",
      email: `test_dash_stu1_${suffix}@example.com`,
      password: "Password123!",
      role: "student",
      isVerified: true,
    },
  ]);

  createdUserIds.push(adminUser._id, faculty1._id, faculty2._id, student1._id);

  const [course1, course2] = await Course.create([
    {
      title: "Faculty 1 Course",
      courseCode: `F1C_${suffix}`,
      department: "CS",
      credits: 3,
      semester: "6",
      academicYear: "2026",
      isPublished: true,
      createdBy: faculty1._id,
    },
    {
      title: "Faculty 2 Course",
      courseCode: `F2C_${suffix}`,
      department: "IT",
      credits: 3,
      semester: "6",
      academicYear: "2026",
      isPublished: true,
      createdBy: faculty2._id,
    },
  ]);
  createdCourseIds.push(course1._id, course2._id);

  const enrollment1 = await Enrollment.create({
    course: course1._id,
    student: student1._id,
    progressPercent: 80,
  });
  createdEnrollmentIds.push(enrollment1._id);

  const adminToken = makeToken(adminUser._id);
  const fac1Token = makeToken(faculty1._id);
  const stu1Token = makeToken(student1._id);

  let passed = 0;
  const check = (name, fn) =>
    fn().then(() => {
      passed += 1;
      console.log(`PASS: ${name}`);
    });

  await check("1. Unauthenticated GET /api/dashboard/stats returns 401", async () => {
    const r = await request(baseUrl, "GET", "/api/dashboard/stats");
    assert.equal(r.status, 401);
  });

  await check("2. Admin stats match actual MongoDB counts", async () => {
    const [expectedUsers, expectedCourses, expectedEnrollments] =
      await Promise.all([
        User.countDocuments(),
        Course.countDocuments(),
        Enrollment.countDocuments(),
      ]);

    const r = await request(baseUrl, "GET", "/api/dashboard/stats", {
      token: adminToken,
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.role, "admin");
    assert.equal(r.data.data.stats.totalUsers, expectedUsers);
    assert.equal(r.data.data.stats.totalCourses, expectedCourses);
    assert.equal(r.data.data.stats.totalEnrollments, expectedEnrollments);
  });

  await check("3. Admin analytics returns monthlyTrends, roleDistribution, courseStats, and telemetry", async () => {
    const r = await request(baseUrl, "GET", "/api/dashboard/analytics", {
      token: adminToken,
    });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.data.data.monthlyTrends));
    assert.ok(r.data.data.monthlyTrends.length >= 1);
    assert.ok(Array.isArray(r.data.data.roleDistribution));
    assert.equal(r.data.data.roleDistribution.length, 3);
    assert.ok(typeof r.data.data.telemetry.verifiedUserRate === "number");
  });

  await check("4. Faculty stats & analytics are scoped strictly to own courses", async () => {
    const statsRes = await request(baseUrl, "GET", "/api/dashboard/stats", {
      token: fac1Token,
    });
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.data.role, "faculty");
    assert.equal(statsRes.data.data.stats.myCoursesCount, 1);
    assert.equal(statsRes.data.data.stats.totalStudentsEnrolled, 1);
    assert.equal(statsRes.data.data.stats.avgCourseProgress, 80);
    assert.equal(statsRes.data.data.stats.totalUsers, undefined);

    const anaRes = await request(baseUrl, "GET", "/api/dashboard/analytics", {
      token: fac1Token,
    });
    assert.equal(anaRes.status, 200);
    assert.equal(anaRes.data.data.roleDistribution, undefined);
    assert.ok(
      anaRes.data.data.courseStats.every(
        (c) => String(c._id) === String(course1._id)
      )
    );
  });

  await check("5. Student stats & analytics are scoped strictly to own enrollments", async () => {
    const statsRes = await request(baseUrl, "GET", "/api/dashboard/stats", {
      token: stu1Token,
    });
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.data.role, "student");
    assert.equal(statsRes.data.data.stats.enrolledCoursesCount, 1);
    assert.equal(statsRes.data.data.stats.avgProgress, 80);
    assert.equal(statsRes.data.data.stats.totalUsers, undefined);

    const anaRes = await request(baseUrl, "GET", "/api/dashboard/analytics", {
      token: stu1Token,
    });
    assert.equal(anaRes.status, 200);
    assert.equal(anaRes.data.data.courseStats.length, 1);
    assert.equal(anaRes.data.data.courseStats[0].avgProgress, 80);
  });

  await check("6. Date filters safely return empty arrays when no records match", async () => {
    const r = await request(
      baseUrl,
      "GET",
      "/api/dashboard/analytics?startDate=2010-01-01&endDate=2010-12-31",
      { token: adminToken }
    );
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.data.monthlyTrends, []);
    assert.deepEqual(r.data.data.courseStats, []);
  });

  await check("7. Dashboard values update immediately after DB changes", async () => {
    const before = await request(baseUrl, "GET", "/api/dashboard/stats", {
      token: adminToken,
    });
    const newEvt = await Event.create({
      title: `DashEvent_${suffix}`,
      eventType: "Seminar",
      organizer: "Tech Council",
      venue: "Auditorium",
      startDate: new Date(Date.now() + 86400000),
      createdBy: adminUser._id,
    });
    createdEventIds.push(newEvt._id);

    const after = await request(baseUrl, "GET", "/api/dashboard/stats", {
      token: adminToken,
    });
    assert.equal(
      after.data.data.stats.totalEvents,
      before.data.data.stats.totalEvents + 1
    );
  });

  console.log(`\nALL ${passed}/7 DASHBOARD & ANALYTICS TESTS PASSED!`);
} finally {
  if (createdEnrollmentIds.length > 0) {
    await Enrollment.deleteMany({ _id: { $in: createdEnrollmentIds } });
  }
  if (createdCourseIds.length > 0) {
    await Course.deleteMany({ _id: { $in: createdCourseIds } });
  }
  if (createdEventIds.length > 0) {
    await Event.deleteMany({ _id: { $in: createdEventIds } });
  }
  if (createdUserIds.length > 0) {
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
}
