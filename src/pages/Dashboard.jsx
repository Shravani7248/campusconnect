import { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { logout } from "../redux/slices/authSlice";
import {
  fetchDashboardStats,
  fetchDashboardAnalytics,
} from "../redux/slices/dashboardSlice";
import api from "../services/api";
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BriefcaseBusiness,
  CalendarDays,
  BarChart3,
  Settings,
  LogOut,
  Bell,
  Search,
  ArrowUpRight,
  Shield,
  BookOpen,
  Trash2,
  CheckCircle2,
  Menu,
  X,
  AlertCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

function Dashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { user: reduxUser } = useSelector((state) => state.auth);
  const {
    stats,
    recentActivities,
    analytics,
    loadingStats,
    loadingAnalytics,
    errorStats,
  } = useSelector((state) => state.dashboard);

  let user = reduxUser;
  if (!user) {
    try {
      const stored = localStorage.getItem("campusconnect_user");
      user = stored ? JSON.parse(stored) : null;
    } catch {
      user = null;
    }
  }

  const userName = user?.name || "Campus User";
  const userRole = (user?.role || "student").toLowerCase();
  const isAdmin = userRole === "admin" || userRole === "administrator";
  const isFaculty = userRole === "faculty";

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [usersList, setUsersList] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState("");

  useEffect(() => {
    dispatch(fetchDashboardStats());
    dispatch(fetchDashboardAnalytics({ range: "all" }));
  }, [dispatch]);

  // Fetch all users for Admin control center
  useEffect(() => {
    if (isAdmin) {
      const fetchAllUsers = async () => {
        try {
          setLoadingUsers(true);
          const res = await api.get("/users");
          if (res.data?.data) {
            setUsersList(res.data.data);
          }
        } catch (err) {
          console.error("Failed to fetch users list:", err.message);
        } finally {
          setLoadingUsers(false);
        }
      };
      fetchAllUsers();
    }
  }, [isAdmin]);

  const handleRoleChange = async (userId, newRole) => {
    try {
      await api.put(`/users/${userId}/role`, { role: newRole });
      setUsersList((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, role: newRole } : u))
      );
    } catch (err) {
      alert(err.response?.data?.message || "Failed to update role");
    }
  };

  const handleDeleteUser = async (userId) => {
    if (window.confirm("Are you sure you want to delete this user account?")) {
      try {
        await api.delete(`/users/${userId}`);
        setUsersList((prev) => prev.filter((u) => u._id !== userId));
      } catch (err) {
        alert(err.response?.data?.message || "Failed to delete user");
      }
    }
  };

  const handleLogout = () => {
    dispatch(logout());
    navigate("/login", { replace: true });
  };

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return "";
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(dateStr).toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
    });
  };

  const monthlyTrendData = analytics?.monthlyTrends || [];
  const departmentDistData = analytics?.departmentDistribution || [];
  const rolePieData = analytics?.roleDistribution || [];
  const totalUsersInPie = rolePieData.reduce((sum, r) => sum + (r.value || 0), 0);
  const telemetry = analytics?.telemetry || {};

  return (
    <div className="dashboard">
      {/* SIDEBAR */}
      <aside className={`dashboard-sidebar ${mobileSidebarOpen ? "open" : ""}`}>
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Link to="/" className="dashboard-logo">
              <div className="dashboard-logo-box">C</div>
              <div>
                <div className="dashboard-logo-title">CampusConnect</div>
                <div className="dashboard-logo-subtitle">SMART CAMPUS</div>
              </div>
            </Link>
            <button
              className="mobile-menu-toggle"
              onClick={() => setMobileSidebarOpen(false)}
              style={{ color: "#ffffff", padding: "4px" }}
            >
              <X size={20} />
            </button>
          </div>

          <div className="dashboard-menu-title">MAIN NAVIGATION</div>

          <nav className="dashboard-nav">
            <Link to="/dashboard" className="active">
              <LayoutDashboard size={18} />
              <span>Dashboard</span>
            </Link>

            {(isAdmin || isFaculty) && (
              <Link to="/dashboard/students">
                <Users size={18} />
                <span>Students</span>
              </Link>
            )}

            <Link to="/dashboard/academics">
              <GraduationCap size={18} />
              <span>Academics</span>
            </Link>

            <Link to="/dashboard/placements">
              <BriefcaseBusiness size={18} />
              <span>Placements</span>
            </Link>

            <Link to="/dashboard/events">
              <CalendarDays size={18} />
              <span>Events</span>
            </Link>

            <Link to="/dashboard/analytics">
              <BarChart3 size={18} />
              <span>Analytics</span>
            </Link>
          </nav>
        </div>

        <div>
          <div className="dashboard-menu-title bottom-title">SETTINGS</div>
          <div className="dashboard-sidebar-bottom">
            <Link to="/dashboard/settings">
              <Settings size={18} />
              <span>Settings</span>
            </Link>

            <button onClick={handleLogout}>
              <LogOut size={18} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="dashboard-main">
        {/* TOPBAR */}
        <header className="dashboard-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button
              className="mobile-menu-toggle"
              onClick={() => setMobileSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>

            <div className="dashboard-search">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search campus, courses, students..."
              />
            </div>
          </div>

          <div className="dashboard-topbar-right">
            <Link to="/dashboard/notifications" className="notification-btn">
              <Bell size={18} />
              <span></span>
            </Link>

            <div className="dashboard-profile">
              <div className="profile-avatar">
                {userName.charAt(0).toUpperCase()}
              </div>
              <div className="profile-info">
                <strong>{userName}</strong>
                <span
                  className={`role-badge-tag ${isAdmin
                      ? "role-badge-admin"
                      : isFaculty
                        ? "role-badge-faculty"
                        : "role-badge-student"
                    }`}
                >
                  {isAdmin ? "Administrator" : isFaculty ? "Faculty" : "Student"}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* DASHBOARD CONTENT BODY */}
        <section className="dashboard-content">
          {/* WELCOME HERO */}
          <div className="dashboard-welcome-section">
            <div>
              <span className="dashboard-badge">
                {isAdmin
                  ? "SYSTEM CONTROL CENTER"
                  : isFaculty
                    ? "FACULTY PORTAL"
                    : "STUDENT ACADEMIC HUB"}
              </span>
              <h1>
                Welcome back, <span>{userName}</span>
              </h1>
              <p>
                {isAdmin
                  ? "Manage institution governance, user accounts, and campus-wide metrics."
                  : isFaculty
                    ? "Track your assigned courses, student enrollments, and academic activities."
                    : "View your active courses, learning progress, placement applications, and campus events."}
              </p>
            </div>

            <Link to="/dashboard/analytics" className="dashboard-primary-btn">
              View Analytics
              <ArrowUpRight size={16} />
            </Link>
          </div>

          {errorStats && (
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
                marginBottom: "20px",
              }}
            >
              <AlertCircle size={16} />
              <span>{errorStats}</span>
            </div>
          )}

          {/* ROLE-TAILORED STATS */}
          <div className="dashboard-stats">
            {loadingStats && !stats ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="dashboard-stat-card"
                  style={{ opacity: 0.6 }}
                >
                  <span className="stat-label">Loading...</span>
                  <strong className="stat-number">—</strong>
                  <small>Fetching live data</small>
                </div>
              ))
            ) : isAdmin ? (
              <>
                <Link
                  to="/dashboard/students"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <Users size={20} />
                    </div>
                    <span className="stat-growth">
                      {stats?.totalUsers ?? 0} Users
                    </span>
                  </div>
                  <span className="stat-label">Total Students</span>
                  <strong className="stat-number">
                    {(stats?.totalStudents ?? 0).toLocaleString()}
                  </strong>
                  <small>
                    {stats?.studentRecordsCount ?? 0} academic profiles
                  </small>
                </Link>

                <Link
                  to="/dashboard/academics"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <Shield size={20} />
                    </div>
                    <span className="stat-growth">
                      {stats?.publishedCourses ?? 0} Published
                    </span>
                  </div>
                  <span className="stat-label">Courses & Faculty</span>
                  <strong className="stat-number">
                    {(stats?.totalCourses ?? 0).toLocaleString()}
                  </strong>
                  <small>
                    {stats?.totalFaculty ?? 0} faculty •{" "}
                    {stats?.totalEnrollments ?? 0} enrollments
                  </small>
                </Link>

                <Link
                  to="/dashboard/placements"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <BriefcaseBusiness size={20} />
                    </div>
                    <span className="stat-growth">
                      {stats?.openPlacements ?? 0} Open
                    </span>
                  </div>
                  <span className="stat-label">Placement Drives</span>
                  <strong className="stat-number">
                    {(stats?.totalPlacements ?? 0).toLocaleString()}
                  </strong>
                  <small>
                    {stats?.totalPlacementApplications ?? 0} total applications
                  </small>
                </Link>

                <Link
                  to="/dashboard/events"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <CalendarDays size={20} />
                    </div>
                    <span className="stat-growth">
                      {stats?.upcomingEvents ?? 0} Upcoming
                    </span>
                  </div>
                  <span className="stat-label">Campus Events</span>
                  <strong className="stat-number">
                    {(stats?.totalEvents ?? 0).toLocaleString()}
                  </strong>
                  <small>
                    {stats?.totalEventRegistrations ?? 0} active registrations
                  </small>
                </Link>
              </>
            ) : isFaculty ? (
              <>
                <Link
                  to="/dashboard/academics"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <BookOpen size={20} />
                    </div>
                    <span className="stat-growth">
                      {stats?.publishedCoursesCount ?? 0} Published
                    </span>
                  </div>
                  <span className="stat-label">My Courses</span>
                  <strong className="stat-number">
                    {stats?.myCoursesCount ?? 0}
                  </strong>
                  <small>Created by you</small>
                </Link>

                <div className="dashboard-stat-card">
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <Users size={20} />
                    </div>
                    <span className="stat-growth">Active</span>
                  </div>
                  <span className="stat-label">Enrolled Students</span>
                  <strong className="stat-number">
                    {stats?.totalStudentsEnrolled ?? 0}
                  </strong>
                  <small>Across your courses</small>
                </div>

                <div className="dashboard-stat-card">
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <GraduationCap size={20} />
                    </div>
                    <span className="stat-growth">Progress</span>
                  </div>
                  <span className="stat-label">Avg Course Progress</span>
                  <strong className="stat-number">
                    {stats?.avgCourseProgress ?? 0}%
                  </strong>
                  <small>Student completion rate</small>
                </div>

                <Link
                  to="/dashboard/events"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <CalendarDays size={20} />
                    </div>
                    <span className="stat-growth">Upcoming</span>
                  </div>
                  <span className="stat-label">Campus Events</span>
                  <strong className="stat-number">
                    {stats?.upcomingEventsCount ?? 0}
                  </strong>
                  <small>Scheduled activities</small>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/dashboard/academics"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <BookOpen size={20} />
                    </div>
                    <span className="stat-growth">Active</span>
                  </div>
                  <span className="stat-label">Enrolled Courses</span>
                  <strong className="stat-number">
                    {stats?.enrolledCoursesCount ?? 0}
                  </strong>
                  <small>
                    {stats?.completedLessonsCount ?? 0} lessons completed
                  </small>
                </Link>

                <div className="dashboard-stat-card">
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <CheckCircle2 size={20} />
                    </div>
                    <span className="stat-growth">Learning</span>
                  </div>
                  <span className="stat-label">Average Progress</span>
                  <strong className="stat-number">
                    {stats?.avgProgress ?? 0}%
                  </strong>
                  <small>Across enrolled courses</small>
                </div>

                <Link
                  to="/dashboard/placements"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <BriefcaseBusiness size={20} />
                    </div>
                    <span className="stat-growth">
                      {stats?.openPlacementsCount ?? 0} Open
                    </span>
                  </div>
                  <span className="stat-label">My Applications</span>
                  <strong className="stat-number">
                    {stats?.myApplicationsCount ?? 0}
                  </strong>
                  <small>Placement drives applied</small>
                </Link>

                <Link
                  to="/dashboard/events"
                  className="dashboard-stat-card"
                  style={{ textDecoration: "none" }}
                >
                  <div className="stat-top">
                    <div className="dashboard-stat-icon">
                      <CalendarDays size={20} />
                    </div>
                    <span className="stat-growth">
                      {stats?.upcomingEventsCount ?? 0} Upcoming
                    </span>
                  </div>
                  <span className="stat-label">Event Registrations</span>
                  <strong className="stat-number">
                    {stats?.myEventRegistrationsCount ?? 0}
                  </strong>
                  <small>Active registrations</small>
                </Link>
              </>
            )}
          </div>

          {/* SYSTEM ADMINISTRATOR GRAPHICAL CONTROL HUB */}
          {isAdmin && (
            <>
              <div
                className="dashboard-grid"
                style={{ marginBottom: "32px" }}
              >
                {/* Graph 1: Growth Velocity (Area Chart) */}
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Registration & Activity Trajectory</h2>
                      <p>
                        Monthly user registrations, enrollments & placement
                        applications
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
                    {loadingAnalytics ? (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          height: "100%",
                          color: "#64748b",
                        }}
                      >
                        Loading chart data...
                      </div>
                    ) : monthlyTrendData.length === 0 ? (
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
                        No monthly trend data recorded yet.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={monthlyTrendData}
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient
                              id="colorUsers"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="5%"
                                stopColor="#2563eb"
                                stopOpacity={0.4}
                              />
                              <stop
                                offset="95%"
                                stopColor="#2563eb"
                                stopOpacity={0.0}
                              />
                            </linearGradient>
                            <linearGradient
                              id="colorEnrollments"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="5%"
                                stopColor="#10b981"
                                stopOpacity={0.4}
                              />
                              <stop
                                offset="95%"
                                stopColor="#10b981"
                                stopOpacity={0.0}
                              />
                            </linearGradient>
                          </defs>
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
                            dataKey="users"
                            name="Users"
                            stroke="#2563eb"
                            strokeWidth={3}
                            fillOpacity={1}
                            fill="url(#colorUsers)"
                          />
                          <Area
                            type="monotone"
                            dataKey="enrollments"
                            name="Enrollments"
                            stroke="#10b981"
                            strokeWidth={3}
                            fillOpacity={1}
                            fill="url(#colorEnrollments)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* Graph 2: Department Student Distribution (Bar Chart) */}
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Department Distribution</h2>
                      <p>Student records breakdown across departments</p>
                    </div>
                    <GraduationCap size={20} className="text-purple-600" />
                  </div>

                  <div
                    style={{
                      width: "100%",
                      height: "260px",
                      marginTop: "16px",
                    }}
                  >
                    {loadingAnalytics ? (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          height: "100%",
                          color: "#64748b",
                        }}
                      >
                        Loading department data...
                      </div>
                    ) : departmentDistData.length === 0 ? (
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
                        No student department records found.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={departmentDistData}
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#f1f5f9"
                          />
                          <XAxis
                            dataKey="dept"
                            stroke="#64748b"
                            fontSize={11}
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
                            name="Students"
                            radius={[6, 6, 0, 0]}
                          >
                            {departmentDistData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              </div>

              {/* GRAPHICAL ROW 2: USER ROLE DONUT & REAL TELEMETRY */}
              <div
                className="dashboard-grid"
                style={{ marginBottom: "32px" }}
              >
                {/* Graph 3: User Role Distribution (Donut Chart) */}
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <div>
                      <h2>User Role Breakdown</h2>
                      <p>
                        Proportion of Students, Faculty, and Administrators
                      </p>
                    </div>
                    <Users size={20} className="text-blue-600" />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-around",
                      marginTop: "12px",
                      flexWrap: "wrap",
                      gap: "16px",
                    }}
                  >
                    <div
                      style={{
                        width: "180px",
                        height: "180px",
                        position: "relative",
                      }}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={rolePieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {rolePieData.map((entry, index) => (
                              <Cell
                                key={`pie-cell-${index}`}
                                fill={entry.color}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              background: "#0f172a",
                              border: "1px solid #1e293b",
                              borderRadius: "10px",
                              color: "#ffffff",
                              fontSize: "13px",
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div
                        style={{
                          position: "absolute",
                          top: "50%",
                          left: "50%",
                          transform: "translate(-50%, -50%)",
                          textAlign: "center",
                        }}
                      >
                        <strong
                          style={{
                            display: "block",
                            fontSize: "20px",
                            color: "#0f172a",
                            lineHeight: "1",
                          }}
                        >
                          {totalUsersInPie.toLocaleString()}
                        </strong>
                        <small
                          style={{
                            fontSize: "10px",
                            color: "#64748b",
                            fontWeight: "700",
                          }}
                        >
                          TOTAL USERS
                        </small>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                      }}
                    >
                      {rolePieData.map((r, idx) => {
                        const pct =
                          totalUsersInPie > 0
                            ? ((r.value / totalUsersInPie) * 100).toFixed(1)
                            : "0.0";
                        return (
                          <div
                            key={idx}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                            }}
                          >
                            <span
                              style={{
                                width: "12px",
                                height: "12px",
                                borderRadius: "50%",
                                background: r.color,
                              }}
                            ></span>
                            <div>
                              <strong
                                style={{
                                  display: "block",
                                  fontSize: "14px",
                                  color: "#0f172a",
                                }}
                              >
                                {r.name}
                              </strong>
                              <span
                                style={{ fontSize: "12px", color: "#64748b" }}
                              >
                                {r.value.toLocaleString()} users ({pct}%)
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Graph 4: Real Platform Completion & Health Metrics */}
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Platform Health & Adoption</h2>
                      <p>Live ratios computed from MongoDB records</p>
                    </div>
                    <Shield size={20} className="text-emerald-600" />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "18px",
                      marginTop: "12px",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "13px",
                          fontWeight: "700",
                          marginBottom: "6px",
                        }}
                      >
                        <span style={{ color: "#0f172a" }}>
                          Verified User Accounts
                        </span>
                        <span style={{ color: "#10b981" }}>
                          {telemetry.verifiedUserRate ?? 0}%
                        </span>
                      </div>
                      <div
                        style={{
                          height: "10px",
                          background: "#f1f5f9",
                          borderRadius: "9999px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${telemetry.verifiedUserRate ?? 0}%`,
                            height: "100%",
                            background:
                              "linear-gradient(90deg, #10b981, #34d399)",
                          }}
                        ></div>
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "13px",
                          fontWeight: "700",
                          marginBottom: "6px",
                        }}
                      >
                        <span style={{ color: "#0f172a" }}>
                          Published Courses Ratio
                        </span>
                        <span style={{ color: "#2563eb" }}>
                          {telemetry.publishedCourseRate ?? 0}%
                        </span>
                      </div>
                      <div
                        style={{
                          height: "10px",
                          background: "#f1f5f9",
                          borderRadius: "9999px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${telemetry.publishedCourseRate ?? 0}%`,
                            height: "100%",
                            background:
                              "linear-gradient(90deg, #2563eb, #38bdf8)",
                          }}
                        ></div>
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "13px",
                          fontWeight: "700",
                          marginBottom: "6px",
                        }}
                      >
                        <span style={{ color: "#0f172a" }}>
                          Average Course Progress
                        </span>
                        <span style={{ color: "#a855f7" }}>
                          {telemetry.avgCourseProgress ?? 0}%
                        </span>
                      </div>
                      <div
                        style={{
                          height: "10px",
                          background: "#f1f5f9",
                          borderRadius: "9999px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${telemetry.avgCourseProgress ?? 0}%`,
                            height: "100%",
                            background:
                              "linear-gradient(90deg, #a855f7, #c084fc)",
                          }}
                        ></div>
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: "13px",
                          fontWeight: "700",
                          marginBottom: "6px",
                        }}
                      >
                        <span style={{ color: "#0f172a" }}>
                          Open Placement Drives
                        </span>
                        <span style={{ color: "#f59e0b" }}>
                          {telemetry.openPlacementRate ?? 0}%
                        </span>
                      </div>
                      <div
                        style={{
                          height: "10px",
                          background: "#f1f5f9",
                          borderRadius: "9999px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${telemetry.openPlacementRate ?? 0}%`,
                            height: "100%",
                            background:
                              "linear-gradient(90deg, #f59e0b, #fbbf24)",
                          }}
                        ></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ADMIN USER MANAGEMENT PANEL */}
          {isAdmin && (
            <div
              className="dashboard-panel"
              style={{ marginBottom: "32px" }}
            >
              <div
                className="panel-header"
                style={{ flexWrap: "wrap", gap: "16px" }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      marginBottom: "4px",
                    }}
                  >
                    <h2>User & Role Governance</h2>
                    <span
                      style={{
                        background: "#eff6ff",
                        color: "#2563eb",
                        fontSize: "12px",
                        fontWeight: "700",
                        padding: "2px 10px",
                        borderRadius: "9999px",
                        border: "1px solid #bfdbfe",
                      }}
                    >
                      {usersList.length} Total Accounts
                    </span>
                  </div>
                  <p>
                    Manage platform accounts and promote or demote user roles
                    securely.
                  </p>
                </div>

                <div className="dashboard-search" style={{ width: "260px" }}>
                  <Search size={16} />
                  <input
                    type="text"
                    placeholder="Filter users..."
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="students-table-wrapper">
                <table className="students-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Email</th>
                      <th>System Role</th>
                      <th>Account Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingUsers ? (
                      <tr>
                        <td
                          colSpan="5"
                          style={{ textAlign: "center", padding: "20px" }}
                        >
                          Loading users...
                        </td>
                      </tr>
                    ) : usersList.filter(
                      (u) =>
                        u.name
                          ?.toLowerCase()
                          .includes(userSearchQuery.toLowerCase()) ||
                        u.email
                          ?.toLowerCase()
                          .includes(userSearchQuery.toLowerCase())
                    ).length > 0 ? (
                      usersList
                        .filter(
                          (u) =>
                            u.name
                              ?.toLowerCase()
                              .includes(userSearchQuery.toLowerCase()) ||
                            u.email
                              ?.toLowerCase()
                              .includes(userSearchQuery.toLowerCase())
                        )
                        .map((u) => {
                          const isUserAdmin =
                            u.role === "admin" || u.role === "administrator";
                          const isUserFaculty = u.role === "faculty";

                          return (
                            <tr key={u._id}>
                              <td>
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "12px",
                                  }}
                                >
                                  <div
                                    className="profile-avatar"
                                    style={{
                                      width: "36px",
                                      height: "36px",
                                      fontSize: "14px",
                                    }}
                                  >
                                    {u.name
                                      ? u.name.charAt(0).toUpperCase()
                                      : "U"}
                                  </div>
                                  <div>
                                    <strong
                                      style={{
                                        display: "block",
                                        fontSize: "14px",
                                        color: "#0f172a",
                                      }}
                                    >
                                      {u.name}
                                    </strong>
                                    <small
                                      style={{
                                        fontSize: "11px",
                                        color: "#64748b",
                                      }}
                                    >
                                      ID: #{u._id?.substring(0, 8)}
                                    </small>
                                  </div>
                                </div>
                              </td>
                              <td style={{ fontWeight: "500" }}>{u.email}</td>
                              <td>
                                <select
                                  value={u.role}
                                  onChange={(e) =>
                                    handleRoleChange(u._id, e.target.value)
                                  }
                                  style={{
                                    padding: "6px 12px",
                                    borderRadius: "8px",
                                    border: isUserAdmin
                                      ? "1px solid #fca5a5"
                                      : isUserFaculty
                                        ? "1px solid #fde68a"
                                        : "1px solid #bfdbfe",
                                    background: isUserAdmin
                                      ? "#fee2e2"
                                      : isUserFaculty
                                        ? "#fef3c7"
                                        : "#eff6ff",
                                    color: isUserAdmin
                                      ? "#991b1b"
                                      : isUserFaculty
                                        ? "#92400e"
                                        : "#1e40af",
                                    fontSize: "13px",
                                    fontWeight: "700",
                                    outline: "none",
                                    cursor: "pointer",
                                  }}
                                >
                                  <option value="student">Student</option>
                                  <option value="faculty">Faculty</option>
                                  <option value="admin">Administrator</option>
                                </select>
                              </td>
                              <td>
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px",
                                    color: u.isVerified ? "#10b981" : "#f59e0b",
                                    fontWeight: "600",
                                    fontSize: "12px",
                                    background: u.isVerified
                                      ? "#ecfdf5"
                                      : "#fffbeb",
                                    padding: "4px 10px",
                                    borderRadius: "9999px",
                                    border: `1px solid ${u.isVerified ? "#a7f3d0" : "#fde68a"
                                      }`,
                                  }}
                                >
                                  <span
                                    style={{
                                      width: "6px",
                                      height: "6px",
                                      borderRadius: "50%",
                                      background: u.isVerified
                                        ? "#10b981"
                                        : "#f59e0b",
                                    }}
                                  ></span>
                                  {u.isVerified
                                    ? "Verified Active"
                                    : "Pending Verification"}
                                </span>
                              </td>
                              <td>
                                <button
                                  className="delete-student-btn"
                                  onClick={() => handleDeleteUser(u._id)}
                                  title="Delete Account"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                    ) : (
                      <tr>
                        <td
                          colSpan="5"
                          style={{
                            textAlign: "center",
                            padding: "24px",
                            color: "#64748b",
                          }}
                        >
                          No matching user accounts found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MAIN GRID PANELS */}
          <div className="dashboard-grid">
            {/* LEFT PANEL: REAL RECENT ACTIVITY */}
            <div className="dashboard-panel">
              <div className="panel-header">
                <div>
                  <h2>Recent Activity</h2>
                  <p>Live updates from courses, placements, and events</p>
                </div>
                <Link
                  to="/dashboard/events"
                  style={{
                    fontSize: "13px",
                    color: "#2563eb",
                    fontWeight: "600",
                  }}
                >
                  View Events →
                </Link>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                {loadingStats ? (
                  <p style={{ color: "#64748b", fontSize: "13px" }}>
                    Loading recent activity...
                  </p>
                ) : recentActivities.length === 0 ? (
                  <div
                    style={{
                      padding: "24px",
                      textAlign: "center",
                      color: "#64748b",
                      fontSize: "14px",
                      background: "#f8fafc",
                      borderRadius: "10px",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    No recent activity recorded yet.
                  </div>
                ) : (
                  recentActivities.map((act) => (
                    <div
                      key={act.id}
                      style={{
                        padding: "14px 16px",
                        borderRadius: "10px",
                        background: "#f8fafc",
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: "4px",
                          gap: "8px",
                        }}
                      >
                        <strong
                          style={{ fontSize: "14px", color: "#0f172a" }}
                        >
                          {act.title}
                        </strong>
                        <span
                          style={{
                            fontSize: "12px",
                            color: "#64748b",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {formatTimeAgo(act.createdAt)}
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: "13px",
                          color: "#475569",
                          margin: 0,
                        }}
                      >
                        {act.subtitle}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* RIGHT QUICK ACTIONS PANEL */}
            <div className="dashboard-panel">
              <div className="panel-header">
                <div>
                  <h2>Quick Actions</h2>
                  <p>Frequently used tools</p>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                {(isAdmin || isFaculty) && (
                  <Link
                    to="/dashboard/students"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "14px",
                      background: "#eff6ff",
                      borderRadius: "10px",
                      color: "#1d4ed8",
                      fontWeight: "600",
                      fontSize: "14px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <Users size={18} />
                      <span>Manage Students</span>
                    </div>
                    <ArrowUpRight size={16} />
                  </Link>
                )}

                <Link
                  to="/dashboard/academics"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "14px",
                    background: "#f5f3ff",
                    borderRadius: "10px",
                    color: "#6d28d9",
                    fontWeight: "600",
                    fontSize: "14px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <GraduationCap size={18} />
                    <span>Academic Records</span>
                  </div>
                  <ArrowUpRight size={16} />
                </Link>

                <Link
                  to="/dashboard/placements"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "14px",
                    background: "#ecfdf5",
                    borderRadius: "10px",
                    color: "#047857",
                    fontWeight: "600",
                    fontSize: "14px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <BriefcaseBusiness size={18} />
                    <span>Placement Portal</span>
                  </div>
                  <ArrowUpRight size={16} />
                </Link>

                <Link
                  to="/dashboard/events"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "14px",
                    background: "#fff7ed",
                    borderRadius: "10px",
                    color: "#c2410c",
                    fontWeight: "600",
                    fontSize: "14px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <CalendarDays size={18} />
                    <span>Campus Events</span>
                  </div>
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Dashboard;
