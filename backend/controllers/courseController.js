import mongoose from "mongoose";
import { Readable } from "stream";
import Course from "../models/Course.js";
import Lesson from "../models/Lesson.js";
import Enrollment from "../models/Enrollment.js";
import NotificationAttempt from "../models/NotificationAttempt.js";
import User from "../models/User.js";
import cloudinary, { configureCloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import {
  sendCourseEnrollmentConfirmation,
  sendInstructorEnrollmentNotification,
} from "../services/emailService.js";
import { createNotification } from "../services/notificationService.js";

const isAdmin = (user) => user?.role === "admin" || user?.role === "administrator";
const canManageCourses = (user) => isAdmin(user) || user?.role === "faculty";

/**
 * Validate and normalize a course payload.
 * Returns { valid, errors, data }.
 */
const validateCoursePayload = (body, { partial = false } = {}) => {
  const errors = [];
  const data = {};

  const requiredFields = ["title", "courseCode", "department", "credits", "semester", "academicYear"];
  if (!partial) {
    for (const field of requiredFields) {
      const value = body[field];
      if (value === undefined || value === null || String(value).trim() === "") {
        errors.push(`${field} is required`);
      }
    }
  }

  if (body.title !== undefined) {
    if (!String(body.title).trim()) errors.push("title cannot be blank");
    else data.title = String(body.title).trim();
  }

  if (body.description !== undefined) {
    data.description = String(body.description).trim();
  }

  if (body.courseCode !== undefined) {
    const code = String(body.courseCode).trim().toUpperCase();
    if (!code) errors.push("courseCode cannot be blank");
    else data.courseCode = code;
  }

  if (body.department !== undefined) {
    const dept = String(body.department).trim();
    if (!dept) errors.push("department cannot be blank");
    else data.department = dept;
  }

  if (body.instructor !== undefined) {
    data.instructor = String(body.instructor).trim();
  }

  if (body.credits !== undefined) {
    const credits = Number(body.credits);
    if (!Number.isFinite(credits) || credits < 1 || credits > 6) {
      errors.push("credits must be a number between 1 and 6");
    } else {
      data.credits = credits;
    }
  }

  if (body.semester !== undefined) {
    const semester = String(body.semester).trim();
    if (!semester) errors.push("semester cannot be blank");
    else data.semester = semester;
  }

  if (body.academicYear !== undefined) {
    const year = String(body.academicYear).trim();
    if (!year) errors.push("academicYear cannot be blank");
    else data.academicYear = year;
  }

  if (body.status !== undefined) {
    const status = String(body.status).trim();
    if (!["active", "draft", "archived"].includes(status)) {
      errors.push("status must be one of: active, draft, archived");
    } else {
      data.status = status;
    }

    if (body.isPublished !== undefined) {
      data.isPublished =
        typeof body.isPublished === "boolean"
          ? body.isPublished
          : String(body.isPublished).toLowerCase() === "true";
    }
  }

  return { valid: errors.length === 0, errors, data };
};

/**
 * @desc    List courses (search + filters)
 * @route   GET /api/courses
 * @access  Private
 */
export const getCourses = async (req, res, next) => {
  try {
    const { search = "", department, status, semester, page = "1", limit = "20" } = req.query;
    const query = {};

    if (req.user?.role === "student") {
      query.isPublished = true;
      query.status = "active";
    }

    if (search) {
      const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { title: { $regex: safe, $options: "i" } },
        { courseCode: { $regex: safe, $options: "i" } },
        { instructor: { $regex: safe, $options: "i" } },
      ];
    }
    if (department) query.department = department;
    if (status && req.user?.role !== "student") query.status = status;
    if (semester) query.semester = semester;

    const pageNumber = Math.max(1, Number.parseInt(page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
    const total = await Course.countDocuments(query);
    const courses = await Course.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNumber - 1) * pageSize)
      .limit(pageSize);

    res.status(200).json({
      success: true,
      message: "Courses fetched successfully",
      data: courses,
      count: total,
      pagination: {
        page: pageNumber,
        limit: pageSize,
        total,
        pages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single course
 * @route   GET /api/courses/:id
 * @access  Private
 */
export const getCourseById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid course ID format" });
    }

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }
    if (req.user?.role === "student" && (!course.isPublished || course.status !== "active")) {
      return res.status(404).json({ success: false, message: "Published course not found" });
    }

    res.status(200).json({ success: true, data: course });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create course
 * @route   POST /api/courses
 * @access  Private (Admin/Faculty)
 */
export const createCourse = async (req, res, next) => {
  try {
    if (!canManageCourses(req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage courses",
      });
    }

    const { valid, errors, data } = validateCoursePayload(req.body);
    if (!valid) {
      return res.status(400).json({ success: false, message: errors[0], errors });
    }

    const existing = await Course.findOne({ courseCode: data.courseCode });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: "A course with this course code already exists",
      });
    }

    const course = await Course.create({
      ...data,
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: "Course created successfully",
      data: course,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update course
 * @route   PUT /api/courses/:id
 * @access  Private (Admin any; Faculty own)
 */
export const updateCourse = async (req, res, next) => {
  try {
    if (!canManageCourses(req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage courses",
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid course ID format" });
    }

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }

    if (!isAdmin(req.user) && String(course.createdBy?._id || course.createdBy) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "Faculty can only modify courses they created",
      });
    }

    const { valid, errors, data } = validateCoursePayload(req.body, { partial: true });
    if (!valid) {
      return res.status(400).json({ success: false, message: errors[0], errors });
    }

    if (data.courseCode && data.courseCode !== course.courseCode) {
      const duplicate = await Course.findOne({
        courseCode: data.courseCode,
        _id: { $ne: course._id },
      });
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: "A course with this course code already exists",
        });
      }
    }

    Object.assign(course, data);
    const updated = await course.save();

    res.status(200).json({
      success: true,
      message: "Course updated successfully",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete course
 * @route   DELETE /api/courses/:id
 * @access  Private (Admin any; Faculty own)
 */
export const deleteCourse = async (req, res, next) => {
  try {
    if (!canManageCourses(req.user)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to manage courses",
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid course ID format" });
    }

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }

    if (!isAdmin(req.user) && String(course.createdBy?._id || course.createdBy) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: "Faculty can only delete courses they created",
      });
    }

    await Lesson.deleteMany({ course: course._id });
    await Enrollment.deleteMany({ course: course._id });
    await course.deleteOne();

    res.status(200).json({
      success: true,
      message: "Course deleted successfully",
      data: { id },
    });
  } catch (error) {
    next(error);
  }
};

