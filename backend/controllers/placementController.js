import mongoose from "mongoose";
import Placement from "../models/Placement.js";
import PlacementApplication from "../models/PlacementApplication.js";
import Student from "../models/Student.js";
import { createNotification } from "../services/notificationService.js";

const isAdmin = (user) => user?.role === "admin" || user?.role === "administrator";
const canManagePlacements = (user) => isAdmin(user) || user?.role === "faculty";

const toArray = (value) => {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    return value.split(",").map((v) => v.trim()).filter(Boolean);
  }
  return [];
};

const validatePlacementPayload = (body, { partial = false } = {}) => {
  const errors = [];
  const data = {};

  const required = ["companyName", "role"];
  if (!partial) {
    for (const field of required) {
      if (body[field] === undefined || String(body[field] ?? "").trim() === "") {
        errors.push(`${field} is required`);
      }
    }
  }

  if (body.companyName !== undefined) {
    const v = String(body.companyName).trim();
    if (!v) errors.push("companyName cannot be blank");
    else data.companyName = v;
  }

  if (body.role !== undefined) {
    const v = String(body.role).trim();
    if (!v) errors.push("role cannot be blank");
    else data.role = v;
  }

  if (body.description !== undefined) data.description = String(body.description).trim();
  if (body.location !== undefined) data.location = String(body.location).trim();
  if (body.package !== undefined) data.package = String(body.package).trim();
  if (body.eligibilityCriteria !== undefined) {
    data.eligibilityCriteria = String(body.eligibilityCriteria).trim();
  }

  if (body.applicationDeadline !== undefined) {
    if (!body.applicationDeadline) {
      data.applicationDeadline = null;
    } else {
      const date = new Date(body.applicationDeadline);
      if (Number.isNaN(date.getTime())) errors.push("applicationDeadline must be a valid date");
      else data.applicationDeadline = date;
    }
  }

  if (body.minimumCGPA !== undefined) {
    if (body.minimumCGPA === "" || body.minimumCGPA === null) {
      data.minimumCGPA = null;
    } else {
      const cgpa = Number(body.minimumCGPA);
      if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10) {
        errors.push("minimumCGPA must be between 0 and 10");
      } else {
        data.minimumCGPA = cgpa;
      }
    }
  }

  if (body.eligibleDepartments !== undefined) {
    data.eligibleDepartments = toArray(body.eligibleDepartments);
  }

  if (body.requiredSkills !== undefined) {
    data.requiredSkills = toArray(body.requiredSkills);
  }

  if (body.applicationStatus !== undefined) {
    const status = String(body.applicationStatus).trim();
    if (!["open", "closed"].includes(status)) {
      errors.push("applicationStatus must be open or closed");
    } else {
      data.applicationStatus = status;
    }
  }

  if (data.applicationStatus === "open" && data.applicationDeadline && data.applicationDeadline <= new Date()) {
    errors.push("applicationDeadline must be in the future when the drive is open");
  }

  return { valid: errors.length === 0, errors, data };
};

/**
 * @desc    List placement drives
 * @route   GET /api/placements
 * @access  Private
 */
