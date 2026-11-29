import mongoose from "mongoose";
import Event from "../models/Event.js";
import EventRegistration from "../models/EventRegistration.js";
import { createNotification } from "../services/notificationService.js";

const isAdmin = (user) =>
  user?.role === "admin" || user?.role === "administrator";
const canManageEvents = (user) => isAdmin(user) || user?.role === "faculty";

/**
 * Validate event payload fields
 */
const validateEventPayload = (body, { partial = false } = {}) => {
  const errors = [];
  const data = {};

  const VALID_TYPES = [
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
  ];

  const VALID_STATUSES = ["upcoming", "ongoing", "completed", "cancelled"];

  // Required fields (only enforced on create)
  const required = ["title", "eventType", "organizer", "venue", "startDate"];
  if (!partial) {
    for (const field of required) {
      if (body[field] === undefined || String(body[field] ?? "").trim() === "") {
        errors.push(`${field} is required`);
      }
    }
  }

  // String fields
  for (const field of ["title", "organizer", "venue", "description"]) {
    if (body[field] !== undefined) {
      const v = String(body[field]).trim();
      if (!partial && required.includes(field) && !v) {
        errors.push(`${field} cannot be blank`);
      } else {
        data[field] = v;
      }
    }
  }

  // eventType
  if (body.eventType !== undefined) {
    const v = String(body.eventType).trim();
    if (!VALID_TYPES.includes(v)) {
      errors.push(
        `eventType must be one of: ${VALID_TYPES.join(", ")}`
      );
    } else {
      data.eventType = v;
    }
  }

  // status
  if (body.status !== undefined) {
    const v = String(body.status).trim();
    if (!VALID_STATUSES.includes(v)) {
      errors.push(
        `status must be one of: ${VALID_STATUSES.join(", ")}`
      );
    } else {
      data.status = v;
    }
  }

  // Date fields
  for (const field of ["startDate", "endDate", "registrationDeadline"]) {
    if (body[field] !== undefined) {
      if (!body[field]) {
        data[field] = null;
      } else {
        const date = new Date(body[field]);
        if (Number.isNaN(date.getTime())) {
          errors.push(`${field} must be a valid date`);
        } else {
          data[field] = date;
        }
      }
    }
  }

  // endDate must be after startDate
  if (data.startDate && data.endDate && data.endDate <= data.startDate) {
    errors.push("endDate must be after startDate");
  }

  // capacity
  if (body.capacity !== undefined) {
    if (body.capacity === "" || body.capacity === null) {
      data.capacity = null;
    } else {
      const cap = Number(body.capacity);
      if (!Number.isFinite(cap) || cap < 1) {
        errors.push("capacity must be a positive number");
      } else {
        data.capacity = Math.floor(cap);
      }
    }
  }

  return { valid: errors.length === 0, errors, data };
};

/**
 * @desc    List events with optional search and filters
 * @route   GET /api/events
 * @access  Private
 */