export const updateCourseThumbnail = async (req, res, next) => {
  try {
    if (!canManageCourses(req.user)) {
      return res.status(403).json({ success: false, message: "You are not authorized to manage course thumbnails" });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: "A JPEG, PNG, or WebP thumbnail is required" });
    }
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Cloudinary is not configured. Add CLOUDINARY credentials to backend/.env.",
      });
    }

    const owned = await getOwnedCourse(req.params.id, req.user);
    if (owned.error) {
      return res.status(owned.status).json({ success: false, message: owned.error });
    }

    configureCloudinary();

    const uploadResult = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: "campusconnect/course-thumbnails",
          resource_type: "image",
          transformation: [{ width: 1280, height: 720, crop: "limit", quality: "auto" }],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      Readable.from(req.file.buffer).pipe(uploadStream);
    });

    if (owned.course.thumbnailPublicId) {
      await cloudinary.uploader.destroy(owned.course.thumbnailPublicId).catch(() => {});
    }

    owned.course.thumbnailUrl = uploadResult.secure_url;
    owned.course.thumbnailPublicId = uploadResult.public_id;
    await owned.course.save();

    res.status(200).json({
      success: true,
      message: "Course thumbnail uploaded successfully",
      data: owned.course,
    });
  } catch (error) {
    next(error);
  }
};

const getOwnedCourse = async (courseId, user) => {
  if (!mongoose.Types.ObjectId.isValid(courseId)) return { error: "Invalid course ID format", status: 400 };

  const course = await Course.findById(courseId);
  if (!course) return { error: "Course not found", status: 404 };

  if (!isAdmin(user) && String(course.createdBy?._id || course.createdBy) !== String(user._id)) {
    return { error: "You can only manage courses you created", status: 403 };
  }

  return { course };
};

export const getCourseLessons = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid course ID format" });
    }

    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }

    if (req.user.role === "student" && (!course.isPublished || course.status !== "active")) {
      return res.status(404).json({ success: false, message: "Published course not found" });
    }

    const lessons = await Lesson.find({ course: course._id }).sort({ order: 1, createdAt: 1 });
    res.status(200).json({ success: true, data: lessons, count: lessons.length });
  } catch (error) {
    next(error);
  }
};

export const createLesson = async (req, res, next) => {
  try {
    if (!canManageCourses(req.user)) {
      return res.status(403).json({ success: false, message: "You are not authorized to manage lessons" });
    }

    const owned = await getOwnedCourse(req.params.id, req.user);
    if (owned.error) {
      return res.status(owned.status).json({ success: false, message: owned.error });
    }

    const title = String(req.body.title || "").trim();
    const order = Number(req.body.order);
    if (!title) {
      return res.status(400).json({ success: false, message: "Lesson title is required" });
    }
    if (!Number.isInteger(order) || order < 1) {
      return res.status(400).json({ success: false, message: "Lesson order must be a positive integer" });
    }

    const existing = await Lesson.findOne({ course: owned.course._id, order });
    if (existing) {
      return res.status(409).json({ success: false, message: "A lesson already uses this order" });
    }

    const lesson = await Lesson.create({
      course: owned.course._id,
      title,
      description: String(req.body.description || "").trim(),
      contentUrl: String(req.body.contentUrl || "").trim(),
      durationMinutes: Math.max(0, Number(req.body.durationMinutes) || 0),
      order,
    });

    res.status(201).json({ success: true, message: "Lesson created successfully", data: lesson });
  } catch (error) {
    next(error);
  }
};

