import User from "../models/User.js";
import Student from "../models/Student.js";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import Placement from "../models/Placement.js";
import PlacementApplication from "../models/PlacementApplication.js";
import Event from "../models/Event.js";
import EventRegistration from "../models/EventRegistration.js";

const isAdmin = (user) =>
  user?.role === "admin" || user?.role === "administrator";
const isFaculty = (user) => user?.role === "faculty";

/**
 * Parse optional startDate/endDate or preset range query params into a MongoDB $match date filter.
 */
const buildDateFilter = (query = {}) => {
  const { startDate, endDate, range } = query;
  const filter = {};

  if (startDate || endDate) {
    if (startDate) {
      const s = new Date(startDate);
      if (!Number.isNaN(s.getTime())) filter.$gte = s;
    }
    if (endDate) {
      const e = new Date(endDate);
      if (!Number.isNaN(e.getTime())) {
        e.setHours(23, 59, 59, 999);
        filter.$lte = e;
      }
    }
  } else if (range && range !== "all") {
    const now = new Date();
    const daysMap = { "7d": 7, "30d": 30, "90d": 90, "6m": 180, "1y": 365 };
    const days = daysMap[range];
    if (days) {
      filter.$gte = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    }
  }

  return Object.keys(filter).length > 0 ? filter : null;
};

const monthKeyPipeline = (field = "$createdAt", match = {}) => [
  ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
  {
    $group: {
      _id: { $dateToString: { format: "%Y-%m", date: field } },
      count: { $sum: 1 },
    },
  },
  { $sort: { _id: 1 } },
];

const formatMonthLabel = (ym) => {
  if (!ym || !ym.includes("-")) return ym;
  const [y, m] = ym.split("-");
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
};

/**
 * @desc    Get role-scoped dashboard summary stats & recent activities
 * @route   GET /api/dashboard/stats
 * @access  Private
 */