export const getEvents = async (req, res, next) => {
  try {
    const { search = "", type, status } = req.query;
    const query = {};

    if (search) {
      const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { title: { $regex: safe, $options: "i" } },
        { organizer: { $regex: safe, $options: "i" } },
        { venue: { $regex: safe, $options: "i" } },
        { description: { $regex: safe, $options: "i" } },
      ];
    }
    if (type) query.eventType = type;
    if (status) query.status = status;

    const events = await Event.find(query)
      .populate("createdBy", "name email")
      .sort({ startDate: -1 });

    const upcomingCount = await Event.countDocuments({ status: "upcoming" });

    res.status(200).json({
      success: true,
      message: "Events fetched successfully",
      data: events,
      count: events.length,
      upcomingCount,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single event by ID (includes registration count)
 * @route   GET /api/events/:id
 * @access  Private
 */
export const getEventById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid event ID format" });
    }

    const event = await Event.findById(id).populate("createdBy", "name email");
    if (!event) {
      return res
        .status(404)
        .json({ success: false, message: "Event not found" });
    }

    const registrationCount = await EventRegistration.countDocuments({
      event: id,
      status: "registered",
    });

    // Check if the requesting user is registered
    const userRegistration = await EventRegistration.findOne({
      event: id,
      user: req.user._id,
      status: "registered",
    });

    res.status(200).json({
      success: true,
      data: {
        ...event.toObject(),
        registrationCount,
        isRegistered: !!userRegistration,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new event
 * @route   POST /api/events
 * @access  Private (Admin/Faculty)
 */
export const createEvent = async (req, res, next) => {
  try {
    if (!canManageEvents(req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "Not authorized to manage events" });
    }

    const { valid, errors, data } = validateEventPayload(req.body);
    if (!valid) {
      return res
        .status(400)
        .json({ success: false, message: errors[0], errors });
    }

    const event = await Event.create({ ...data, createdBy: req.user._id });

    res.status(201).json({
      success: true,
      message: "Event created successfully",
      data: event,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update an event
 * @route   PUT /api/events/:id
 * @access  Private (Admin any; Faculty own)
 */
export const updateEvent = async (req, res, next) => {
  try {
    if (!canManageEvents(req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "Not authorized to manage events" });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid event ID format" });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res
        .status(404)
        .json({ success: false, message: "Event not found" });
    }

    if (
      !isAdmin(req.user) &&
      String(event.createdBy?._id || event.createdBy) !== String(req.user._id)
    ) {
      return res.status(403).json({
        success: false,
        message: "Faculty can only modify events they created",
      });
    }

    const { valid, errors, data } = validateEventPayload(req.body, {
      partial: true,
    });
    if (!valid) {
      return res
        .status(400)
        .json({ success: false, message: errors[0], errors });
    }

    // Cross-field validation with existing values
    const effectiveStart = data.startDate || event.startDate;
    const effectiveEnd =
      data.endDate !== undefined ? data.endDate : event.endDate;
    if (effectiveEnd && effectiveEnd <= effectiveStart) {
      return res
        .status(400)
        .json({ success: false, message: "endDate must be after startDate" });
    }

    Object.assign(event, data);
    const updated = await event.save();

    res.status(200).json({
      success: true,
      message: "Event updated successfully",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete an event and all its registrations
 * @route   DELETE /api/events/:id
 * @access  Private (Admin any; Faculty own)
 */
export const deleteEvent = async (req, res, next) => {
  try {
    if (!canManageEvents(req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "Not authorized to manage events" });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid event ID format" });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res
        .status(404)
        .json({ success: false, message: "Event not found" });
    }

    if (
      !isAdmin(req.user) &&
      String(event.createdBy?._id || event.createdBy) !== String(req.user._id)
    ) {
      return res.status(403).json({
        success: false,
        message: "Faculty can only delete events they created",
      });
    }

    await EventRegistration.deleteMany({ event: id });
    await event.deleteOne();

    res.status(200).json({
      success: true,
      message: "Event deleted successfully",
      data: { id },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Register the current user for an event
 * @route   POST /api/events/:id/register
 * @access  Private (any authenticated user)
 */
export const registerForEvent = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid event ID format" });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res
        .status(404)
        .json({ success: false, message: "Event not found" });
    }

    // Check event status
    if (event.status === "cancelled") {
      return res
        .status(400)
        .json({ success: false, message: "This event has been cancelled" });
    }
    if (event.status === "completed") {
      return res
        .status(400)
        .json({ success: false, message: "This event has already ended" });
    }

    // Check registration deadline
    if (event.registrationDeadline && new Date(event.registrationDeadline) < new Date()) {
      return res.status(400).json({
        success: false,
        message: "The registration deadline has passed",
      });
    }

    // Check for existing registration first
    const existing = await EventRegistration.findOne({
      event: id,
      user: req.user._id,
    });

    if (existing) {
      if (existing.status === "registered") {
        return res.status(409).json({
          success: false,
          message: "You are already registered for this event",
        });
      }
    }

    // Check capacity
    if (event.capacity) {
      const currentCount = await EventRegistration.countDocuments({
        event: id,
        status: "registered",
      });
      if (currentCount >= event.capacity) {
        return res.status(400).json({
          success: false,
          message: "This event has reached its maximum capacity",
        });
      }
    }

    if (existing) {
      // Re-activate a previously cancelled registration
      existing.status = "registered";
      existing.registeredAt = new Date();
      await existing.save();

      await createNotification({
        recipient: req.user._id,
        title: "Event Registration Confirmed",
        message: `You are registered for "${event.title}".`,
        type: "event",
        relatedEntity: { entityType: "Event", entityId: event._id },
      });

      return res.status(200).json({
        success: true,
        message: "Re-registered for event successfully",
        data: existing,
      });
    }

    const registration = await EventRegistration.create({
      event: id,
      user: req.user._id,
    });

    await createNotification({
      recipient: req.user._id,
      title: "Event Registration Confirmed",
      message: `You are registered for "${event.title}".`,
      type: "event",
      relatedEntity: { entityType: "Event", entityId: event._id },
    });

    res.status(201).json({
      success: true,
      message: "Registered for event successfully",
      data: registration,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You are already registered for this event",
      });
    }
    next(error);
  }
};

/**
 * @desc    Cancel event registration
 * @route   DELETE /api/events/:id/register
 * @access  Private
 */
export const cancelRegistration = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid event ID format" });
    }

    const registration = await EventRegistration.findOne({
      event: id,
      user: req.user._id,
      status: "registered",
    });

    if (!registration) {
      return res.status(404).json({
        success: false,
        message: "No active registration found for this event",
      });
    }

    registration.status = "cancelled";
    await registration.save();

    res.status(200).json({
      success: true,
      message: "Registration cancelled successfully",
      data: { eventId: id },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get the current user's event registrations
 * @route   GET /api/events/my-registrations
 * @access  Private
 */
export const getMyRegistrations = async (req, res, next) => {
  try {
    const registrations = await EventRegistration.find({
      user: req.user._id,
      status: "registered",
    })
      .populate(
        "event",
        "title eventType venue startDate endDate status organizer capacity"
      )
      .sort({ registeredAt: -1 });

    res.status(200).json({
      success: true,
      message: "My registrations fetched successfully",
      data: registrations,
    });
  } catch (error) {
    next(error);
  }
};