export const updateLesson = async (req, res, next) => {
  try {
    if (!canManageCourses(req.user)) {
      return res.status(403).json({ success: false, message: "You are not authorized to manage lessons" });
    }

    const owned = await getOwnedCourse(req.params.id, req.user);
    if (owned.error) {
      return res.status(owned.status).json({ success: false, message: owned.error });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.lessonId)) {
      return res.status(400).json({ success: false, message: "Invalid lesson ID format" });
    }

    const lesson = await Lesson.findOne({ _id: req.params.lessonId, course: owned.course._id });
    if (!lesson) {
      return res.status(404).json({ success: false, message: "Lesson not found" });
    }

    if (req.body.title !== undefined) {
      const title = String(req.body.title).trim();
      if (!title) return res.status(400).json({ success: false, message: "Lesson title cannot be blank" });
      lesson.title = title;
    }
    if (req.body.description !== undefined) lesson.description = String(req.body.description).trim();
    if (req.body.contentUrl !== undefined) lesson.contentUrl = String(req.body.contentUrl).trim();
    if (req.body.durationMinutes !== undefined) {
      const duration = Number(req.body.durationMinutes);
      if (!Number.isFinite(duration) || duration < 0) {
        return res.status(400).json({ success: false, message: "Duration cannot be negative" });
      }
      lesson.durationMinutes = duration;
    }
    if (req.body.order !== undefined) {
      const order = Number(req.body.order);
      if (!Number.isInteger(order) || order < 1) {
        return res.status(400).json({ success: false, message: "Lesson order must be a positive integer" });
      }
      const duplicate = await Lesson.findOne({
        course: owned.course._id,
        order,
        _id: { $ne: lesson._id },
      });
      if (duplicate) return res.status(409).json({ success: false, message: "A lesson already uses this order" });
      lesson.order = order;
    }

    await lesson.save();
    res.status(200).json({ success: true, message: "Lesson updated successfully", data: lesson });
  } catch (error) {
    next(error);
  }
};

export const deleteLesson = async (req, res, next) => {
  try {
    if (!canManageCourses(req.user)) {
      return res.status(403).json({ success: false, message: "You are not authorized to manage lessons" });
    }

    const owned = await getOwnedCourse(req.params.id, req.user);
    if (owned.error) {
      return res.status(owned.status).json({ success: false, message: owned.error });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.lessonId)) {
      return res.status(400).json({ success: false, message: "Invalid lesson ID format" });
    }

    const lesson = await Lesson.findOneAndDelete({ _id: req.params.lessonId, course: owned.course._id });
    if (!lesson) return res.status(404).json({ success: false, message: "Lesson not found" });

    await Enrollment.updateMany(
      { course: owned.course._id },
      { $pull: { completedLessons: lesson._id } }
    );

    res.status(200).json({ success: true, message: "Lesson deleted successfully", data: { id: lesson._id } });
  } catch (error) {
    next(error);
  }
};

export const enrollInCourse = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid course ID format" });
    }

    const course = await Course.findById(req.params.id);
    if (!course || !course.isPublished || course.status !== "active") {
      return res.status(404).json({ success: false, message: "Published course not found" });
    }

    const existing = await Enrollment.findOne({ course: course._id, student: req.user._id });
    if (existing) {
      return res.status(409).json({ success: false, message: "You are already enrolled in this course" });
    }

    const enrollment = await Enrollment.create({
      course: course._id,
      student: req.user._id,
      completedLessons: [],
      progressPercent: 0,
    });

    if (req.user.notificationPreferences?.emailNotifications !== false) {
      const studentResult = await sendCourseEnrollmentConfirmation({
        email: req.user.email,
        name: req.user.name,
        courseTitle: course.title,
        enrollmentId: enrollment._id,
      });
      await NotificationAttempt.create({
        type: "course_enrollment",
        recipient: req.user._id,
        referenceId: String(enrollment._id),
        status: studentResult.success ? "accepted" : "failed",
        providerMessageId: studentResult.messageId || "",
        errorCode: studentResult.code || "",
      });
    }

    if (course.createdBy) {
      const instructor = await User.findById(course.createdBy).select("name email notificationPreferences");
      if (instructor?.email && instructor.notificationPreferences?.emailNotifications !== false) {
        const instructorResult = await sendInstructorEnrollmentNotification({
          email: instructor.email,
          name: instructor.name,
          instructorName: instructor.name,
          studentName: req.user.name,
          courseTitle: course.title,
          enrollmentId: enrollment._id,
        });
        await NotificationAttempt.create({
          type: "course_enrollment",
          recipient: instructor._id,
          referenceId: `instructor-${String(enrollment._id)}`,
          status: instructorResult.success ? "accepted" : "failed",
          providerMessageId: instructorResult.messageId || "",
          errorCode: instructorResult.code || "",
        });
      }
      await createNotification({
        recipient: course.createdBy,
        title: "New Course Enrollment",
        message: `${req.user.name} enrolled in your course "${course.title}".`,
        type: "course",
        relatedEntity: { entityType: "Course", entityId: course._id },
      });
    }

    await createNotification({
      recipient: req.user._id,
      title: "Course Enrollment Confirmed",
      message: `You are now enrolled in "${course.title}".`,
      type: "course",
      relatedEntity: { entityType: "Course", entityId: course._id },
    });

    res.status(201).json({ success: true, message: "Enrolled successfully", data: enrollment });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: "You are already enrolled in this course" });
    }
    next(error);
  }
};

