import dotenv from "dotenv";
dotenv.config({ path: new URL("../.env", import.meta.url) });

import express from "express";
import cors from "cors";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import authRoutes from "../routes/authRoutes.js";
import userRoutes from "../routes/userRoutes.js";
import eventRoutes from "../routes/eventRoutes.js";
import notificationRoutes from "../routes/notificationRoutes.js";
import dashboardRoutes from "../routes/dashboardRoutes.js";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";
import {
  securityHeaders,
  sanitizeRequest,
} from "../middleware/securityMiddleware.js";
import { getJwtSecret } from "../utils/generateToken.js";

const app = express();
app.disable("x-powered-by");
app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origin === "http://localhost:5173") {
        return callback(null, true);
      }
      return callback(new Error("CORS policy: Origin not allowed"));
    },
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(sanitizeRequest);

app.post("/test-sanitize", (req, res) => {
  res.json({ body: req.body, query: req.query });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use(notFound);
app.use(errorHandler);

const makeToken = (userId) =>
  jwt.sign({ id: userId }, getJwtSecret(), { expiresIn: "1h" });

let server;
const createdUserIds = [];

try {
  await connectDB();

  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const suffix = Date.now();
  const student = await User.create({
    name: "Security Student",
    email: `test_sec_stu_${suffix}@example.com`,
    password: "Password123!",
    role: "student",
    isVerified: true,
  });
  createdUserIds.push(student._id);
  const stuToken = makeToken(student._id);

  let passed = 0;
  const check = (name, fn) =>
    fn().then(() => {
      passed += 1;
      console.log(`PASS: ${name}`);
    });

  await check("1. Security headers present and x-powered-by disabled", async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/stats`);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(res.headers.get("x-powered-by"), null);
  });

  await check("2. NoSQL operator injection ($gt, dotted keys) stripped from body & query", async () => {
    const res = await fetch(`${baseUrl}/test-sanitize?safe=1&$ne=admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: { $gt: "" },
        "nested.key": "bad",
        valid: "ok",
      }),
    });
    const data = await res.json();
    assert.equal(data.body.valid, "ok");
    assert.equal(data.body["nested.key"], undefined);
    assert.deepEqual(data.body.email, {});
    assert.equal(data.query.$ne, undefined);
    assert.equal(data.query.safe, "1");
  });

  await check("3. Unauthorized CORS origin rejected with 403", async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/stats`, {
      headers: { Origin: "https://evil.example.com" },
    });
    assert.equal(res.status, 403);
  });

  await check("4. Unauthenticated access returns 401 across protected endpoints", async () => {
    for (const path of [
      "/api/users",
      "/api/events",
      "/api/notifications",
      "/api/dashboard/stats",
    ]) {
      const res = await fetch(`${baseUrl}${path}`);
      assert.equal(res.status, 401, `Expected 401 for ${path}`);
    }
  });

  await check("5. Student role blocked with 403 on admin/faculty endpoints", async () => {
    const resUsers = await fetch(`${baseUrl}/api/users`, {
      headers: { Authorization: `Bearer ${stuToken}` },
    });
    assert.equal(resUsers.status, 403);

    const resEvents = await fetch(`${baseUrl}/api/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${stuToken}`,
      },
      body: JSON.stringify({ title: "Hack" }),
    });
    assert.equal(resEvents.status, 403);
  });

  await check("6. Login rate limiter enforces 429 after repeated attempts", async () => {
    let got429 = false;
    for (let i = 0; i < 25; i++) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: student.email,
          password: "WrongPassword!",
        }),
      });
      if (res.status === 429) {
        got429 = true;
        break;
      }
    }
    assert.equal(got429, true);
  });

  console.log(`\nALL ${passed}/6 SECURITY TESTS PASSED!`);
} finally {
  if (createdUserIds.length > 0) {
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
}
