import mongoose from "mongoose";

const placementSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
    },
    role: {
      type: String,
      required: [true, "Job role is required"],
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    location: {
      type: String,
      default: "",
      trim: true,
    },
    package: {
      type: String,
      default: "",
      trim: true,
    },
    applicationDeadline: {
      type: Date,
      default: null,
    },
    eligibilityCriteria: {
      type: String,
      default: "",
      trim: true,
    },
    minimumCGPA: {
      type: Number,
      default: null,
      min: [0, "Minimum CGPA cannot be negative"],
      max: [10, "Minimum CGPA cannot exceed 10"],
    },
    eligibleDepartments: {
      type: [String],
      default: [],
    },
    requiredSkills: {
      type: [String],
      default: [],
    },
    applicationStatus: {
      type: String,
      enum: ["open", "closed"],
      default: "open",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const Placement =
  mongoose.models.Placement || mongoose.model("Placement", placementSchema);

export default Placement;