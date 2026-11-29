import { useState, useEffect, useCallback } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Plus,
  Search,
  X,
  MapPin,
  Clock,
  Users,
  Edit2,
  Trash2,
  CheckCircle,
  XCircle,
  Loader2,
  AlertTriangle,
  Filter,
  UserCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { toast } from "sonner";
import {
  fetchEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  registerForEvent,
  cancelEventRegistration,
  fetchMyRegistrations,
  clearEventError,
  clearEventSuccess,
} from "../redux/slices/eventSlice";

const EVENT_TYPES = [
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

const STATUS_OPTIONS = ["upcoming", "ongoing", "completed", "cancelled"];

const EMPTY_FORM = {
  title: "",
  description: "",
  eventType: "Workshop",
  organizer: "",
  venue: "",
  startDate: "",
  endDate: "",
  registrationDeadline: "",
  capacity: "",
  status: "upcoming",
};

function Events() {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const {
    list: events,
    upcomingCount,
    myRegistrations,
    loading,
    registering,
    error,
    successMessage,
  } = useSelector((state) => state.events);

  const role = (user?.role || "student").toLowerCase();
  const canManage =
    role === "admin" || role === "administrator" || role === "faculty";

  const [showForm, setShowForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
  const [activeTab, setActiveTab] = useState("all"); // "all" | "my-registrations"

  // Fetch events on mount and when filters change
  const loadEvents = useCallback(() => {
    const params = {};
    if (search) params.search = search;
    if (typeFilter) params.type = typeFilter;
    dispatch(fetchEvents(params));
  }, [dispatch, search, typeFilter]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (activeTab === "my-registrations") {
      dispatch(fetchMyRegistrations());
    }
  }, [dispatch, activeTab]);

  // Handle toast notifications
  useEffect(() => {
    if (successMessage) {
      toast.success(successMessage);
      dispatch(clearEventSuccess());
    }
  }, [successMessage, dispatch]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearEventError());
    }
  }, [error, dispatch]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const openCreateForm = () => {
    setEditingEvent(null);
    setFormData(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (ev) => {
    setEditingEvent(ev);
    setFormData({
      title: ev.title || "",
      description: ev.description || "",
      eventType: ev.eventType || "Workshop",
      organizer: ev.organizer || "",
      venue: ev.venue || "",
      startDate: ev.startDate ? ev.startDate.slice(0, 16) : "",
      endDate: ev.endDate ? ev.endDate.slice(0, 16) : "",
      registrationDeadline: ev.registrationDeadline
        ? ev.registrationDeadline.slice(0, 16)
        : "",
      capacity: ev.capacity ?? "",
      status: ev.status || "upcoming",
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const payload = {
      ...formData,
      capacity: formData.capacity === "" ? null : Number(formData.capacity),
      endDate: formData.endDate || null,
      registrationDeadline: formData.registrationDeadline || null,
    };

    if (editingEvent) {
      await dispatch(updateEvent({ id: editingEvent._id, payload }));
    } else {
      await dispatch(createEvent(payload));
    }

    setShowForm(false);
    setEditingEvent(null);
    setFormData(EMPTY_FORM);
    loadEvents();
  };

  const handleDelete = async (id) => {
    await dispatch(deleteEvent(id));
    setShowDeleteConfirm(null);
    loadEvents();
  };

  const handleRegister = async (eventId) => {
    await dispatch(registerForEvent(eventId));
    loadEvents();
  };

  const handleCancelRegistration = async (eventId) => {
    await dispatch(cancelEventRegistration(eventId));
    if (activeTab === "my-registrations") {
      dispatch(fetchMyRegistrations());
    }
    loadEvents();
  };

  const isRegisteredForEvent = (eventId) => {
    return myRegistrations.some(
      (r) => (r.event?._id || r.event) === eventId && r.status === "registered"
    );
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "upcoming":
        return { bg: "#f0fdf4", color: "#15803d" };
      case "ongoing":
        return { bg: "#eff6ff", color: "#1d4ed8" };
      case "completed":
        return { bg: "#f1f5f9", color: "#475569" };
      case "cancelled":
        return { bg: "#fef2f2", color: "#b91c1c" };
      default:
        return { bg: "#f1f5f9", color: "#475569" };
    }
  };

  // Load registrations on mount so isRegisteredForEvent works immediately
  useEffect(() => {
    dispatch(fetchMyRegistrations());
  }, [dispatch]);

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

          {canManage && (
            <button className="add-student-btn" onClick={openCreateForm}>
              <Plus size={18} />
              Publish Event
            </button>
          )}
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
            <span className="dashboard-badge">CAMPUS ACTIVITIES</span>
            <h1
              style={{
                fontSize: "28px",
                fontWeight: "800",
                color: "#0f172a",
                marginTop: "4px",
              }}
            >
              Events & Workshops
            </h1>
            <p
              style={{ color: "#64748b", fontSize: "15px", marginTop: "4px" }}
            >
              Stay updated with institution tech fests, seminars, academic
              workshops, and student activities.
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
            <CalendarDays size={28} className="text-orange-600" />
            <div>
              <strong
                style={{
                  display: "block",
                  fontSize: "22px",
                  color: "#0f172a",
                  lineHeight: "1",
                }}
              >
                {upcomingCount}
              </strong>
              <span
                style={{
                  fontSize: "12px",
                  color: "#64748b",
                  fontWeight: "600",
                }}
              >
                Upcoming Events
              </span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: "flex",
            gap: "8px",
            marginBottom: "20px",
          }}
        >
          <button
            onClick={() => setActiveTab("all")}
            style={{
              padding: "8px 20px",
              borderRadius: "8px",
              border: "1px solid #e2e8f0",
              background: activeTab === "all" ? "#0f172a" : "#ffffff",
              color: activeTab === "all" ? "#ffffff" : "#475569",
              fontWeight: "600",
              fontSize: "14px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <CalendarDays size={15} />
            All Events
          </button>
          <button
            onClick={() => setActiveTab("my-registrations")}
            style={{
              padding: "8px 20px",
              borderRadius: "8px",
              border: "1px solid #e2e8f0",
              background:
                activeTab === "my-registrations" ? "#0f172a" : "#ffffff",
              color:
                activeTab === "my-registrations" ? "#ffffff" : "#475569",
              fontWeight: "600",
              fontSize: "14px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <UserCheck size={15} />
            My Registrations
          </button>
        </div>

        {/* Search & Filter (only for All Events tab) */}
        {activeTab === "all" && (
          <div
            style={{
              display: "flex",
              gap: "12px",
              marginBottom: "24px",
              flexWrap: "wrap",
            }}
          >
            <div
              className="dashboard-search"
              style={{
                flex: "1",
                minWidth: "280px",
                maxWidth: "480px",
                padding: "10px 18px",
              }}
            >
              <Search size={18} />
              <input
                type="text"
                placeholder="Search event title, venue, organizer..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <Filter size={16} style={{ color: "#64748b" }} />
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                style={{
                  padding: "10px 14px",
                  borderRadius: "8px",
                  border: "1px solid #e2e8f0",
                  fontSize: "14px",
                  color: "#334155",
                  background: "#ffffff",
                  cursor: "pointer",
                  outline: "none",
                }}
              >
                <option value="">All Types</option>
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading && (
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
            Loading events...
          </div>
        )}

        {/* All Events Tab */}
        {!loading && activeTab === "all" && (
          <>
            {events.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "60px 20px",
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <CalendarDays
                  size={48}
                  style={{ color: "#cbd5e1", margin: "0 auto 16px" }}
                />
                <h3
                  style={{
                    fontSize: "18px",
                    fontWeight: "700",
                    color: "#334155",
                    marginBottom: "8px",
                  }}
                >
                  No Events Found
                </h3>
                <p style={{ color: "#64748b", fontSize: "14px" }}>
                  {search || typeFilter
                    ? "Try adjusting your search or filters."
                    : "No campus events have been published yet."}
                </p>
              </div>
            ) : (
              <div className="cards-grid">
                {events.map((ev) => {
                  const statusStyle = getStatusColor(ev.status);
                  const registered = isRegisteredForEvent(ev._id);
                  const canRegister =
                    ev.status === "upcoming" || ev.status === "ongoing";

                  return (
                    <div key={ev._id} className="feature-card">
                      {/* Type & Date row */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: "12px",
                        }}
                      >
                        <span
                          style={{
                            background: "#fff7ed",
                            color: "#c2410c",
                            padding: "4px 10px",
                            borderRadius: "20px",
                            fontWeight: "700",
                            fontSize: "12px",
                          }}
                        >
                          {ev.eventType}
                        </span>
                        <span
                          style={{
                            background: statusStyle.bg,
                            color: statusStyle.color,
                            padding: "4px 10px",
                            borderRadius: "20px",
                            fontWeight: "700",
                            fontSize: "11px",
                            textTransform: "capitalize",
                          }}
                        >
                          {ev.status}
                        </span>
                      </div>

                      {/* Title */}
                      <h3
                        style={{
                          fontSize: "18px",
                          fontWeight: "800",
                          color: "#0f172a",
                          marginBottom: "6px",
                        }}
                      >
                        {ev.title}
                      </h3>

                      {ev.description && (
                        <p
                          style={{
                            fontSize: "13px",
                            color: "#64748b",
                            marginBottom: "10px",
                            lineHeight: "1.5",
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {ev.description}
                        </p>
                      )}

                      {/* Info rows */}
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "6px",
                          fontSize: "13px",
                          color: "#475569",
                          marginBottom: "16px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <Clock size={14} />
                          {formatDate(ev.startDate)}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <MapPin size={14} />
                          {ev.venue}
                        </div>
                        {ev.capacity && (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                            }}
                          >
                            <Users size={14} />
                            Capacity: {ev.capacity}
                          </div>
                        )}
                      </div>

                      {/* Organizer */}
                      <div
                        style={{
                          borderTop: "1px solid #f1f5f9",
                          paddingTop: "12px",
                          fontSize: "12px",
                          color: "#64748b",
                          marginBottom: "12px",
                        }}
                      >
                        Organized by:{" "}
                        <strong style={{ color: "#0f172a" }}>
                          {ev.organizer}
                        </strong>
                      </div>

                      {/* Action buttons */}
                      <div
                        style={{
                          display: "flex",
                          gap: "8px",
                          flexWrap: "wrap",
                        }}
                      >
                        {/* Register / Cancel registration */}
                        {canRegister && !canManage && (
                          <>
                            {registered ? (
                              <button
                                onClick={() =>
                                  handleCancelRegistration(ev._id)
                                }
                                disabled={registering}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  padding: "6px 14px",
                                  borderRadius: "8px",
                                  border: "1px solid #fecaca",
                                  background: "#fef2f2",
                                  color: "#b91c1c",
                                  fontWeight: "600",
                                  fontSize: "13px",
                                  cursor: "pointer",
                                }}
                              >
                                <XCircle size={14} />
                                Cancel Registration
                              </button>
                            ) : (
                              <button
                                onClick={() => handleRegister(ev._id)}
                                disabled={registering}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                  padding: "6px 14px",
                                  borderRadius: "8px",
                                  border: "1px solid #bbf7d0",
                                  background: "#f0fdf4",
                                  color: "#15803d",
                                  fontWeight: "600",
                                  fontSize: "13px",
                                  cursor: "pointer",
                                }}
                              >
                                <CheckCircle size={14} />
                                Register
                              </button>
                            )}
                          </>
                        )}

                        {/* Edit / Delete for admins & faculty */}
                        {canManage && (
                          <>
                            <button
                              onClick={() => openEditForm(ev)}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "6px 14px",
                                borderRadius: "8px",
                                border: "1px solid #e2e8f0",
                                background: "#f8fafc",
                                color: "#334155",
                                fontWeight: "600",
                                fontSize: "13px",
                                cursor: "pointer",
                              }}
                            >
                              <Edit2 size={14} />
                              Edit
                            </button>
                            <button
                              onClick={() => setShowDeleteConfirm(ev._id)}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                padding: "6px 14px",
                                borderRadius: "8px",
                                border: "1px solid #fecaca",
                                background: "#fef2f2",
                                color: "#b91c1c",
                                fontWeight: "600",
                                fontSize: "13px",
                                cursor: "pointer",
                              }}
                            >
                              <Trash2 size={14} />
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* My Registrations Tab */}
        {!loading && activeTab === "my-registrations" && (
          <>
            {myRegistrations.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "60px 20px",
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #e2e8f0",
                }}
              >
                <UserCheck
                  size={48}
                  style={{ color: "#cbd5e1", margin: "0 auto 16px" }}
                />
                <h3
                  style={{
                    fontSize: "18px",
                    fontWeight: "700",
                    color: "#334155",
                    marginBottom: "8px",
                  }}
                >
                  No Registrations Yet
                </h3>
                <p style={{ color: "#64748b", fontSize: "14px" }}>
                  You haven&apos;t registered for any events. Browse the events
                  tab to find activities that interest you.
                </p>
              </div>
            ) : (
              <div className="cards-grid">
                {myRegistrations.map((reg) => {
                  const ev = reg.event || {};
                  const statusStyle = getStatusColor(ev.status);

                  return (
                    <div key={reg._id} className="feature-card">
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: "12px",
                        }}
                      >
                        <span
                          style={{
                            background: "#fff7ed",
                            color: "#c2410c",
                            padding: "4px 10px",
                            borderRadius: "20px",
                            fontWeight: "700",
                            fontSize: "12px",
                          }}
                        >
                          {ev.eventType || "Event"}
                        </span>
                        <span
                          style={{
                            background: statusStyle.bg,
                            color: statusStyle.color,
                            padding: "4px 10px",
                            borderRadius: "20px",
                            fontWeight: "700",
                            fontSize: "11px",
                            textTransform: "capitalize",
                          }}
                        >
                          {ev.status || "—"}
                        </span>
                      </div>

                      <h3
                        style={{
                          fontSize: "18px",
                          fontWeight: "800",
                          color: "#0f172a",
                          marginBottom: "10px",
                        }}
                      >
                        {ev.title || "Untitled Event"}
                      </h3>

                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "6px",
                          fontSize: "13px",
                          color: "#475569",
                          marginBottom: "16px",
                        }}
                      >
                        {ev.startDate && (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                            }}
                          >
                            <Clock size={14} />
                            {formatDate(ev.startDate)}
                          </div>
                        )}
                        {ev.venue && (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                            }}
                          >
                            <MapPin size={14} />
                            {ev.venue}
                          </div>
                        )}
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            color: "#15803d",
                          }}
                        >
                          <CheckCircle size={14} />
                          Registered on {formatDate(reg.registeredAt)}
                        </div>
                      </div>

                      {(ev.status === "upcoming" ||
                        ev.status === "ongoing") && (
                        <button
                          onClick={() =>
                            handleCancelRegistration(ev._id)
                          }
                          disabled={registering}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "6px 14px",
                            borderRadius: "8px",
                            border: "1px solid #fecaca",
                            background: "#fef2f2",
                            color: "#b91c1c",
                            fontWeight: "600",
                            fontSize: "13px",
                            cursor: "pointer",
                          }}
                        >
                          <XCircle size={14} />
                          Cancel Registration
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Delete Confirmation Dialog */}
        {showDeleteConfirm && (
          <div className="student-modal-overlay">
            <div
              className="student-modal"
              style={{ maxWidth: "420px" }}
            >
              <div
                style={{
                  textAlign: "center",
                  padding: "24px",
                }}
              >
                <AlertTriangle
                  size={48}
                  style={{ color: "#f59e0b", margin: "0 auto 16px" }}
                />
                <h3
                  style={{
                    fontSize: "18px",
                    fontWeight: "800",
                    color: "#0f172a",
                    marginBottom: "8px",
                  }}
                >
                  Delete Event?
                </h3>
                <p
                  style={{
                    color: "#64748b",
                    fontSize: "14px",
                    marginBottom: "24px",
                  }}
                >
                  This action cannot be undone. All registrations for this event
                  will also be removed.
                </p>
                <div
                  style={{
                    display: "flex",
                    gap: "12px",
                    justifyContent: "center",
                  }}
                >
                  <button
                    className="cancel-btn"
                    onClick={() => setShowDeleteConfirm(null)}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleDelete(showDeleteConfirm)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "10px 24px",
                      borderRadius: "8px",
                      border: "none",
                      background: "#dc2626",
                      color: "#ffffff",
                      fontWeight: "700",
                      fontSize: "14px",
                      cursor: "pointer",
                    }}
                  >
                    <Trash2 size={16} />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Create / Edit Modal */}
        {showForm && (
          <div className="student-modal-overlay">
            <div className="student-modal">
              <div className="student-modal-header">
                <div>
                  <span className="dashboard-badge">
                    {editingEvent ? "EDIT EVENT" : "CAMPUS ANNOUNCEMENT"}
                  </span>
                  <h2
                    style={{
                      fontSize: "22px",
                      fontWeight: "800",
                      color: "#0f172a",
                    }}
                  >
                    {editingEvent
                      ? "Update Campus Event"
                      : "Create Campus Event"}
                  </h2>
                </div>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setEditingEvent(null);
                  }}
                  style={{ color: "#64748b", background: "none", border: "none", cursor: "pointer" }}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="student-form-grid">
                  <div className="auth-field">
                    <label>Event Title</label>
                    <input
                      type="text"
                      name="title"
                      value={formData.title}
                      onChange={handleChange}
                      placeholder="e.g. AI Hackathon"
                      required
                    />
                  </div>
                  <div className="auth-field">
                    <label>Event Type</label>
                    <select
                      name="eventType"
                      value={formData.eventType}
                      onChange={handleChange}
                      required
                      style={{
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                        fontSize: "14px",
                        width: "100%",
                      }}
                    >
                      {EVENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="auth-field">
                    <label>Organizer</label>
                    <input
                      type="text"
                      name="organizer"
                      value={formData.organizer}
                      onChange={handleChange}
                      placeholder="e.g. Department of CS"
                      required
                    />
                  </div>
                  <div className="auth-field">
                    <label>Venue Location</label>
                    <input
                      type="text"
                      name="venue"
                      value={formData.venue}
                      onChange={handleChange}
                      placeholder="e.g. Auditorium"
                      required
                    />
                  </div>
                  <div className="auth-field">
                    <label>Start Date & Time</label>
                    <input
                      type="datetime-local"
                      name="startDate"
                      value={formData.startDate}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  <div className="auth-field">
                    <label>End Date & Time (optional)</label>
                    <input
                      type="datetime-local"
                      name="endDate"
                      value={formData.endDate}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="auth-field">
                    <label>Registration Deadline (optional)</label>
                    <input
                      type="datetime-local"
                      name="registrationDeadline"
                      value={formData.registrationDeadline}
                      onChange={handleChange}
                    />
                  </div>
                  <div className="auth-field">
                    <label>Capacity (optional)</label>
                    <input
                      type="number"
                      name="capacity"
                      value={formData.capacity}
                      onChange={handleChange}
                      placeholder="e.g. 100"
                      min="1"
                    />
                  </div>
                  {editingEvent && (
                    <div className="auth-field">
                      <label>Status</label>
                      <select
                        name="status"
                        value={formData.status}
                        onChange={handleChange}
                        style={{
                          padding: "10px 14px",
                          borderRadius: "8px",
                          border: "1px solid #e2e8f0",
                          fontSize: "14px",
                          width: "100%",
                        }}
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s.charAt(0).toUpperCase() + s.slice(1)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="auth-field" style={{ marginTop: "16px" }}>
                  <label>Description (optional)</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Describe the event..."
                    rows={3}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      fontSize: "14px",
                      resize: "vertical",
                      fontFamily: "inherit",
                    }}
                  />
                </div>

                <div className="student-form-actions">
                  <button
                    type="button"
                    className="cancel-btn"
                    onClick={() => {
                      setShowForm(false);
                      setEditingEvent(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="add-student-btn"
                    disabled={loading}
                  >
                    {loading ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <Plus size={18} />
                    )}
                    {editingEvent ? "Update Event" : "Publish Event"}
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

export default Events;