export const getPlacements = async (req, res, next) => {
  try {
    const { search = "", status, location } = req.query;
    const query = {};

    if (search) {
      const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { companyName: { $regex: safe, $options: "i" } },
        { role: { $regex: safe, $options: "i" } },
        { location: { $regex: safe, $options: "i" } },
      ];
    }
    if (status) query.applicationStatus = status;
    if (location) query.location = { $regex: String(location), $options: "i" };

    const placements = await Placement.find(query).sort({ createdAt: -1 });
    const openDriveCount = await Placement.countDocuments({
      applicationStatus: "open",
      $or: [
        { applicationDeadline: null },
        { applicationDeadline: { $exists: false } },
        { applicationDeadline: { $gt: new Date() } },
      ],
    });

    res.status(200).json({
      success: true,
      message: "Placements fetched successfully",
      data: placements,
      count: placements.length,
      openCount: openDriveCount,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single placement
 * @route   GET /api/placements/:id
 * @access  Private
 */
export const getPlacementById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid placement ID format" });
    }

    const placement = await Placement.findById(id);
    if (!placement) {
      return res.status(404).json({ success: false, message: "Placement not found" });
    }

    res.status(200).json({ success: true, data: placement });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create placement drive
 * @route   POST /api/placements
 * @access  Private (Admin/Faculty)
 */
export const createPlacement = async (req, res, next) => {
  try {
    if (!canManagePlacements(req.user)) {
      return res.status(403).json({ success: false, message: "Not authorized to manage placements" });
    }

    const { valid, errors, data } = validatePlacementPayload(req.body);
    if (!valid) {
      return res.status(400).json({ success: false, message: errors[0], errors });
    }

    const placement = await Placement.create({ ...data, createdBy: req.user._id });

    res.status(201).json({
      success: true,
      message: "Placement drive created successfully",
      data: placement,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update placement drive
 * @route   PUT /api/placements/:id
 * @access  Private (Admin any; Faculty own)
 */
export const updatePlacement = async (req, res, next) => {
  try {
    if (!canManagePlacements(req.user)) {
      return res.status(403).json({ success: false, message: "Not authorized to manage placements" });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid placement ID format" });
    }

    const placement = await Placement.findById(id);
    if (!placement) {
      return res.status(404).json({ success: false, message: "Placement not found" });
    }

    if (!isAdmin(req.user) && String(placement.createdBy?._id || placement.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Faculty can only modify drives they created" });
    }

    const { valid, errors, data } = validatePlacementPayload(req.body, { partial: true });
    if (!valid) {
      return res.status(400).json({ success: false, message: errors[0], errors });
    }

    const effectiveStatus = data.applicationStatus || placement.applicationStatus;
    const effectiveDeadline = data.applicationDeadline !== undefined
      ? data.applicationDeadline
      : placement.applicationDeadline;
    if (effectiveStatus === "open" && effectiveDeadline && new Date(effectiveDeadline) <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "applicationDeadline must be in the future when the drive is open",
      });
    }

    Object.assign(placement, data);
    const updated = await placement.save();

    res.status(200).json({
      success: true,
      message: "Placement drive updated successfully",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete placement drive
 * @route   DELETE /api/placements/:id
 * @access  Private (Admin any; Faculty own)
 */
export const deletePlacement = async (req, res, next) => {
  try {
    if (!canManagePlacements(req.user)) {
      return res.status(403).json({ success: false, message: "Not authorized to manage placements" });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid placement ID format" });
    }

    const placement = await Placement.findById(id);
    if (!placement) {
      return res.status(404).json({ success: false, message: "Placement not found" });
    }

    if (!isAdmin(req.user) && String(placement.createdBy?._id || placement.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Faculty can only delete drives they created" });
    }

    await PlacementApplication.deleteMany({ placement: id });
    await placement.deleteOne();

    res.status(200).json({
      success: true,
      message: "Placement drive deleted successfully",
      data: { id },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Apply to a placement drive
 * @route   POST /api/placements/:id/apply
 * @access  Private (Student)
 */
export const applyToPlacement = async (req, res, next) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ success: false, message: "Only student accounts can apply" });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid placement ID format" });
    }

    const placement = await Placement.findById(id);
    if (!placement) {
      return res.status(404).json({ success: false, message: "Placement not found" });
    }

    if (placement.applicationStatus !== "open") {
      return res.status(400).json({ success: false, message: "Applications for this drive are closed" });
    }

    if (placement.applicationDeadline && new Date(placement.applicationDeadline) < new Date()) {
      return res.status(400).json({ success: false, message: "The application deadline has passed" });
    }

    const existing = await PlacementApplication.findOne({
      placement: placement._id,
      student: req.user._id,
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You have already applied to this drive",
      });
    }

    // Department eligibility, when the applicant has a matching student record.
    if (placement.eligibleDepartments?.length > 0) {
      const studentRecord = await Student.findOne({ email: req.user.email });
      if (
        studentRecord &&
        !placement.eligibleDepartments.includes(studentRecord.department)
      ) {
        return res.status(400).json({
          success: false,
          message: `This drive is not open to ${studentRecord.department} students`,
        });
      }
    }

    const application = await PlacementApplication.create({
      placement: placement._id,
      student: req.user._id,
      resumeUrl: String(req.body?.resumeUrl || "").trim(),
      status: "applied",
    });

    await createNotification({
      recipient: req.user._id,
      title: "Placement Application Submitted",
      message: `Your application for ${placement.role} at ${placement.companyName} has been submitted.`,
      type: "placement",
      relatedEntity: { entityType: "Placement", entityId: placement._id },
    });

    res.status(201).json({
      success: true,
      message: "Application submitted successfully",
      data: application,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You have already applied to this drive",
      });
    }
    next(error);
  }
};

/**
 * @desc    List the current user's placement applications
 * @route   GET /api/placements/my-applications
 * @access  Private (Student)
 */
export const getMyApplications = async (req, res, next) => {
  try {
    const applications = await PlacementApplication.find({ student: req.user._id })
      .populate("placement", "companyName role package location applicationDeadline applicationStatus")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      message: "My applications fetched successfully",
      data: applications,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    List applications for a placement drive
 * @route   GET /api/placements/:id/applications
 * @access  Private (Admin/Faculty owner)
 */
export const getPlacementApplications = async (req, res, next) => {
  try {
    if (!canManagePlacements(req.user)) {
      return res.status(403).json({ success: false, message: "Not authorized to view applications" });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid placement ID format" });
    }

    const placement = await Placement.findById(id);
    if (!placement) {
      return res.status(404).json({ success: false, message: "Placement not found" });
    }

    if (!isAdmin(req.user) && String(placement.createdBy?._id || placement.createdBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to view these applications" });
    }

    const applications = await PlacementApplication.find({ placement: id })
      .populate("student", "name email role")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      message: "Applications fetched successfully",
      data: applications,
      count: applications.length,
    });
  } catch (error) {
    next(error);
  }
};