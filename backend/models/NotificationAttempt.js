import mongoose from "mongoose";

const notificationAttemptSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["course_enrollment", "weekly_progress"],
      required: true,
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    referenceId: {
      type: String,
      default: "",
      trim: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["accepted", "failed", "skipped"],
      required: true,
    },
    providerMessageId: {
      type: String,
      default: "",
      trim: true,
    },
    errorCode: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true }
);

notificationAttemptSchema.index(
  { type: 1, recipient: 1, referenceId: 1 },
  { unique: false }
);

const NotificationAttempt =
  mongoose.models.NotificationAttempt ||
  mongoose.model("NotificationAttempt", notificationAttemptSchema);

export default NotificationAttempt;
