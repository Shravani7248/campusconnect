import express from "express";
import {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent,
  registerForEvent,
  cancelRegistration,
  getMyRegistrations,
} from "../controllers/eventController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = express.Router();

// All event routes require authentication
router.use(protect);

// Static segment must be declared before "/:id" routes
router.get("/my-registrations", getMyRegistrations);

router.get("/", getEvents);
router.get("/:id", getEventById);
router.post("/", authorize("admin", "faculty"), createEvent);
router.put("/:id", authorize("admin", "faculty"), updateEvent);
router.delete("/:id", authorize("admin", "faculty"), deleteEvent);

router.post("/:id/register", registerForEvent);
router.delete("/:id/register", cancelRegistration);

export default router;
