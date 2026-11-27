import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
import { validateResendConfig } from "./config/resend.js";
import { getJwtSecret } from "./utils/generateToken.js";
import { getOtpHmacSecret } from "./utils/generateOTP.js";
import { seedAdminUser } from "./utils/seedAdmin.js";

dotenv.config();

const isProduction = process.env.NODE_ENV === "production";

/**
 * Validate critical environment configuration on startup without exposing secret values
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

  if (errors.length > 0) {
    if (isProduction) {
      console.error("FATAL: Invalid or missing production environment configuration:");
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

// Configure reverse proxy trust for accurate rate-limiting IP detection in production
if (process.env.TRUST_PROXY === "true" || (isProduction && process.env.TRUST_PROXY !== "false")) {
  app.set("trust proxy", 1);
}

// Configure CORS origins
const devOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
];

const configuredOrigins = [
  process.env.CLIENT_URL,
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(",") : []),
]
  .map((o) => (o || "").trim().replace(/\/$/, ""))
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

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Root Diagnostic Route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "EduFlow / CampusConnect Backend API is running smoothly",
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/users", userRoutes);

// Error Handling Middleware
app.use(notFound);
app.use(errorHandler);

// Start Server after MongoDB connection succeeds
const PORT = process.env.PORT || 5000;

try {
  await connectDB();
  await seedAdminUser();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Backend server running on port ${PORT} (${isProduction ? "production" : "development"})`);
  });
} catch (error) {
  console.error("Failed to start backend server:", error.message);
  process.exit(1);
}
