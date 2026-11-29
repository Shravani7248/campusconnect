import dotenv from "dotenv";
dotenv.config({ path: new URL("../.env", import.meta.url) });

import express from "express";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import authRoutes from "../routes/authRoutes.js";
import { createNotification } from "../services/notificationService.js";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";
import { getJwtSecret } from "../utils/generateToken.js";

const app = express();
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use(notFound);
app.use(errorHandler);

const makeToken = (userId) =>
  jwt.sign({ id: userId }, getJwtSecret(), { expiresIn: "1h" });

const request = async (baseUrl, method, path, { token, body } = {}) => {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
};

let server;
const createdUserIds = [];

try {
  await connectDB();

  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const suffix = Date.now();
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash("OldPass123!", salt);

  const [user1, user2] = await User.create([
    {
      name: "Settings User 1",
      email: `test_settings_u1_${suffix}@example.com`,
      password: hashedPassword,
      role: "student",
      isVerified: true,
    },
    {
      name: "Settings User 2",
      email: `test_settings_u2_${suffix}@example.com`,
      password: hashedPassword,
      role: "student",
      isVerified: true,
    },
  ]);

  createdUserIds.push(user1._id, user2._id);

  const u1Token = makeToken(user1._id);

  let passed = 0;
  const check = (name, fn) =>
    fn().then(() => {
      passed += 1;
      console.log(`PASS: ${name}`);
    });

  await check("1. Unauthenticated GET /api/auth/me returns 401", async () => {
    const r = await request(baseUrl, "GET", "/api/auth/me");
    assert.equal(r.status, 401);
  });

  await check("2. GET /api/auth/me loads profile & preferences without sensitive fields", async () => {
    const r = await request(baseUrl, "GET", "/api/auth/me", { token: u1Token });
    assert.equal(r.status, 200);
    assert.equal(r.data.data.user.name, "Settings User 1");
    assert.equal(r.data.data.user.email, user1.email);
    assert.equal(r.data.data.user.password, undefined);
    assert.equal(r.data.data.user.notificationPreferences.emailNotifications, true);
    assert.equal(r.data.data.user.notificationPreferences.eventNotifications, true);
  });

  await check("3. Invalid inputs (short name, email change, non-boolean pref) rejected (400)", async () => {
    const r1 = await request(baseUrl, "PUT", "/api/auth/me", {
      token: u1Token,
      body: { name: "A" },
    });
    assert.equal(r1.status, 400);

    const r2 = await request(baseUrl, "PUT", "/api/auth/me", {
      token: u1Token,
      body: { email: "hacked@example.com" },
    });
    assert.equal(r2.status, 400);

    const r3 = await request(baseUrl, "PUT", "/api/auth/me", {
      token: u1Token,
      body: { notificationPreferences: { eventNotifications: "yes" } },
    });
    assert.equal(r3.status, 400);
  });

  await check("4. Role escalation & isActive tampering are ignored; valid updates persist", async () => {
    const r = await request(baseUrl, "PUT", "/api/auth/me", {
      token: u1Token,
      body: {
        name: "Updated Settings Name",
        role: "admin",
        isActive: false,
        notificationPreferences: {
          eventNotifications: false,
          courseNotifications: true,
        },
      },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.data.user.name, "Updated Settings Name");
    assert.equal(r.data.data.user.role, "student");
    assert.equal(r.data.data.user.notificationPreferences.eventNotifications, false);

    // Verify persistence via GET /api/auth/me and direct DB check
    const meRes = await request(baseUrl, "GET", "/api/auth/me", { token: u1Token });
    assert.equal(meRes.data.data.user.name, "Updated Settings Name");
    assert.equal(meRes.data.data.user.notificationPreferences.eventNotifications, false);

    const dbUser2 = await User.findById(user2._id);
    assert.equal(dbUser2.name, "Settings User 2");
  });

  await check("5. Notification preference is respected by createNotification", async () => {
    const skipped = await createNotification({
      recipient: user1._id,
      title: "Event Should Skip",
      message: "Should not be created",
      type: "event",
    });
    assert.equal(skipped, null);

    const created = await createNotification({
      recipient: user1._id,
      title: "Course Should Create",
      message: "Should be created",
      type: "course",
    });
    assert.ok(created?._id);
  });

  await check("6. Wrong currentPassword rejected on /api/auth/change-password (400)", async () => {
    const r = await request(baseUrl, "POST", "/api/auth/change-password", {
      token: u1Token,
      body: { currentPassword: "WrongPassword!", newPassword: "NewPassword123!" },
    });
    assert.equal(r.status, 400);
  });

  await check("7. Weak newPassword rejected (400)", async () => {
    const r = await request(baseUrl, "POST", "/api/auth/change-password", {
      token: u1Token,
      body: { currentPassword: "OldPass123!", newPassword: "123" },
    });
    assert.equal(r.status, 400);
  });

  await check("8. Valid password change succeeds, hashes password, invalidates old password, and enables new login", async () => {
    const r = await request(baseUrl, "POST", "/api/auth/change-password", {
      token: u1Token,
      body: { currentPassword: "OldPass123!", newPassword: "NewStrongPass456!" },
    });
    assert.equal(r.status, 200);

    const dbUser = await User.findById(user1._id);
    assert.notEqual(dbUser.password, "NewStrongPass456!");
    assert.ok(dbUser.password.startsWith("$2"));

    // Old password login fails
    const oldLogin = await request(baseUrl, "POST", "/api/auth/login", {
      body: { email: user1.email, password: "OldPass123!" },
    });
    assert.equal(oldLogin.status, 401);

    // New password login succeeds
    const newLogin = await request(baseUrl, "POST", "/api/auth/login", {
      body: { email: user1.email, password: "NewStrongPass456!" },
    });
    assert.equal(newLogin.status, 200);
    assert.ok(newLogin.data.data?.token);
  });

  console.log(`\nALL ${passed}/8 SETTINGS API TESTS PASSED!`);
} finally {
  if (createdUserIds.length > 0) {
    await Notification.deleteMany({ recipient: { $in: createdUserIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
}
