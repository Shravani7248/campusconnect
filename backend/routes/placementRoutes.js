import express from "express";
import {
  getPlacements,
  getPlacementById,
  createPlacement,
  updatePlacement,
  deletePlacement,
  applyToPlacement,
  getMyApplications,
  getPlacementApplications,
} from "../controllers/placementController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

// Static segment must be declared before "/:id" routes.
router.get("/my-applications", authorize("student"), getMyApplications);

router.get("/", getPlacements);
router.get("/:id", getPlacementById);
router.post("/", authorize("admin", "faculty"), createPlacement);
router.put("/:id", authorize("admin", "faculty"), updatePlacement);
router.delete("/:id", authorize("admin", "faculty"), deletePlacement);

router.post("/:id/apply", authorize("student"), applyToPlacement);
router.get("/:id/applications", authorize("admin", "faculty"), getPlacementApplications);

export default router;