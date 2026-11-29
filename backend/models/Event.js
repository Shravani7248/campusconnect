import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Event title is required"],
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    eventType: {
      type: String,
      required: [true, "Event type is required"],
      enum: [
        "Workshop",
        "Seminar",
        "Technical Fest",
        "Cultural Fest",
        "Hackathon",
        "Webinar",
        "Conference",
        "Sports",
        "Guest Lecture",
        "Other",
      ],
      default: "Workshop",
    },
    organizer: {
      type: String,
      required: [true, "Organizer is required"],
      trim: true,
    },
    venue: {
      type: String,
      required: [true, "Venue is required"],
      trim: true,
    },
    startDate: {
      type: Date,
      required: [true, "Start date is required"],
    },
    endDate: {
      type: Date,
      default: null,
    },
    registrationDeadline: {
      type: Date,
      default: null,
    },
    capacity: {
      type: Number,
      default: null,
      min: [1, "Capacity must be at least 1"],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["upcoming", "ongoing", "completed", "cancelled"],
      default: "upcoming",
    },
  },
  {
    timestamps: true,
  }
);

// Index for common query patterns
eventSchema.index({ status: 1, startDate: 1 });
eventSchema.index({ eventType: 1 });

const Event =
  mongoose.models.Event || mongoose.model("Event", eventSchema);

export default Event;
