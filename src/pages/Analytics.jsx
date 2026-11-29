import { useState, useEffect, useCallback } from "react";
import {
  ArrowLeft,
  BarChart3,
  TrendingUp,
  Users,
  BriefcaseBusiness,
  CalendarDays,
  BookOpen,
  Loader2,
  AlertCircle,
  Filter,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  fetchDashboardStats,
  fetchDashboardAnalytics,
} from "../redux/slices/dashboardSlice";

const RANGE_OPTIONS = [
  { value: "all", label: "All Time" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "6m", label: "Last 6 Months" },
  { value: "1y", label: "Last Year" },
];

function Analytics() {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const { stats, analytics, loadingAnalytics, errorAnalytics } = useSelector(
    (state) => state.dashboard
  );

  const role = (user?.role || "student").toLowerCase();
  const isAdmin = role === "admin" || role === "administrator";
  const isFaculty = role === "faculty";

  const [range, setRange] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const loadAnalytics = useCallback(() => {
    const params = {};
    if (startDate || endDate) {
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
    } else {
      params.range = range;
    }
    dispatch(fetchDashboardStats());
    dispatch(fetchDashboardAnalytics(params));
  }, [dispatch, range, startDate, endDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const monthlyTrends = analytics?.monthlyTrends || [];
  const courseStats = analytics?.courseStats || [];
  const placementStats = analytics?.placementStats || [];
  const eventStats = analytics?.eventStats || [];
  const telemetry = analytics?.telemetry || {};

  return (
    <div className="dashboard-content">
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        {/* Top bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "24px",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <Link
            to="/dashboard"
            className="secondary-hero-btn"
            style={{ padding: "8px 16px", fontSize: "14px" }}
          >
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>

          {/* Date Range Filters */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <Filter size={16} style={{ color: "#64748b" }} />
            <select
              value={range}
              onChange={(e) => {
                setRange(e.target.value);
                setStartDate("");
                setEndDate("");
              }}
              style={{
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
                color: "#334155",
                background: "#ffffff",
                cursor: "pointer",
              }}
            >
              {RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              style={{
                padding: "7px 10px",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
                color: "#334155",
                background: "#ffffff",
              }}
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              style={{
                padding: "7px 10px",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
                color: "#334155",
                background: "#ffffff",
              }}
            />
          </div>
        </div>

        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "32px",
            background: "#ffffff",
            padding: "28px",
            borderRadius: "16px",
            border: "1px solid #e2e8f0",
            flexWrap: "wrap",
            gap: "16px",
          }}
        >
          <div>
            <span className="dashboard-badge">
              {isAdmin
                ? "INSTITUTION INSIGHTS"
                : isFaculty
                  ? "FACULTY COURSE INSIGHTS"
                  : "MY LEARNING INSIGHTS"}
            </span>
            <h1
              style={{
                fontSize: "28px",
                fontWeight: "800",
                color: "#0f172a",
                marginTop: "4px",
              }}
            >
              Campus Analytics
            </h1>
            <p
              style={{ color: "#64748b", fontSize: "15px", marginTop: "4px" }}
            >
              {isAdmin
                ? "Real-time institution metrics across users, courses, placements, and events."
                : isFaculty
                  ? "Real-time enrollment and progress metrics for courses you teach."
                  : "Your live course progress, placement applications, and event activity."}
            </p>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              background: "#f8fafc",
              padding: "16px 24px",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
            }}
          >
            <TrendingUp size={28} className="text-blue-600" />
            <div>
              <strong
                style={{
                  display: "block",
                  fontSize: "22px",
                  color: "#0f172a",
                  lineHeight: "1",
                }}
              >
                {isAdmin
                  ? `${telemetry.avgCourseProgress ?? 0}%`
                  : isFaculty
                    ? `${stats?.avgCourseProgress ?? 0}%`
                    : `${stats?.avgProgress ?? 0}%`}
              </strong>
              <span
                style={{
                  fontSize: "12px",
                  color: "#64748b",
                  fontWeight: "600",
                }}
              >
                Avg Course Progress
              </span>
            </div>
          </div>
        </div>

        {/* Error banner */}
        {errorAnalytics && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "12px 16px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: "10px",
              color: "#b91c1c",
              fontSize: "13px",
              marginBottom: "24px",
            }}
          >
            <AlertCircle size={16} />
            <span>{errorAnalytics}</span>
          </div>
        )}

        {loadingAnalytics ? (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              padding: "60px 0",
              color: "#64748b",
              gap: "10px",
              fontSize: "15px",
            }}
          >
            <Loader2 size={22} className="animate-spin" />
            Loading analytics...
          </div>
        ) : (
          <>
            {/* Row 1: Monthly Trends + Course Stats */}
            <div className="dashboard-grid" style={{ marginBottom: "24px" }}>
              {/* Monthly Trends */}
              <div className="dashboard-panel">
                <div className="panel-header">
                  <div>
                    <h2>Monthly Activity Trends</h2>
                    <p>
                      {isAdmin
                        ? "User signups, enrollments, placements, and events"
                        : isFaculty
                          ? "Monthly enrollments in your courses"
                          : "Your monthly enrollments, applications, and events"}
                    </p>
                  </div>
                  <BarChart3 size={20} className="text-blue-600" />
                </div>

                <div
                  style={{
                    width: "100%",
                    height: "260px",
                    marginTop: "16px",
                  }}
                >
                  {monthlyTrends.length === 0 ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "100%",
                        color: "#64748b",
                        fontSize: "14px",
                      }}
                    >
                      No activity recorded for the selected date range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={monthlyTrends}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#f1f5f9"
                        />
                        <XAxis
                          dataKey="month"
                          stroke="#64748b"
                          fontSize={12}
                          tickLine={false}
                        />
                        <YAxis
                          stroke="#64748b"
                          fontSize={12}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "#0f172a",
                            border: "1px solid #1e293b",
                            borderRadius: "10px",
                            color: "#ffffff",
                            fontSize: "13px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="enrollments"
                          name="Enrollments"
                          stroke="#2563eb"
                          strokeWidth={2}
                          fill="#93c5fd"
                          fillOpacity={0.35}
                        />
                        {isAdmin && (
                          <Area
                            type="monotone"
                            dataKey="users"
                            name="Users"
                            stroke="#10b981"
                            strokeWidth={2}
                            fill="#6ee7b7"
                            fillOpacity={0.3}
                          />
                        )}
                        {!isFaculty && (
                          <Area
                            type="monotone"
                            dataKey="placements"
                            name="Applications"
                            stroke="#f59e0b"
                            strokeWidth={2}
                            fill="#fcd34d"
                            fillOpacity={0.25}
                          />
                        )}
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Course Analytics */}
              <div className="dashboard-panel">
                <div className="panel-header">
                  <div>
                    <h2>
                      {isAdmin
                        ? "Top Courses by Enrollment"
                        : isFaculty
                          ? "My Course Enrollments"
                          : "My Course Progress"}
                    </h2>
                    <p>Completion progress and enrollment breakdown</p>
                  </div>
                  <BookOpen size={20} className="text-purple-600" />
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "14px",
                    marginTop: "18px",
                  }}
                >
                  {courseStats.length === 0 ? (
                    <div
                      style={{
                        textAlign: "center",
                        padding: "40px 16px",
                        color: "#64748b",
                        fontSize: "14px",
                      }}
                    >
                      No course enrollment data available yet.
                    </div>
                  ) : (
                    courseStats.slice(0, 5).map((c) => (
                      <div key={c._id}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "13px",
                            fontWeight: "600",
                            marginBottom: "6px",
                            gap: "8px",
                          }}
                        >
                          <span style={{ color: "#0f172a" }}>
                            {c.courseCode ? `${c.courseCode} — ` : ""}
                            {c.title}
                          </span>
                          <span style={{ color: "#475569", whiteSpace: "nowrap" }}>
                            {c.enrollments !== undefined
                              ? `${c.enrollments} enrolled • `
                              : ""}
                            {c.avgProgress ?? 0}%
                          </span>
                        </div>
                        <div
                          style={{
                            height: "10px",
                            background: "#f1f5f9",
                            borderRadius: "6px",
                            overflow: "hidden",
                          }}
                        >
                          <div
                            style={{
                              width: `${Math.min(100, c.avgProgress ?? 0)}%`,
                              height: "100%",
                              background: "#2563eb",
                            }}
                          ></div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Row 2: Placement & Event Breakdown */}
            <div className="dashboard-grid">
              {!isFaculty && (
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Placement Application Status</h2>
                      <p>
                        {isAdmin
                          ? "Institution-wide application pipeline"
                          : "Status of your placement applications"}
                      </p>
                    </div>
                    <BriefcaseBusiness size={20} className="text-emerald-600" />
                  </div>

                  {placementStats.length === 0 ? (
                    <div
                      style={{
                        textAlign: "center",
                        padding: "36px 16px",
                        color: "#64748b",
                        fontSize: "14px",
                      }}
                    >
                      No placement applications recorded yet.
                    </div>
                  ) : (
                    <div
                      style={{
                        width: "100%",
                        height: "220px",
                        marginTop: "12px",
                      }}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={placementStats}
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#f1f5f9"
                          />
                          <XAxis
                            dataKey="status"
                            stroke="#64748b"
                            fontSize={12}
                            tickLine={false}
                          />
                          <YAxis
                            stroke="#64748b"
                            fontSize={12}
                            tickLine={false}
                            allowDecimals={false}
                          />
                          <Tooltip
                            contentStyle={{
                              background: "#0f172a",
                              border: "1px solid #1e293b",
                              borderRadius: "10px",
                              color: "#ffffff",
                              fontSize: "13px",
                            }}
                          />
                          <Bar
                            dataKey="count"
                            name="Applications"
                            fill="#10b981"
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              )}

              {(isAdmin || isFaculty) && (
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Event Participation by Type</h2>
                      <p>Breakdown of campus events across categories</p>
                    </div>
                    <CalendarDays size={20} className="text-orange-600" />
                  </div>

                  {eventStats.length === 0 ? (
                    <div
                      style={{
                        textAlign: "center",
                        padding: "36px 16px",
                        color: "#64748b",
                        fontSize: "14px",
                      }}
                    >
                      No events recorded for the selected date range.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                        marginTop: "16px",
                      }}
                    >
                      {eventStats.map((ev) => (
                        <div
                          key={ev.eventType}
                          style={{
                            padding: "12px 14px",
                            background: "#f8fafc",
                            borderRadius: "10px",
                            border: "1px solid #e2e8f0",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "14px",
                              fontWeight: "600",
                              color: "#0f172a",
                            }}
                          >
                            {ev.eventType}
                          </span>
                          <span
                            style={{
                              background: "#fff7ed",
                              color: "#c2410c",
                              padding: "4px 10px",
                              borderRadius: "999px",
                              fontSize: "12px",
                              fontWeight: "700",
                            }}
                          >
                            {ev.count} event{ev.count === 1 ? "" : "s"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!isAdmin && !isFaculty && (
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Summary Highlights</h2>
                      <p>Your current academic snapshot</p>
                    </div>
                    <Users size={20} className="text-blue-600" />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "14px",
                      marginTop: "12px",
                    }}
                  >
                    <div
                      style={{
                        padding: "14px",
                        background: "#eff6ff",
                        borderRadius: "10px",
                        display: "flex",
                        gap: "12px",
                        alignItems: "center",
                      }}
                    >
                      <BookOpen size={20} className="text-blue-600" />
                      <div>
                        <strong
                          style={{
                            display: "block",
                            fontSize: "14px",
                            color: "#1e3a8a",
                          }}
                        >
                          Enrolled Courses: {stats?.enrolledCoursesCount ?? 0}
                        </strong>
                        <span style={{ fontSize: "12px", color: "#3b82f6" }}>
                          {stats?.completedLessonsCount ?? 0} lessons completed
                        </span>
                      </div>
                    </div>

                    <div
                      style={{
                        padding: "14px",
                        background: "#f0fdf4",
                        borderRadius: "10px",
                        display: "flex",
                        gap: "12px",
                        alignItems: "center",
                      }}
                    >
                      <CalendarDays size={20} className="text-emerald-600" />
                      <div>
                        <strong
                          style={{
                            display: "block",
                            fontSize: "14px",
                            color: "#065f46",
                          }}
                        >
                          Event Registrations:{" "}
                          {stats?.myEventRegistrationsCount ?? 0}
                        </strong>
                        <span style={{ fontSize: "12px", color: "#10b981" }}>
                          {stats?.upcomingEventsCount ?? 0} upcoming campus
                          events
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default Analytics;
