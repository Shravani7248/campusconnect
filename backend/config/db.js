import mongoose from "mongoose";

/**
 * Connect to MongoDB Atlas or local MongoDB instance.
 * Supports both MONGO_URI and Hostinger auto-injected MONGODB_URI.
 * Only falls back to MongoMemoryServer in non-production environments.
 */
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const isProduction = process.env.NODE_ENV === "production";
  const mongoUri = (process.env.MONGO_URI || process.env.MONGODB_URI)?.trim();

  if (isProduction && !mongoUri) {
    throw new Error("MONGO_URI (or MONGODB_URI) is required in production.");
  }

  const targetUri = mongoUri || "mongodb://127.0.0.1:27017/campusconnect";

  try {
    const options = {
      serverSelectionTimeoutMS: isProduction ? 10000 : 3000,
      connectTimeoutMS: isProduction ? 10000 : 3000,
    };

    const conn = await mongoose.connect(targetUri, options);

    console.log("MongoDB connected successfully");
    console.log(`Database Name: ${conn.connection.name}`);

    return conn;
  } catch (error) {
    if (isProduction) {
      console.error("Production MongoDB connection failed:", error.message);
      throw error;
    }

    console.warn("MongoDB connection failed for configured MONGO_URI:", error.message);
    console.log("Initializing local development in-memory MongoDB server (mongodb-memory-server)...");

    try {
      const { MongoMemoryServer } = await import("mongodb-memory-server");
      const mongoServer = await MongoMemoryServer.create();
      const memoryUri = mongoServer.getUri();

      const conn = await mongoose.connect(memoryUri, {
        dbName: "campusconnect",
      });

      console.log("In-memory MongoDB connected successfully (development only)");
      console.log(`Database Name: ${conn.connection.name}`);

      return conn;
    } catch (fallbackError) {
      console.error("In-memory MongoDB fallback also failed:", fallbackError.message);
      throw error;
    }
  }
};

export default connectDB;
