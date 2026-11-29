
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import placementRoutes from "./routes/placementRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import userRoutes from "./routes/userRoutes.js";

import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
import {
  securityHeaders,
  sanitizeRequest,
} from "./middleware/securityMiddleware.js";

import { validateResendConfig } from "./config/resend.js";
import { getJwtSecret } from "./utils/generateToken.js";
import { getOtpHmacSecret } from "./utils/generateOTP.js";
import { seedAdminUser } from "./utils/seedAdmin.js";
import { startWeeklyProgressJob } from "./config/weeklyProgressScheduler.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === "production";

/**
 * Validate critical environment configuration
 * without exposing secret values.
 */
const validateStartupEnvironment = () => {
  const errors = [];

  try {
    getJwtSecret();
  } catch (err) {
    errors.push(err.message);
  }

  try {
    getOtpHmacSecret();
  } catch (err) {
    errors.push(err.message);
  }

  const resendCheck = validateResendConfig();

  if (!resendCheck.valid) {
    errors.push(...resendCheck.errors);
  }

  if (isProduction && !process.env.MONGO_URI?.trim()) {
    errors.push("MONGO_URI is required in production.");
  }

  if (isProduction && !process.env.CLIENT_URL?.trim()) {
    errors.push("CLIENT_URL is required in production.");
  }

  // Validate Google OAuth configuration when enabled.
  if (isProduction && process.env.GOOGLE_CLIENT_ID?.trim()) {
    if (!process.env.GOOGLE_CLIENT_SECRET?.trim()) {
      errors.push(
        "GOOGLE_CLIENT_SECRET is required when Google OAuth is enabled."
      );
    }

    if (!process.env.GOOGLE_CALLBACK_URL?.trim()) {
      errors.push(
        "GOOGLE_CALLBACK_URL is required when Google OAuth is enabled."
      );
    }
  }

  if (errors.length > 0) {
    if (isProduction) {
      console.error(
        "FATAL: Invalid or missing production environment configuration:"
      );

      for (const msg of errors) {
        console.error(`  - ${msg}`);
      }

      process.exit(1);
    } else {
      console.warn("Environment configuration warnings (development mode):");

      for (const msg of errors) {
        console.warn(`  - ${msg}`);
      }
    }
  }
};

validateStartupEnvironment();

const app = express();

app.disable("x-powered-by");

app.use(securityHeaders);

// Configure reverse proxy trust.
if (
  process.env.TRUST_PROXY === "true" ||
  (isProduction && process.env.TRUST_PROXY !== "false")
) {
  app.set("trust proxy", 1);
}

// Configure CORS origins.
const devOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
];

const configuredOrigins = [
  process.env.CLIENT_URL,
  ...(process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(",")
    : []),
]
  .map((origin) => (origin || "").trim().replace(/\/$/, ""))
  .filter(Boolean);

const allowedOrigins = isProduction
  ? Array.from(new Set(configuredOrigins))
  : Array.from(new Set([...devOrigins, ...configuredOrigins]));

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);

      const cleanOrigin = origin.replace(/\/$/, "");

      if (allowedOrigins.includes(cleanOrigin)) {
        return callback(null, true);
      }

      if (!isProduction) {
        return callback(null, true);
      }

      return callback(new Error("CORS policy: Origin not allowed"));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(sanitizeRequest);

// Backend health check.
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "CampusConnect Backend API is running smoothly",
    timestamp: new Date().toISOString(),
  });
});

// API routes.
app.use("/api/auth", authRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/placements", placementRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/users", userRoutes);

// Serve React + Vite production frontend.
const frontendDistPath = path.resolve(__dirname, "../dist");

app.use(express.static(frontendDistPath));

// React Router fallback.
// API requests must never receive the React HTML page.
app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api/")) {
    return next();
  }

  res.sendFile(
    path.join(frontendDistPath, "index.html"),
    (err) => {
      if (err) next(err);
    }
  );
});

// Error handling middleware.
app.use(notFound);
app.use(errorHandler);

// Start server after MongoDB connection succeeds.
const PORT = process.env.PORT || 5000;

try {
  await connectDB();

  await seedAdminUser();

  startWeeklyProgressJob();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `CampusConnect server running on port ${PORT} (${isProduction ? "production" : "development"})`
    );

    console.log(`Frontend directory: ${frontendDistPath}`);
  });
} catch (error) {
  console.error("Failed to start server:", error.message);
  process.exit(1);
}
