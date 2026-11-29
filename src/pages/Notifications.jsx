import { useState, useEffect, useCallback } from "react";
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Loader2,
  Filter,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { toast } from "sonner";
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  clearReadNotifications,
  clearNotificationError,
  clearNotificationSuccess,
} from "../redux/slices/notificationSlice";

const NOTIFICATION_TYPES = [
  { value: "", label: "All Types" },
  { value: "course", label: "Course" },
  { value: "placement", label: "Placement" },
  { value: "event", label: "Event" },
  { value: "academic", label: "Academic" },
  { value: "system", label: "System" },
];

const TYPE_BADGE_STYLES = {
  course: { bg: "#eff6ff", color: "#1d4ed8" },
  placement: { bg: "#f0fdf4", color: "#15803d" },
  event: { bg: "#fff7ed", color: "#c2410c" },
  academic: { bg: "#faf5ff", color: "#7e22ce" },
  system: { bg: "#f1f5f9", color: "#475569" },
};

function Notifications() {
  const dispatch = useDispatch();
  const { list, unreadCount, pagination, loading, error, successMessage } =
    useSelector((state) => state.notifications);

  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);

  const loadNotifications = useCallback(() => {
    const params = { page, limit: 10 };
    if (typeFilter) params.type = typeFilter;
    dispatch(fetchNotifications(params));
  }, [dispatch, page, typeFilter]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (successMessage) {
      toast.success(successMessage);
      dispatch(clearNotificationSuccess());
    }
  }, [successMessage, dispatch]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearNotificationError());
    }
  }, [error, dispatch]);

  const handleFilterChange = (e) => {
    setTypeFilter(e.target.value);
    setPage(1);
  };

  const handleMarkRead = (id) => {
    dispatch(markNotificationRead(id));
  };

  const handleMarkAllRead = () => {
    dispatch(markAllNotificationsRead());
  };

  const handleDelete = (id) => {
    dispatch(deleteNotification(id));
  };

  const handleClearRead = () => {
    dispatch(clearReadNotifications());
  };

  const formatTimestamp = (dateStr) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const hasReadItems = list.some((item) => item.isRead);

  return (
    <div className="dashboard-content">
      <div style={{ maxWidth: "900px", margin: "0 auto" }}>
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

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              className="secondary-hero-btn"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || loading}
              style={{
                fontSize: "13px",
                padding: "6px 12px",
                opacity: unreadCount === 0 ? 0.5 : 1,
                cursor: unreadCount === 0 ? "not-allowed" : "pointer",
              }}
            >
              <CheckCheck size={14} /> Mark All Read
            </button>
            <button
              className="secondary-hero-btn"
              onClick={handleClearRead}
              disabled={!hasReadItems || loading}
              style={{
                fontSize: "13px",
                padding: "6px 12px",
                color: "#ef4444",
                opacity: !hasReadItems ? 0.5 : 1,
                cursor: !hasReadItems ? "not-allowed" : "pointer",
              }}
            >
              <Trash2 size={14} /> Clear Read
            </button>
          </div>
        </div>

        {/* Main Panel */}
        <div className="dashboard-panel">
          <div
            className="panel-header"
            style={{ flexWrap: "wrap", gap: "16px" }}
          >
            <div>
              <span className="dashboard-badge">SYSTEM ALERTS</span>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginTop: "4px",
                }}
              >
                <h1
                  style={{
                    fontSize: "24px",
                    fontWeight: "800",
                    color: "#0f172a",
                  }}
                >
                  Notifications
                </h1>
                {unreadCount > 0 && (
                  <span
                    style={{
                      background: "#2563eb",
                      color: "#ffffff",
                      padding: "2px 10px",
                      borderRadius: "999px",
                      fontSize: "12px",
                      fontWeight: "700",
                    }}
                  >
                    {unreadCount} Unread
                  </span>
                )}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <Filter size={16} style={{ color: "#64748b" }} />
              <select
                value={typeFilter}
                onChange={handleFilterChange}
                aria-label="Filter notifications by type"
                style={{
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #e2e8f0",
                  fontSize: "13px",
                  color: "#334155",
                  background: "#ffffff",
                  cursor: "pointer",
                  outline: "none",
                }}
              >
                {NOTIFICATION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <Bell size={22} className="text-blue-600" />
            </div>
          </div>

          {/* Error banner */}
          {error && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "12px 16px",
                borderRadius: "10px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#b91c1c",
                fontSize: "13px",
                marginTop: "16px",
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Loading state */}
          {loading ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                padding: "48px 0",
                color: "#64748b",
                gap: "10px",
                fontSize: "14px",
              }}
            >
              <Loader2 size={20} className="animate-spin" />
              Loading notifications...
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                marginTop: "20px",
              }}
            >
              {list.length > 0 ? (
                list.map((item) => {
                  const typeStyle =
                    TYPE_BADGE_STYLES[item.type] || TYPE_BADGE_STYLES.system;

                  return (
                    <div
                      key={item._id}
                      style={{
                        padding: "16px",
                        borderRadius: "12px",
                        background: !item.isRead ? "#eff6ff" : "#f8fafc",
                        border: `1px solid ${
                          !item.isRead ? "#bfdbfe" : "#e2e8f0"
                        }`,
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: "12px",
                      }}
                    >
                      <div style={{ flexGrow: 1 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            marginBottom: "6px",
                            flexWrap: "wrap",
                          }}
                        >
                          <strong
                            style={{ fontSize: "15px", color: "#0f172a" }}
                          >
                            {item.title}
                          </strong>
                          <span
                            style={{
                              background: typeStyle.bg,
                              color: typeStyle.color,
                              padding: "2px 8px",
                              borderRadius: "10px",
                              fontSize: "11px",
                              fontWeight: "700",
                              textTransform: "capitalize",
                            }}
                          >
                            {item.type}
                          </span>
                          {!item.isRead && (
                            <span
                              style={{
                                background: "#2563eb",
                                color: "#ffffff",
                                padding: "2px 8px",
                                borderRadius: "10px",
                                fontSize: "10px",
                                fontWeight: "700",
                              }}
                            >
                              NEW
                            </span>
                          )}
                        </div>
                        <p
                          style={{
                            fontSize: "13px",
                            color: "#475569",
                            margin: 0,
                            lineHeight: "1.5",
                          }}
                        >
                          {item.message}
                        </p>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "flex-end",
                          gap: "8px",
                          flexShrink: 0,
                        }}
                      >
                        <span
                          style={{
                            fontSize: "12px",
                            color: "#64748b",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {formatTimestamp(item.createdAt)}
                        </span>

                        <div style={{ display: "flex", gap: "6px" }}>
                          {!item.isRead && (
                            <button
                              onClick={() => handleMarkRead(item._id)}
                              title="Mark as read"
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "4px",
                                padding: "4px 8px",
                                borderRadius: "6px",
                                border: "1px solid #bfdbfe",
                                background: "#ffffff",
                                color: "#2563eb",
                                fontSize: "12px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              <Check size={13} />
                              Read
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(item._id)}
                            title="Delete notification"
                            style={{
                              display: "flex",
                              alignItems: "center",
                              padding: "4px 8px",
                              borderRadius: "6px",
                              border: "1px solid #fecaca",
                              background: "#ffffff",
                              color: "#dc2626",
                              fontSize: "12px",
                              cursor: "pointer",
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div
                  style={{
                    textAlign: "center",
                    padding: "40px 20px",
                    color: "#64748b",
                  }}
                >
                  <Bell
                    size={36}
                    style={{ color: "#cbd5e1", margin: "0 auto 12px" }}
                  />
                  <p style={{ margin: 0, fontWeight: "600", color: "#334155" }}>
                    No notifications at this time.
                  </p>
                  <p style={{ margin: "4px 0 0", fontSize: "13px" }}>
                    {typeFilter
                      ? "Try switching the filter to see other notifications."
                      : "Updates about courses, placements, and events will appear here."}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Pagination */}
          {pagination.pages > 1 && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "12px",
                marginTop: "24px",
                paddingTop: "16px",
                borderTop: "1px solid #e2e8f0",
              }}
            >
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="secondary-hero-btn"
                style={{
                  padding: "6px 12px",
                  fontSize: "13px",
                  opacity: page <= 1 ? 0.5 : 1,
                }}
              >
                <ChevronLeft size={15} />
                Prev
              </button>
              <span style={{ fontSize: "13px", color: "#475569" }}>
                Page {pagination.page} of {pagination.pages}
              </span>
              <button
                onClick={() =>
                  setPage((p) => Math.min(pagination.pages, p + 1))
                }
                disabled={page >= pagination.pages}
                className="secondary-hero-btn"
                style={{
                  padding: "6px 12px",
                  fontSize: "13px",
                  opacity: page >= pagination.pages ? 0.5 : 1,
                }}
              >
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Notifications;