export const getMyEnrollments = async (req, res, next) => {
  try {
    const enrollments = await Enrollment.find({ student: req.user._id })
      .populate("course")
      .sort({ updatedAt: -1 });
    res.status(200).json({ success: true, data: enrollments, count: enrollments.length });
  } catch (error) {
    next(error);
  }
};

export const getCourseEnrollments = async (req, res, next) => {
  try {
    if (!canManageCourses(req.user)) {
      return res.status(403).json({ success: false, message: "You are not authorized to view enrollments" });
    }

    const owned = await getOwnedCourse(req.params.id, req.user);
    if (owned.error) {
      return res.status(owned.status).json({ success: false, message: owned.error });
    }

    const enrollments = await Enrollment.find({ course: owned.course._id })
      .populate("student", "name email role isVerified")
      .sort({ updatedAt: -1 });
    res.status(200).json({ success: true, data: enrollments, count: enrollments.length });
  } catch (error) {
    next(error);
  }
};

export const getCourseAdminStats = async (req, res, next) => {
  try {
    const [totalCourses, publishedCourses, draftCourses, totalEnrollments] = await Promise.all([
      Course.countDocuments(),
      Course.countDocuments({ isPublished: true, status: "active" }),
      Course.countDocuments({ isPublished: false }),
      Enrollment.countDocuments(),
    ]);

    const enrollmentByCourse = await Enrollment.aggregate([
      { $group: { _id: "$course", enrollments: { $sum: 1 } } },
      { $sort: { enrollments: -1 } },
      { $limit: 10 },
    ]);

    const courseIds = enrollmentByCourse.map((item) => item._id);
    const courses = await Course.find({ _id: { $in: courseIds } }).select("title courseCode");
    const courseMap = new Map(courses.map((course) => [String(course._id), course]));

    res.status(200).json({
      success: true,
      data: {
        totalCourses,
        publishedCourses,
        draftCourses,
        totalEnrollments,
        topCourses: enrollmentByCourse.map((item) => ({
          courseId: item._id,
          title: courseMap.get(String(item._id))?.title || "Unknown course",
          courseCode: courseMap.get(String(item._id))?.courseCode || "",
          enrollments: item.enrollments,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateLessonProgress = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id) ||
        !mongoose.Types.ObjectId.isValid(req.params.lessonId)) {
      return res.status(400).json({ success: false, message: "Invalid course or lesson ID format" });
    }

    const course = await Course.findById(req.params.id);
    if (!course || !course.isPublished || course.status !== "active") {
      return res.status(404).json({ success: false, message: "Published course not found" });
    }

    const lesson = await Lesson.findOne({ _id: req.params.lessonId, course: course._id });
    if (!lesson) return res.status(404).json({ success: false, message: "Lesson not found" });

    const enrollment = await Enrollment.findOne({ course: course._id, student: req.user._id });
    if (!enrollment) return res.status(404).json({ success: false, message: "You are not enrolled in this course" });

    if (!enrollment.completedLessons.some((id) => String(id) === String(lesson._id))) {
      enrollment.completedLessons.push(lesson._id);
    }

    const totalLessons = await Lesson.countDocuments({ course: course._id });
    const uniqueCompleted = new Set(enrollment.completedLessons.map((id) => String(id)));
    enrollment.progressPercent =
      totalLessons > 0 ? Math.round((uniqueCompleted.size / totalLessons) * 100) : 0;
    if (enrollment.progressPercent > 100) enrollment.progressPercent = 100;

    await enrollment.save();
    res.status(200).json({ success: true, message: "Lesson progress updated", data: enrollment });
  } catch (error) {
    next(error);
  }
};