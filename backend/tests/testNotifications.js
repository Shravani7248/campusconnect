import dotenv from "dotenv";
dotenv.config({ path: new URL("../.env", import.meta.url) });

import express from "express";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import Event from "../models/Event.js";
import EventRegistration from "../models/EventRegistration.js";
import notificationRoutes from "../routes/notificationRoutes.js";
import eventRoutes from "../routes/eventRoutes.js";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";
import { getJwtSecret } from "../utils/generateToken.js";

const app = express();
app.use(express.json());
app.use("/api/notifications", notificationRoutes);
app.use("/api/events", eventRoutes);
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
const createdEventIds = [];
const createdNotificationIds = [];

try {
  await connectDB();

  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const suffix = Date.now();
  const [user1, user2, faculty] = await User.create([
    {
      name: "Notif User 1",
      email: `test_notif_u1_${suffix}@example.com`,
      password: "Password123!",
      role: "student",
      isVerified: true,
    },
    {
      name: "Notif User 2",
      email: `test_notif_u2_${suffix}@example.com`,
      password: "Password123!",
      role: "student",
      isVerified: true,
    },
    {
      name: "Notif Faculty",
      email: `test_notif_fac_${suffix}@example.com`,
      password: "Password123!",
      role: "faculty",
      isVerified: true,
    },
  ]);

  createdUserIds.push(user1._id, user2._id, faculty._id);

  const u1Token = makeToken(user1._id);
  const u2Token = makeToken(user2._id);
  const facToken = makeToken(faculty._id);

  let passed = 0;
  const check = (name, fn) =>
    fn().then(() => {
      passed += 1;
      console.log(`PASS: ${name}`);
    });

  await check("1. Unauthenticated GET /api/notifications returns 401", async () => {
    const r = await request(baseUrl, "GET", "/api/notifications");
    assert.equal(r.status, 401);
  });

  await check("2. Event registration automatically generates a MongoDB notification", async () => {
    const evtRes = await request(baseUrl, "POST", "/api/events", {
      token: facToken,
      body: {
        title: `NotifTriggerEvent_${suffix}`,
        eventType: "Seminar",
        organizer: "CS Dept",
        venue: "Hall B",
        startDate: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    assert.equal(evtRes.status, 201);
    const eventId = evtRes.data.data._id;
    createdEventIds.push(eventId);

    const regRes = await request(baseUrl, "POST", `/api/events/${eventId}/register`, {
      token: u1Token,
    });
    assert.equal(regRes.status, 201);

    const listRes = await request(baseUrl, "GET", "/api/notifications", {
      token: u1Token,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.data.length, 1);
    assert.equal(listRes.data.data[0].type, "event");
    assert.equal(listRes.data.data[0].isRead, false);
    createdNotificationIds.push(listRes.data.data[0]._id);
  });

  // Seed additional notifications for pagination, filtering, and isolation tests
  const seeded = await Notification.create([
    {
      recipient: user1._id,
      title: "Course Enrollment",
      message: "Enrolled in Data Structures",
      type: "course",
      isRead: false,
    },
    {
      recipient: user1._id,
      title: "Placement Update",
      message: "Applied to Acme Corp",
      type: "placement",
      isRead: false,
    },
    {
      recipient: user2._id,
      title: "User 2 Private Alert",
      message: "Only for user 2",
      type: "system",
      isRead: false,
    },
  ]);
  for (const n of seeded) createdNotificationIds.push(n._id);

  await check("3. Users see only their own notifications & pagination works", async () => {
    const r = await request(baseUrl, "GET", "/api/notifications?page=1&limit=2", {
      token: u1Token,
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.data.length, 2);
    assert.equal(r.data.pagination.total, 3);
    assert.equal(r.data.pagination.pages, 2);
    assert.equal(r.data.unreadCount, 3);
    assert.ok(r.data.data.every((n) => n.recipient === String(user1._id)));
  });

  await check("4. Type filter returns only matching notifications", async () => {
    const r = await request(baseUrl, "GET", "/api/notifications?type=course", {
      token: u1Token,
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.data.length, 1);
    assert.equal(r.data.data[0].type, "course");
  });

  await check("5. Unread count endpoint is accurate", async () => {
    const r1 = await request(baseUrl, "GET", "/api/notifications/unread-count", {
      token: u1Token,
    });
    assert.equal(r1.status, 200);
    assert.equal(r1.data.unreadCount, 3);

    const r2 = await request(baseUrl, "GET", "/api/notifications/unread-count", {
      token: u2Token,
    });
    assert.equal(r2.status, 200);
    assert.equal(r2.data.unreadCount, 1);
  });

  await check("6. User2 cannot mark-read or delete User1's notification (403)", async () => {
    const u1NotifId = String(seeded[0]._id);
    const patchRes = await request(
      baseUrl,
      "PATCH",
      `/api/notifications/${u1NotifId}/read`,
      { token: u2Token }
    );
    assert.equal(patchRes.status, 403);

    const delRes = await request(
      baseUrl,
      "DELETE",
      `/api/notifications/${u1NotifId}`,
      { token: u2Token }
    );
    assert.equal(delRes.status, 403);
  });

  await check("7. Mark-read persists in MongoDB and updates unreadCount", async () => {
    const u1NotifId = String(seeded[0]._id);
    const patchRes = await request(
      baseUrl,
      "PATCH",
      `/api/notifications/${u1NotifId}/read`,
      { token: u1Token }
    );
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.data.isRead, true);
    assert.ok(patchRes.data.data.readAt);
    assert.equal(patchRes.data.unreadCount, 2);

    const dbDoc = await Notification.findById(u1NotifId);
    assert.equal(dbDoc.isRead, true);
  });

  await check("8. Delete persists in MongoDB", async () => {
    const u1NotifId = String(seeded[1]._id);
    const delRes = await request(
      baseUrl,
      "DELETE",
      `/api/notifications/${u1NotifId}`,
      { token: u1Token }
    );
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.unreadCount, 1);

    const dbDoc = await Notification.findById(u1NotifId);
    assert.equal(dbDoc, null);
  });

  await check("9. Read-all marks all User1 notifications read without affecting User2", async () => {
    const res = await request(baseUrl, "PATCH", "/api/notifications/read-all", {
      token: u1Token,
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.unreadCount, 0);

    const u2Count = await request(baseUrl, "GET", "/api/notifications/unread-count", {
      token: u2Token,
    });
    assert.equal(u2Count.data.unreadCount, 1);
  });

  await check("10. Clear-read deletes User1's read notifications only", async () => {
    const res = await request(baseUrl, "DELETE", "/api/notifications/clear-read", {
      token: u1Token,
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.deletedCount, 2);

    const listAfter = await request(baseUrl, "GET", "/api/notifications", {
      token: u1Token,
    });
    assert.equal(listAfter.data.data.length, 0);

    // User2's unread notification is untouched
    const u2List = await request(baseUrl, "GET", "/api/notifications", {
      token: u2Token,
    });
    assert.equal(u2List.data.data.length, 1);
  });

  console.log(`\nALL ${passed}/10 NOTIFICATION API TESTS PASSED!`);
} finally {
  if (createdNotificationIds.length > 0) {
    await Notification.deleteMany({ _id: { $in: createdNotificationIds } });
  }
  if (createdUserIds.length > 0) {
    await Notification.deleteMany({ recipient: { $in: createdUserIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  if (createdEventIds.length > 0) {
    await EventRegistration.deleteMany({ event: { $in: createdEventIds } });
    await Event.deleteMany({ _id: { $in: createdEventIds } });
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
}
