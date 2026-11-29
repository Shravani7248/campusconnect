import dotenv from "dotenv";
dotenv.config({ path: new URL("../.env", import.meta.url) });

import express from "express";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import connectDB from "../config/db.js";
import User from "../models/User.js";
import Event from "../models/Event.js";
import EventRegistration from "../models/EventRegistration.js";
import eventRoutes from "../routes/eventRoutes.js";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";
import { getJwtSecret } from "../utils/generateToken.js";

const app = express();
app.use(express.json());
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

try {
  await connectDB();

  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const suffix = Date.now();
  const [adminUser, faculty1, faculty2, student1, student2] = await User.create([
    {
      name: "Test Admin",
      email: `test_evt_admin_${suffix}@example.com`,
      password: "Password123!",
      role: "admin",
      isVerified: true,
    },
    {
      name: "Test Faculty 1",
      email: `test_evt_fac1_${suffix}@example.com`,
      password: "Password123!",
      role: "faculty",
      isVerified: true,
    },
    {
      name: "Test Faculty 2",
      email: `test_evt_fac2_${suffix}@example.com`,
      password: "Password123!",
      role: "faculty",
      isVerified: true,
    },
    {
      name: "Test Student 1",
      email: `test_evt_stu1_${suffix}@example.com`,
      password: "Password123!",
      role: "student",
      isVerified: true,
    },
    {
      name: "Test Student 2",
      email: `test_evt_stu2_${suffix}@example.com`,
      password: "Password123!",
      role: "student",
      isVerified: true,
    },
  ]);

  createdUserIds.push(
    adminUser._id,
    faculty1._id,
    faculty2._id,
    student1._id,
    student2._id
  );

  const adminToken = makeToken(adminUser._id);
  const fac1Token = makeToken(faculty1._id);
  const fac2Token = makeToken(faculty2._id);
  const stu1Token = makeToken(student1._id);
  const stu2Token = makeToken(student2._id);

  let passed = 0;
  const check = (name, fn) =>
    fn().then(() => {
      passed += 1;
      console.log(`PASS: ${name}`);
    });

  await check("1. Unauthenticated GET /api/events returns 401", async () => {
    const r = await request(baseUrl, "GET", "/api/events");
    assert.equal(r.status, 401);
  });

  await check("2. Student cannot create event (403)", async () => {
    const r = await request(baseUrl, "POST", "/api/events", {
      token: stu1Token,
      body: {
        title: "Unauthorized Event",
        eventType: "Workshop",
        organizer: "Student",
        venue: "Hall A",
        startDate: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    assert.equal(r.status, 403);
  });

  await check("3. Invalid event payload returns 400", async () => {
    const start = new Date(Date.now() + 86400000).toISOString();
    const endBeforeStart = new Date(Date.now() + 3600000).toISOString();
    const r = await request(baseUrl, "POST", "/api/events", {
      token: fac1Token,
      body: {
        title: "Bad Dates Event",
        eventType: "Workshop",
        organizer: "CS Dept",
        venue: "Lab 1",
        startDate: start,
        endDate: endBeforeStart,
      },
    });
    assert.equal(r.status, 400);
  });

  let event1Id;
  await check("4. Faculty creates event with capacity=1 (201)", async () => {
    const r = await request(baseUrl, "POST", "/api/events", {
      token: fac1Token,
      body: {
        title: `UniqueAIWorkshop_${suffix}`,
        description: "Hands-on AI workshop",
        eventType: "Workshop",
        organizer: "CS Dept",
        venue: "Auditorium",
        startDate: new Date(Date.now() + 86400000).toISOString(),
        endDate: new Date(Date.now() + 90000000).toISOString(),
        registrationDeadline: new Date(Date.now() + 43200000).toISOString(),
        capacity: 1,
      },
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.success, true);
    event1Id = r.data.data._id;
    createdEventIds.push(event1Id);
  });

  await check("5. GET /api/events with search & type filter finds event", async () => {
    const r = await request(
      baseUrl,
      "GET",
      `/api/events?search=UniqueAIWorkshop_${suffix}&type=Workshop`,
      { token: stu1Token }
    );
    assert.equal(r.status, 200);
    assert.equal(r.data.data.length, 1);
    assert.equal(r.data.data[0]._id, event1Id);
    assert.ok(r.data.upcomingCount >= 1);
  });

  await check("6. Other faculty cannot update event (403)", async () => {
    const r = await request(baseUrl, "PUT", `/api/events/${event1Id}`, {
      token: fac2Token,
      body: { venue: "Hijacked Hall" },
    });
    assert.equal(r.status, 403);
  });

  await check("7. Owner faculty can update event (200)", async () => {
    const r = await request(baseUrl, "PUT", `/api/events/${event1Id}`, {
      token: fac1Token,
      body: { venue: "Main Auditorium" },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.data.venue, "Main Auditorium");
  });

  await check("8. Student1 registers for event (201)", async () => {
    const r = await request(baseUrl, "POST", `/api/events/${event1Id}/register`, {
      token: stu1Token,
    });
    assert.equal(r.status, 201);
  });

  await check("9. Duplicate registration returns 409", async () => {
    const r = await request(baseUrl, "POST", `/api/events/${event1Id}/register`, {
      token: stu1Token,
    });
    assert.equal(r.status, 409);
  });

  await check("10. Capacity enforcement blocks Student2 (400)", async () => {
    const r = await request(baseUrl, "POST", `/api/events/${event1Id}/register`, {
      token: stu2Token,
    });
    assert.equal(r.status, 400);
    assert.match(r.data.message, /capacity/i);
  });

  await check("11. GET /api/events/:id shows registrationCount=1 and isRegistered", async () => {
    const r = await request(baseUrl, "GET", `/api/events/${event1Id}`, {
      token: stu1Token,
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.data.registrationCount, 1);
    assert.equal(r.data.data.isRegistered, true);
  });

  await check("12. GET /api/events/my-registrations returns Student1's registration", async () => {
    const r = await request(baseUrl, "GET", "/api/events/my-registrations", {
      token: stu1Token,
    });
    assert.equal(r.status, 200);
    assert.ok(r.data.data.some((reg) => (reg.event?._id || reg.event) === event1Id));
  });

  await check("13. Student1 cancels registration (200) and Student2 can now register (201)", async () => {
    const cancelRes = await request(
      baseUrl,
      "DELETE",
      `/api/events/${event1Id}/register`,
      { token: stu1Token }
    );
    assert.equal(cancelRes.status, 200);

    const reg2Res = await request(
      baseUrl,
      "POST",
      `/api/events/${event1Id}/register`,
      { token: stu2Token }
    );
    assert.equal(reg2Res.status, 201);
  });

  let pastDeadlineEventId;
  await check("14. Registration deadline enforcement returns 400", async () => {
    const createRes = await request(baseUrl, "POST", "/api/events", {
      token: adminToken,
      body: {
        title: `ExpiredDeadline_${suffix}`,
        eventType: "Seminar",
        organizer: "Admin",
        venue: "Room 101",
        startDate: new Date(Date.now() + 86400000).toISOString(),
        registrationDeadline: new Date(Date.now() - 3600000).toISOString(),
      },
    });
    assert.equal(createRes.status, 201);
    pastDeadlineEventId = createRes.data.data._id;
    createdEventIds.push(pastDeadlineEventId);

    const regRes = await request(
      baseUrl,
      "POST",
      `/api/events/${pastDeadlineEventId}/register`,
      { token: stu1Token }
    );
    assert.equal(regRes.status, 400);
    assert.match(regRes.data.message, /deadline/i);
  });

  await check("15. Admin deletes event and cascades registrations (200)", async () => {
    const delRes = await request(baseUrl, "DELETE", `/api/events/${event1Id}`, {
      token: adminToken,
    });
    assert.equal(delRes.status, 200);
    const remainingRegs = await EventRegistration.countDocuments({ event: event1Id });
    assert.equal(remainingRegs, 0);
  });

  console.log(`\nALL ${passed}/15 EVENT API TESTS PASSED!`);
} finally {
  if (createdEventIds.length > 0) {
    await EventRegistration.deleteMany({ event: { $in: createdEventIds } });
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