export const getDashboardStats = async (req, res, next) => {
  try {
    const user = req.user;

    if (isAdmin(user)) {
      const [
        totalUsers,
        totalStudents,
        totalFaculty,
        totalAdmins,
        verifiedUsers,
        studentRecordsCount,
        totalCourses,
        publishedCourses,
        totalEnrollments,
        totalPlacements,
        openPlacements,
        totalPlacementApplications,
        totalEvents,
        upcomingEvents,
        totalEventRegistrations,
        studentDepts,
        courseDepts,
        recentEvents,
        recentPlacements,
        recentEnrollments,
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ role: "student" }),
        User.countDocuments({ role: "faculty" }),
        User.countDocuments({ role: { $in: ["admin", "administrator"] } }),
        User.countDocuments({ isVerified: true }),
        Student.countDocuments(),
        Course.countDocuments(),
        Course.countDocuments({ isPublished: true }),
        Enrollment.countDocuments(),
        Placement.countDocuments(),
        Placement.countDocuments({ applicationStatus: "open" }),
        PlacementApplication.countDocuments(),
        Event.countDocuments(),
        Event.countDocuments({ status: "upcoming" }),
        EventRegistration.countDocuments({ status: "registered" }),
        Student.distinct("department"),
        Course.distinct("department"),
        Event.find()
          .select("title eventType startDate venue status createdAt")
          .sort({ createdAt: -1 })
          .limit(3),
        Placement.find()
          .select("companyName role applicationStatus createdAt")
          .sort({ createdAt: -1 })
          .limit(3),
        Enrollment.find()
          .populate("course", "title courseCode")
          .populate("student", "name")
          .sort({ createdAt: -1 })
          .limit(3),
      ]);

      const departmentsCount = new Set(
        [...studentDepts, ...courseDepts].filter(Boolean)
      ).size;

      const recentActivities = [
        ...recentEvents.map((e) => ({
          id: `event-${e._id}`,
          type: "event",
          title: e.title,
          subtitle: `${e.eventType} • ${e.venue}`,
          createdAt: e.createdAt,
        })),
        ...recentPlacements.map((p) => ({
          id: `placement-${p._id}`,
          type: "placement",
          title: `${p.companyName} — ${p.role}`,
          subtitle: `Status: ${p.applicationStatus}`,
          createdAt: p.createdAt,
        })),
        ...recentEnrollments.map((en) => ({
          id: `enroll-${en._id}`,
          type: "course",
          title: `${en.student?.name || "Student"} enrolled in ${
            en.course?.title || "Course"
          }`,
          subtitle: en.course?.courseCode || "Enrollment",
          createdAt: en.createdAt,
        })),
      ]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 6);

      return res.status(200).json({
        success: true,
        role: "admin",
        data: {
          stats: {
            totalUsers,
            totalStudents,
            totalFaculty,
            totalAdmins,
            verifiedUsers,
            studentRecordsCount,
            departmentsCount,
            totalCourses,
            publishedCourses,
            totalEnrollments,
            totalPlacements,
            openPlacements,
            totalPlacementApplications,
            totalEvents,
            upcomingEvents,
            totalEventRegistrations,
          },
          recentActivities,
        },
      });
    }

    if (isFaculty(user)) {
      const myCourses = await Course.find({ createdBy: user._id }).select(
        "_id title courseCode isPublished status"
      );
      const myCourseIds = myCourses.map((c) => c._id);

      const [
        enrollmentsAgg,
        upcomingEventsCount,
        recentEnrollments,
        recentEvents,
      ] = await Promise.all([
        Enrollment.aggregate([
          { $match: { course: { $in: myCourseIds } } },
          {
            $group: {
              _id: null,
              totalEnrollments: { $sum: 1 },
              avgProgress: { $avg: "$progressPercent" },
            },
          },
        ]),
        Event.countDocuments({ status: "upcoming" }),
        Enrollment.find({ course: { $in: myCourseIds } })
          .populate("course", "title courseCode")
          .populate("student", "name")
          .sort({ createdAt: -1 })
          .limit(4),
        Event.find({ status: "upcoming" })
          .select("title eventType venue startDate createdAt")
          .sort({ startDate: 1 })
          .limit(3),
      ]);

      const totalStudentsEnrolled = enrollmentsAgg[0]?.totalEnrollments || 0;
      const avgCourseProgress = Math.round(
        enrollmentsAgg[0]?.avgProgress || 0
      );

      const recentActivities = [
        ...recentEnrollments.map((en) => ({
          id: `enroll-${en._id}`,
          type: "course",
          title: `${en.student?.name || "Student"} enrolled in ${
            en.course?.title || "Course"
          }`,
          subtitle: `Progress: ${en.progressPercent || 0}%`,
          createdAt: en.createdAt,
        })),
        ...recentEvents.map((e) => ({
          id: `event-${e._id}`,
          type: "event",
          title: e.title,
          subtitle: `${e.eventType} • ${e.venue}`,
          createdAt: e.createdAt,
        })),
      ]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 6);

      return res.status(200).json({
        success: true,
        role: "faculty",
        data: {
          stats: {
            myCoursesCount: myCourses.length,
            publishedCoursesCount: myCourses.filter((c) => c.isPublished).length,
            totalStudentsEnrolled,
            avgCourseProgress,
            upcomingEventsCount,
          },
          recentActivities,
        },
      });
    }

    // Student role
    const [
      myEnrollments,
      myApplicationsCount,
      myEventRegistrationsCount,
      upcomingEventsCount,
      recentEvents,
      openPlacementsCount,
    ] = await Promise.all([
      Enrollment.find({ student: user._id })
        .populate("course", "title courseCode department")
        .sort({ updatedAt: -1 }),
      PlacementApplication.countDocuments({ student: user._id }),
      EventRegistration.countDocuments({
        user: user._id,
        status: "registered",
      }),
      Event.countDocuments({ status: "upcoming" }),
      Event.find({ status: "upcoming" })
        .select("title eventType venue startDate createdAt")
        .sort({ startDate: 1 })
        .limit(4),
      Placement.countDocuments({ applicationStatus: "open" }),
    ]);

    const enrolledCoursesCount = myEnrollments.length;
    const avgProgress =
      enrolledCoursesCount > 0
        ? Math.round(
            myEnrollments.reduce((sum, e) => sum + (e.progressPercent || 0), 0) /
              enrolledCoursesCount
          )
        : 0;
    const completedLessonsCount = myEnrollments.reduce(
      (sum, e) => sum + (e.completedLessons?.length || 0),
      0
    );

    const recentActivities = [
      ...myEnrollments.slice(0, 3).map((en) => ({
        id: `enroll-${en._id}`,
        type: "course",
        title: `Enrolled in ${en.course?.title || "Course"}`,
        subtitle: `Progress: ${en.progressPercent || 0}%`,
        createdAt: en.createdAt,
      })),
      ...recentEvents.slice(0, 3).map((e) => ({
        id: `event-${e._id}`,
        type: "event",
        title: e.title,
        subtitle: `${e.eventType} • ${e.venue}`,
        createdAt: e.createdAt,
      })),
    ]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 6);

    return res.status(200).json({
      success: true,
      role: "student",
      data: {
        stats: {
          enrolledCoursesCount,
          avgProgress,
          completedLessonsCount,
          myApplicationsCount,
          myEventRegistrationsCount,
          upcomingEventsCount,
          openPlacementsCount,
        },
        recentActivities,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get role-scoped detailed analytics & aggregations
 * @route   GET /api/dashboard/analytics
 * @access  Private
 */
export const getDashboardAnalytics = async (req, res, next) => {
  try {
    const user = req.user;
    const dateFilter = buildDateFilter(req.query);
    const createdAtMatch = dateFilter ? { createdAt: dateFilter } : {};

    if (isAdmin(user)) {
      const [
        userMonthly,
        enrollmentMonthly,
        applicationMonthly,
        eventRegMonthly,
        departmentDist,
        roleBreakdown,
        courseStats,
        placementStatusBreakdown,
        eventTypeBreakdown,
        totalUsers,
        verifiedUsers,
        totalCourses,
        publishedCourses,
        totalPlacements,
        openPlacements,
        avgProgressAgg,
      ] = await Promise.all([
        User.aggregate(monthKeyPipeline("$createdAt", createdAtMatch)),
        Enrollment.aggregate(monthKeyPipeline("$createdAt", createdAtMatch)),
        PlacementApplication.aggregate(
          monthKeyPipeline("$createdAt", createdAtMatch)
        ),
        EventRegistration.aggregate(
          monthKeyPipeline("$createdAt", {
            ...createdAtMatch,
            status: "registered",
          })
        ),
        Student.aggregate([
          ...(Object.keys(createdAtMatch).length > 0
            ? [{ $match: createdAtMatch }]
            : []),
          { $group: { _id: "$department", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
        User.aggregate([
          { $group: { _id: "$role", count: { $sum: 1 } } },
        ]),
        Enrollment.aggregate([
          ...(Object.keys(createdAtMatch).length > 0
            ? [{ $match: createdAtMatch }]
            : []),
          {
            $group: {
              _id: "$course",
              enrollments: { $sum: 1 },
              avgProgress: { $avg: "$progressPercent" },
            },
          },
          { $sort: { enrollments: -1 } },
          { $limit: 8 },
          {
            $lookup: {
              from: "courses",
              localField: "_id",
              foreignField: "_id",
              as: "courseDoc",
            },
          },
          { $unwind: { path: "$courseDoc", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 1,
              title: { $ifNull: ["$courseDoc.title", "Untitled Course"] },
              courseCode: { $ifNull: ["$courseDoc.courseCode", "—"] },
              enrollments: 1,
              avgProgress: { $round: ["$avgProgress", 1] },
            },
          },
        ]),
        PlacementApplication.aggregate([
          ...(Object.keys(createdAtMatch).length > 0
            ? [{ $match: createdAtMatch }]
            : []),
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        Event.aggregate([
          ...(Object.keys(createdAtMatch).length > 0
            ? [{ $match: createdAtMatch }]
            : []),
          { $group: { _id: "$eventType", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
        User.countDocuments(),
        User.countDocuments({ isVerified: true }),
        Course.countDocuments(),
        Course.countDocuments({ isPublished: true }),
        Placement.countDocuments(),
        Placement.countDocuments({ applicationStatus: "open" }),
        Enrollment.aggregate([
          { $group: { _id: null, avg: { $avg: "$progressPercent" } } },
        ]),
      ]);

      // Merge monthly trends cleanly
      const monthKeys = Array.from(
        new Set([
          ...userMonthly.map((m) => m._id),
          ...enrollmentMonthly.map((m) => m._id),
          ...applicationMonthly.map((m) => m._id),
          ...eventRegMonthly.map((m) => m._id),
        ])
      ).sort();

      const toMap = (arr) =>
        Object.fromEntries(arr.map((item) => [item._id, item.count]));
      const uMap = toMap(userMonthly);
      const eMap = toMap(enrollmentMonthly);
      const aMap = toMap(applicationMonthly);
      const evMap = toMap(eventRegMonthly);

      const monthlyTrends = monthKeys.map((k) => ({
        monthKey: k,
        month: formatMonthLabel(k),
        users: uMap[k] || 0,
        enrollments: eMap[k] || 0,
        placements: aMap[k] || 0,
        events: evMap[k] || 0,
      }));

      const roleCounts = { student: 0, faculty: 0, admin: 0 };
      for (const r of roleBreakdown) {
        if (r._id === "admin" || r._id === "administrator") {
          roleCounts.admin += r.count;
        } else if (r._id === "faculty") {
          roleCounts.faculty += r.count;
        } else {
          roleCounts.student += r.count;
        }
      }

      const roleDistribution = [
        { name: "Students", value: roleCounts.student, color: "#2563eb" },
        { name: "Faculty", value: roleCounts.faculty, color: "#f59e0b" },
        { name: "Administrators", value: roleCounts.admin, color: "#ef4444" },
      ];

      const palette = [
        "#2563eb",
        "#38bdf8",
        "#a855f7",
        "#f59e0b",
        "#10b981",
        "#ec4899",
      ];
      const departmentDistribution = departmentDist.map((d, idx) => ({
        dept: d._id || "Unspecified",
        count: d.count,
        fill: palette[idx % palette.length],
      }));

      const telemetry = {
        verifiedUserRate:
          totalUsers > 0 ? Math.round((verifiedUsers / totalUsers) * 1000) / 10 : 0,
        publishedCourseRate:
          totalCourses > 0
            ? Math.round((publishedCourses / totalCourses) * 1000) / 10
            : 0,
        openPlacementRate:
          totalPlacements > 0
            ? Math.round((openPlacements / totalPlacements) * 1000) / 10
            : 0,
        avgCourseProgress: Math.round((avgProgressAgg[0]?.avg || 0) * 10) / 10,
      };

      return res.status(200).json({
        success: true,
        role: "admin",
        data: {
          monthlyTrends,
          departmentDistribution,
          roleDistribution,
          courseStats,
          placementStats: placementStatusBreakdown.map((p) => ({
            status: p._id || "applied",
            count: p.count,
          })),
          eventStats: eventTypeBreakdown.map((ev) => ({
            eventType: ev._id || "Other",
            count: ev.count,
          })),
          telemetry,
        },
      });
    }

    if (isFaculty(user)) {
      const myCourses = await Course.find({ createdBy: user._id }).select(
        "_id title courseCode isPublished"
      );
      const myCourseIds = myCourses.map((c) => c._id);

      const [enrollmentMonthly, courseStats, eventStats] = await Promise.all([
        Enrollment.aggregate(
          monthKeyPipeline("$createdAt", {
            ...createdAtMatch,
            course: { $in: myCourseIds },
          })
        ),
        Enrollment.aggregate([
          {
            $match: {
              ...createdAtMatch,
              course: { $in: myCourseIds },
            },
          },
          {
            $group: {
              _id: "$course",
              enrollments: { $sum: 1 },
              avgProgress: { $avg: "$progressPercent" },
            },
          },
          { $sort: { enrollments: -1 } },
          {
            $lookup: {
              from: "courses",
              localField: "_id",
              foreignField: "_id",
              as: "courseDoc",
            },
          },
          { $unwind: { path: "$courseDoc", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 1,
              title: { $ifNull: ["$courseDoc.title", "Untitled Course"] },
              courseCode: { $ifNull: ["$courseDoc.courseCode", "—"] },
              enrollments: 1,
              avgProgress: { $round: ["$avgProgress", 1] },
            },
          },
        ]),
        Event.aggregate([
          ...(Object.keys(createdAtMatch).length > 0
            ? [{ $match: createdAtMatch }]
            : []),
          { $group: { _id: "$eventType", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ]),
      ]);

      return res.status(200).json({
        success: true,
        role: "faculty",
        data: {
          monthlyTrends: enrollmentMonthly.map((m) => ({
            monthKey: m._id,
            month: formatMonthLabel(m._id),
            enrollments: m.count,
          })),
          courseStats,
          eventStats: eventStats.map((ev) => ({
            eventType: ev._id || "Other",
            count: ev.count,
          })),
        },
      });
    }

    // Student role
    const [
      myEnrollments,
      myPlacementStats,
      enrollmentMonthly,
      applicationMonthly,
      eventRegMonthly,
    ] = await Promise.all([
      Enrollment.find({ student: user._id, ...createdAtMatch })
        .populate("course", "title courseCode department")
        .sort({ updatedAt: -1 }),
      PlacementApplication.aggregate([
        { $match: { student: user._id, ...createdAtMatch } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Enrollment.aggregate(
        monthKeyPipeline("$createdAt", {
          student: user._id,
          ...createdAtMatch,
        })
      ),
      PlacementApplication.aggregate(
        monthKeyPipeline("$createdAt", {
          student: user._id,
          ...createdAtMatch,
        })
      ),
      EventRegistration.aggregate(
        monthKeyPipeline("$createdAt", {
          user: user._id,
          status: "registered",
          ...createdAtMatch,
        })
      ),
    ]);

    const monthKeys = Array.from(
      new Set([
        ...enrollmentMonthly.map((m) => m._id),
        ...applicationMonthly.map((m) => m._id),
        ...eventRegMonthly.map((m) => m._id),
      ])
    ).sort();

    const toMap = (arr) =>
      Object.fromEntries(arr.map((item) => [item._id, item.count]));
    const eMap = toMap(enrollmentMonthly);
    const aMap = toMap(applicationMonthly);
    const evMap = toMap(eventRegMonthly);

    return res.status(200).json({
      success: true,
      role: "student",
      data: {
        monthlyTrends: monthKeys.map((k) => ({
          monthKey: k,
          month: formatMonthLabel(k),
          enrollments: eMap[k] || 0,
          placements: aMap[k] || 0,
          events: evMap[k] || 0,
        })),
        courseStats: myEnrollments.map((en) => ({
          _id: en.course?._id || en._id,
          title: en.course?.title || "Course",
          courseCode: en.course?.courseCode || "—",
          avgProgress: en.progressPercent || 0,
          completedLessons: en.completedLessons?.length || 0,
        })),
        placementStats: myPlacementStats.map((p) => ({
          status: p._id || "applied",
          count: p.count,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};
