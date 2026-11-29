import express from "express";
import {
  getCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  getCourseLessons,
  createLesson,
  updateLesson,
  deleteLesson,
  enrollInCourse,
  getMyEnrollments,
  getCourseEnrollments,
  updateLessonProgress,
  updateCourseThumbnail,
  getCourseAdminStats,
} from "../controllers/courseController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";
import { uploadCourseThumbnail } from "../middleware/courseUploadMiddleware.js";

const router = express.Router();

router.use(protect);

router.get("/my-enrollments", authorize("student"), getMyEnrollments);
router.get("/admin/stats", authorize("admin"), getCourseAdminStats);
router.get("/", getCourses);
router.get("/:id/lessons", getCourseLessons);
router.post("/:id/enroll", authorize("student"), enrollInCourse);
router.post("/:id/lessons/:lessonId/progress", authorize("student"), updateLessonProgress);
router.get("/:id/enrollments", authorize("admin", "faculty"), getCourseEnrollments);
router.get("/:id", getCourseById);
router.post("/", authorize("admin", "faculty"), createCourse);
router.put("/:id", authorize("admin", "faculty"), updateCourse);
router.delete("/:id", authorize("admin", "faculty"), deleteCourse);
router.post("/:id/thumbnail", authorize("admin", "faculty"), uploadCourseThumbnail, updateCourseThumbnail);
router.post("/:id/lessons", authorize("admin", "faculty"), createLesson);
router.put("/:id/lessons/:lessonId", authorize("admin", "faculty"), updateLesson);
router.delete("/:id/lessons/:lessonId", authorize("admin", "faculty"), deleteLesson);

export default router;