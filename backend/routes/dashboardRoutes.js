import express from "express";
import {
  getDashboardStats,
  getDashboardAnalytics,
} from "../controllers/dashboardController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.get("/stats", getDashboardStats);
router.get("/analytics", getDashboardAnalytics);

export default router;
