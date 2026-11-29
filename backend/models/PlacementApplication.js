import mongoose from "mongoose";

const placementApplicationSchema = new mongoose.Schema(
  {
    placement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Placement",
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["applied", "under_review", "shortlisted", "rejected", "accepted"],
      default: "applied",
    },
    resumeUrl: {
      type: String,
      default: "",
      trim: true,
    },
    appliedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// One application per student per placement.
placementApplicationSchema.index({ placement: 1, student: 1 }, { unique: true });

const PlacementApplication =
  mongoose.models.PlacementApplication ||
  mongoose.model("PlacementApplication", placementApplicationSchema);

export default PlacementApplication;