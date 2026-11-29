import { useEffect, useState } from "react";
import { ArrowLeft, GraduationCap, Plus, Search, X, UserCheck, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import {
  fetchCourses,
  createCourse,
  updateCourse,
  deleteCourse,
  clearCourseError,
  clearCourseSuccess,
  fetchCourseLessons,
  enrollInCourse,
  fetchMyEnrollments,
  updateLessonProgress,
  uploadCourseThumbnail,
  createCourseLesson,
  updateCourseLesson,
  deleteCourseLesson,
} from "../redux/slices/courseSlice";

const DEPARTMENTS = [
  "Computer Engineering",
  "Information Technology",
  "Electronics & Telecommunication",
  "Electrical Engineering",
  "Mechanical Engineering",
];

const SEMESTERS = ["Semester 1", "Semester 2", "Semester 3", "Semester 4", "Semester 5", "Semester 6", "Semester 7", "Semester 8"];
const ACADEMIC_YEARS = ["First Year", "Second Year", "Third Year", "Final Year"];
const STATUSES = ["active", "draft", "archived"];

const emptyCourse = {
  courseCode: "",
  title: "",
  department: DEPARTMENTS[0],
  semester: SEMESTERS[0],
  academicYear: ACADEMIC_YEARS[0],
  credits: 4,
  instructor: "",
  description: "",
  status: "active",
  isPublished: false,
};

function Academics() {
  const dispatch = useDispatch();
  const {
    list: courses,
    myEnrollments,
    lessons,
    loading,
    error,
    successMessage,
  } = useSelector((state) => state.courses);

  const { user: reduxUser } = useSelector((state) => state.auth);
  let user = reduxUser;
  if (!user) {
    try {
      const stored = localStorage.getItem("campusconnect_user");
      user = stored ? JSON.parse(stored) : null;
    } catch {
      user = null;
    }
  }

  const role = (user?.role || "student").toLowerCase();
  const canManage = role === "admin" || role === "administrator" || role === "faculty";

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyCourse);
  const [formError, setFormError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [learningCourse, setLearningCourse] = useState(null);
  const [lessonManagerCourse, setLessonManagerCourse] = useState(null);
  const [editingLessonId, setEditingLessonId] = useState(null);
  const [lessonForm, setLessonForm] = useState({
    title: "",
    description: "",
    contentUrl: "",
    durationMinutes: 0,
    order: 1,
  });

  useEffect(() => {
    dispatch(fetchCourses());
    if (role === "student") dispatch(fetchMyEnrollments());
  }, [dispatch, role]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearCourseError());
    }
  }, [error, dispatch]);

  useEffect(() => {
    if (successMessage) {
      toast.success(successMessage);
      dispatch(clearCourseSuccess());
    }
  }, [successMessage, dispatch]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyCourse);
    setFormError("");
    setThumbnailFile(null);
    setShowForm(true);
  };

  const openEdit = (course) => {
    setEditingId(course._id);
    setForm({
      courseCode: course.courseCode || "",
      title: course.title || "",
      department: course.department || DEPARTMENTS[0],
      semester: course.semester || SEMESTERS[0],
      academicYear: course.academicYear || ACADEMIC_YEARS[0],
      credits: course.credits ?? 4,
      instructor: course.instructor || "",
      description: course.description || "",
      status: course.status || "active",
      isPublished: course.isPublished === true,
    });
    setFormError("");
    setThumbnailFile(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormError("");
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const result = editingId
      ? await dispatch(updateCourse({ id: editingId, courseData: form }))
      : await dispatch(createCourse(form));

    const action = editingId ? updateCourse : createCourse;
    if (action.fulfilled.match(result)) {
      const savedCourse = result.payload;
      if (thumbnailFile && savedCourse?._id) {
        await dispatch(uploadCourseThumbnail({
          courseId: savedCourse._id,
          file: thumbnailFile,
        }));
      }
      closeForm();
    } else {
      setFormError(result.payload || "Failed to save course.");
    }
  };

  const handleDelete = (course) => {
    const confirmed = window.confirm(
      `Delete course "${course.courseCode} — ${course.title}"? This cannot be undone.`
    );
    if (!confirmed) return;
    dispatch(deleteCourse(course._id));
  };

  const openLearning = async (course) => {
    setLearningCourse(course);
    await dispatch(fetchCourseLessons(course._id));
  };

  const handleEnroll = (courseId) => {
    dispatch(enrollInCourse(courseId));
  };

  const openLessonManager = async (course) => {
    setLessonManagerCourse(course);
    setEditingLessonId(null);
    setLessonForm({ title: "", description: "", contentUrl: "", durationMinutes: 0, order: 1 });
    await dispatch(fetchCourseLessons(course._id));
  };

  const editLesson = (lesson) => {
    setEditingLessonId(lesson._id);
    setLessonForm({
      title: lesson.title || "",
      description: lesson.description || "",
      contentUrl: lesson.contentUrl || "",
      durationMinutes: lesson.durationMinutes || 0,
      order: lesson.order || 1,
    });
  };

  const handleLessonSubmit = async (event) => {
    event.preventDefault();
    if (!lessonManagerCourse) return;
    const payload = {
      title: lessonForm.title,
      description: lessonForm.description,
      contentUrl: lessonForm.contentUrl,
      durationMinutes: Number(lessonForm.durationMinutes) || 0,
      order: Number(lessonForm.order) || 1,
    };
    if (editingLessonId) {
      await dispatch(updateCourseLesson({
        courseId: lessonManagerCourse._id,
        lessonId: editingLessonId,
        lesson: payload,
      }));
    } else {
      await dispatch(createCourseLesson({
        courseId: lessonManagerCourse._id,
        lesson: payload,
      }));
    }
    setEditingLessonId(null);
    setLessonForm({ title: "", description: "", contentUrl: "", durationMinutes: 0, order: 1 });
  };

  const filtered = courses.filter((c) => {
    const matchesSearch = `${c.courseCode} ${c.title} ${c.department} ${c.instructor}`
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesStatus = !statusFilter || c.status === statusFilter;
    const matchesDept = !deptFilter || c.department === deptFilter;
    return matchesSearch && matchesStatus && matchesDept;
  });

  return (
    <div className="dashboard-content">
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "24px" }}>
          <Link to="/dashboard" className="secondary-hero-btn" style={{ padding: "8px 16px", fontSize: "14px" }}>
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>

          {canManage && (
            <button className="add-student-btn" onClick={openCreate}>
              <Plus size={18} />
              Add Course
            </button>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "32px", background: "#ffffff", padding: "28px", borderRadius: "16px", border: "1px solid #e2e8f0" }}>
          <div>
            <span className="dashboard-badge">ACADEMIC MANAGEMENT</span>
            <h1 style={{ fontSize: "28px", fontWeight: "800", color: "#0f172a", marginTop: "4px" }}>Course &amp; Subject Roster</h1>
            <p style={{ color: "#64748b", fontSize: "15px", marginTop: "4px" }}>
              Explore academic curriculum, assigned faculty, credit allocations, and course schedules.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "14px", background: "#f8fafc", padding: "16px 24px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
            <GraduationCap size={28} className="text-purple-600" />
            <div>
              <strong style={{ display: "block", fontSize: "22px", color: "#0f172a", lineHeight: "1" }}>{courses.length}</strong>
              <span style={{ fontSize: "12px", color: "#64748b", fontWeight: "600" }}>Active Courses</span>
            </div>
          </div>
        </div>

        {error && (
          <div style={{ padding: "12px 16px", backgroundColor: "#fef2f2", border: "1px solid #fca5a5", borderRadius: "10px", color: "#dc2626", fontSize: "14px", marginBottom: "20px" }}>
            {error}
          </div>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "24px" }}>
          <div className="dashboard-search" style={{ flex: "1 1 260px", padding: "10px 18px" }}>
            <Search size={18} />
            <input
              type="text"
              placeholder="Search course code, title, faculty..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: "10px 14px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "14px" }}
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
            ))}
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            style={{ padding: "10px 14px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "14px" }}
          >
            <option value="">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        {loading && courses.length === 0 ? (
          <div className="dashboard-panel" style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            Loading courses...
          </div>
        ) : filtered.length === 0 ? (
          <div className="dashboard-panel" style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            {courses.length === 0 ? "No courses yet. Add your first course to get started." : "No courses match your filters."}
          </div>
        ) : (
          <div className="cards-grid">
            {filtered.map((c) => (
              <div key={c._id} className="feature-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                <div>
                  {c.thumbnailUrl && (
                    <img
                      src={c.thumbnailUrl}
                      alt={`${c.title} thumbnail`}
                      style={{ width: "100%", height: "150px", objectFit: "cover", borderRadius: "10px", marginBottom: "12px" }}
                    />
                  )}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                    <code style={{ background: "#eff6ff", color: "#1d4ed8", padding: "4px 8px", borderRadius: "6px", fontWeight: "700", fontSize: "12px" }}>{c.courseCode}</code>
                    <span style={{ fontSize: "12px", color: "#64748b", fontWeight: "600" }}>{c.credits} Credits</span>
                  </div>

                  <h3 style={{ fontSize: "18px", fontWeight: "700", color: "#0f172a", marginBottom: "8px" }}>{c.title}</h3>
                  <p style={{ fontSize: "13px", color: "#64748b", marginBottom: "8px" }}>
                    {c.department} • {c.semester} • {c.academicYear}
                  </p>
                  {c.description && (
                    <p style={{ fontSize: "13px", color: "#475569", marginBottom: "12px" }}>{c.description}</p>
                  )}
                  <span
                    style={{
                      display: "inline-block",
                      fontSize: "11px",
                      fontWeight: "700",
                      padding: "2px 8px",
                      borderRadius: "9999px",
                      background: c.status === "active" ? "#ecfdf5" : c.status === "draft" ? "#fef3c7" : "#f1f5f9",
                      color: c.status === "active" ? "#047857" : c.status === "draft" ? "#92400e" : "#475569",
                    }}
                  >
                    {String(c.status || "active").toUpperCase()}
                  </span>
                </div>

                <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#334155" }}>
                    <UserCheck size={16} className="text-emerald-600" />
                    <span>{c.instructor ? `Instructor: ${c.instructor}` : "Instructor unassigned"}</span>
                  </div>

                  {canManage && (
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button className="secondary-hero-btn" onClick={() => openLessonManager(c)} title="Manage Lessons" style={{ padding: "6px 10px", fontSize: "12px" }}>
                        Lessons
                      </button>
                      <button className="secondary-hero-btn" onClick={() => openEdit(c)} title="Edit Course" style={{ padding: "6px 10px", fontSize: "12px" }}>
                        <Pencil size={14} />
                      </button>
                      <button className="delete-student-btn" onClick={() => handleDelete(c)} title="Delete Course">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                  {!canManage && role === "student" && (
                    (() => {
                      const enrollment = myEnrollments.find(
                        (item) => String(item.course?._id || item.course) === String(c._id)
                      );
                      return enrollment ? (
                        <button
                          className="add-student-btn"
                          onClick={() => openLearning(c)}
                          style={{ padding: "7px 12px", fontSize: "12px" }}
                        >
                          Open · {enrollment.progressPercent || 0}%
                        </button>
                      ) : (
                        <button
                          className="primary-hero-btn"
                          onClick={() => handleEnroll(c._id)}
                          style={{ padding: "7px 12px", fontSize: "12px" }}
                        >
                          Enroll
                        </button>
                      );
                    })()
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {lessonManagerCourse && (
          <div className="student-modal-overlay">
            <div className="student-modal" style={{ maxWidth: "720px" }}>
              <div className="student-modal-header">
                <div>
                  <span className="dashboard-badge">LESSON MANAGEMENT</span>
                  <h2 style={{ fontSize: "22px", fontWeight: "800", color: "#0f172a" }}>
                    {lessonManagerCourse.title}
                  </h2>
                </div>
                <button type="button" onClick={() => setLessonManagerCourse(null)} style={{ color: "#64748b" }}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleLessonSubmit} style={{ marginBottom: "18px" }}>
                <div className="student-form-grid">
                  <div className="auth-field">
                    <label>Lesson Title</label>
                    <input
                      type="text"
                      value={lessonForm.title}
                      onChange={(event) => setLessonForm((prev) => ({ ...prev, title: event.target.value }))}
                      required
                    />
                  </div>
                  <div className="auth-field">
                    <label>Order</label>
                    <input
                      type="number"
                      min="1"
                      value={lessonForm.order}
                      onChange={(event) => setLessonForm((prev) => ({ ...prev, order: event.target.value }))}
                      required
                    />
                  </div>
                  <div className="auth-field">
                    <label>Duration (minutes)</label>
                    <input
                      type="number"
                      min="0"
                      value={lessonForm.durationMinutes}
                      onChange={(event) => setLessonForm((prev) => ({ ...prev, durationMinutes: event.target.value }))}
                    />
                  </div>
                  <div className="auth-field">
                    <label>Content URL</label>
                    <input
                      type="url"
                      value={lessonForm.contentUrl}
                      onChange={(event) => setLessonForm((prev) => ({ ...prev, contentUrl: event.target.value }))}
                    />
                  </div>
                  <div className="auth-field" style={{ gridColumn: "span 2" }}>
                    <label>Description</label>
                    <textarea
                      value={lessonForm.description}
                      onChange={(event) => setLessonForm((prev) => ({ ...prev, description: event.target.value }))}
                      rows="2"
                      style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                    />
                  </div>
                </div>
                <div className="student-form-actions">
                  {editingLessonId && (
                    <button
                      type="button"
                      className="cancel-btn"
                      onClick={() => {
                        setEditingLessonId(null);
                        setLessonForm({ title: "", description: "", contentUrl: "", durationMinutes: 0, order: 1 });
                      }}
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button type="submit" className="add-student-btn">
                    {editingLessonId ? "Save Lesson" : "Add Lesson"}
                  </button>
                </div>
              </form>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {lessons.map((lesson) => (
                  <div
                    key={lesson._id}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      padding: "12px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <strong style={{ color: "#0f172a", fontSize: "14px" }}>
                      {lesson.order}. {lesson.title}
                    </strong>
                    <div style={{ display: "flex", gap: "6px" }}>
                      <button type="button" className="secondary-hero-btn" onClick={() => editLesson(lesson)} style={{ padding: "6px 10px", fontSize: "12px" }}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="delete-student-btn"
                        onClick={() => {
                          if (window.confirm(`Delete lesson "${lesson.title}"?`)) {
                            dispatch(deleteCourseLesson({
                              courseId: lessonManagerCourse._id,
                              lessonId: lesson._id,
                            }));
                          }
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {learningCourse && (
          <div className="student-modal-overlay">
            <div className="student-modal" style={{ maxWidth: "620px" }}>
              <div className="student-modal-header">
                <div>
                  <span className="dashboard-badge">COURSE LEARNING</span>
                  <h2 style={{ fontSize: "22px", fontWeight: "800", color: "#0f172a" }}>
                    {learningCourse.title}
                  </h2>
                </div>
                <button type="button" onClick={() => setLearningCourse(null)} style={{ color: "#64748b" }}>
                  <X size={20} />
                </button>
              </div>

              {lessons.length === 0 ? (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
                  No lessons have been published for this course.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {lessons.map((lesson) => {
                    const enrollment = myEnrollments.find(
                      (item) => String(item.course?._id || item.course) === String(learningCourse._id)
                    );
                    const completed = enrollment?.completedLessons?.some(
                      (id) => String(id) === String(lesson._id)
                    );
                    return (
                      <div
                        key={lesson._id}
                        style={{
                          border: "1px solid #e2e8f0",
                          borderRadius: "10px",
                          padding: "14px",
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "12px",
                        }}
                      >
                        <div>
                          <strong style={{ display: "block", color: "#0f172a" }}>
                            {lesson.order}. {lesson.title}
                          </strong>
                          {lesson.description && (
                            <p style={{ margin: "4px 0", color: "#64748b", fontSize: "13px" }}>
                              {lesson.description}
                            </p>
                          )}
                          {lesson.contentUrl && (
                            <a href={lesson.contentUrl} target="_blank" rel="noreferrer" style={{ fontSize: "12px", color: "#2563eb" }}>
                              Open lesson resource
                            </a>
                          )}
                        </div>
                        <button
                          type="button"
                          className={completed ? "secondary-hero-btn" : "add-student-btn"}
                          disabled={completed}
                          onClick={() =>
                            dispatch(updateLessonProgress({
                              courseId: learningCourse._id,
                              lessonId: lesson._id,
                            }))
                          }
                          style={{ padding: "7px 10px", fontSize: "12px", whiteSpace: "nowrap" }}
                        >
                          {completed ? "Completed" : "Mark Complete"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {showForm && (
          <div className="student-modal-overlay">
            <div className="student-modal">
              <div className="student-modal-header">
                <div>
                  <span className="dashboard-badge">{editingId ? "EDIT CURRICULUM" : "NEW CURRICULUM"}</span>
                  <h2 style={{ fontSize: "22px", fontWeight: "800", color: "#0f172a" }}>
                    {editingId ? "Edit Academic Course" : "Add Academic Course"}
                  </h2>
                </div>
                <button type="button" onClick={closeForm} style={{ color: "#64748b" }}><X size={20} /></button>
              </div>

              {formError && (
                <div style={{ padding: "10px 14px", backgroundColor: "#fef2f2", border: "1px solid #fca5a5", borderRadius: "8px", color: "#dc2626", fontSize: "13px", marginBottom: "14px" }}>
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit}>
                <div className="student-form-grid">
                  <div className="auth-field">
                    <label>Course Code</label>
                    <input type="text" name="courseCode" value={form.courseCode} onChange={handleChange} placeholder="e.g. CS-501" required />
                  </div>
                  <div className="auth-field">
                    <label>Course Title</label>
                    <input type="text" name="title" value={form.title} onChange={handleChange} placeholder="e.g. Computer Networks" required />
                  </div>
                  <div className="auth-field">
                    <label>Department</label>
                    <select name="department" value={form.department} onChange={handleChange} required>
                      {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div className="auth-field">
                    <label>Semester</label>
                    <select name="semester" value={form.semester} onChange={handleChange} required>
                      {SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="auth-field">
                    <label>Academic Year</label>
                    <select name="academicYear" value={form.academicYear} onChange={handleChange} required>
                      {ACADEMIC_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <div className="auth-field">
                    <label>Credits</label>
                    <input type="number" name="credits" value={form.credits} onChange={handleChange} min="1" max="6" required />
                  </div>
                  <div className="auth-field">
                    <label>Faculty Instructor</label>
                    <input type="text" name="instructor" value={form.instructor} onChange={handleChange} placeholder="e.g. Dr. A. Kumar" />
                  </div>
                  <div className="auth-field">
                    <label>Status</label>
                    <select name="status" value={form.status} onChange={handleChange}>
                      {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
                    </select>
                  </div>
                  <div className="auth-field" style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        name="isPublished"
                        checked={form.isPublished}
                        onChange={handleChange}
                      />
                      Publish course
                    </label>
                  </div>
                  <div className="auth-field" style={{ gridColumn: "span 2" }}>
                    <label>Course Thumbnail (JPEG, PNG, or WebP)</label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => setThumbnailFile(event.target.files?.[0] || null)}
                    />
                  </div>
                  <div className="auth-field" style={{ gridColumn: "span 2" }}>
                    <label>Description</label>
                    <textarea
                      name="description"
                      value={form.description}
                      onChange={handleChange}
                      placeholder="Short course description (optional)"
                      rows="3"
                      style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px" }}
                    />
                  </div>
                </div>

                <div className="student-form-actions">
                  <button type="button" className="cancel-btn" onClick={closeForm}>Cancel</button>
                  <button type="submit" className="add-student-btn" disabled={loading}>
                    <Plus size={18} /> {editingId ? "Save Changes" : "Add Course"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Academics;