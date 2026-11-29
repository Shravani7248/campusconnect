import { useState, useEffect } from "react";
import {
  ArrowLeft,
  User,
  Bell,
  Shield,
  Save,
  Lock,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { toast } from "sonner";
import {
  getMe,
  updateProfile,
  changePassword,
  clearAuthError,
  clearAuthSuccess,
} from "../redux/slices/authSlice";

const DEFAULT_PREFS = {
  emailNotifications: true,
  courseNotifications: true,
  placementNotifications: true,
  eventNotifications: true,
  systemNotifications: true,
};

function Settings() {
  const dispatch = useDispatch();
  const { user, loading, error, successMessage } = useSelector(
    (state) => state.auth
  );

  const [initialLoading, setInitialLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [profileError, setProfileError] = useState("");

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordError, setPasswordError] = useState("");

  // Load actual user profile and preferences from MongoDB on mount
  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        await dispatch(getMe()).unwrap();
      } catch {
        // Error handled by authSlice / ProtectedRoute
      } finally {
        if (active) setInitialLoading(false);
      }
    };
    loadProfile();
    return () => {
      active = false;
    };
  }, [dispatch]);

  // Sync local form state whenever Redux user updates
  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setEmail(user.email || "");
      setPrefs({
        emailNotifications:
          user.notificationPreferences?.emailNotifications ?? true,
        courseNotifications:
          user.notificationPreferences?.courseNotifications ?? true,
        placementNotifications:
          user.notificationPreferences?.placementNotifications ?? true,
        eventNotifications:
          user.notificationPreferences?.eventNotifications ?? true,
        systemNotifications:
          user.notificationPreferences?.systemNotifications ?? true,
      });
    }
  }, [user]);

  useEffect(() => {
    if (successMessage) {
      toast.success(successMessage);
      dispatch(clearAuthSuccess());
    }
  }, [successMessage, dispatch]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearAuthError());
    }
  }, [error, dispatch]);

  const handlePrefChange = (e) => {
    const { name: prefName, checked } = e.target;
    setPrefs((prev) => ({
      ...prev,
      [prefName]: checked,
    }));
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileError("");

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setProfileError("Full name must be between 2 and 100 characters.");
      return;
    }

    try {
      await dispatch(
        updateProfile({
          name: trimmedName,
          notificationPreferences: prefs,
        })
      ).unwrap();
    } catch (err) {
      setProfileError(
        typeof err === "string" ? err : "Failed to save profile settings."
      );
    }
  };

  const handlePasswordChangeInput = (e) => {
    const { name: fieldName, value } = e.target;
    setPasswordForm((prev) => ({ ...prev, [fieldName]: value }));
    setPasswordError("");
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError("");

    if (!passwordForm.currentPassword || !passwordForm.newPassword) {
      setPasswordError("Both current and new passwords are required.");
      return;
    }

    if (passwordForm.newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters long.");
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    if (passwordForm.currentPassword === passwordForm.newPassword) {
      setPasswordError(
        "New password must be different from your current password."
      );
      return;
    }

    try {
      await dispatch(
        changePassword({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        })
      ).unwrap();
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    } catch (err) {
      setPasswordError(
        typeof err === "string" ? err : "Failed to change password."
      );
    }
  };

  return (
    <div className="dashboard-content">
      <div style={{ maxWidth: "800px", margin: "0 auto" }}>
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
        </div>

        {/* Profile & Notification Preferences */}
        <div className="dashboard-panel" style={{ marginBottom: "24px" }}>
          <div className="panel-header">
            <div>
              <span className="dashboard-badge">PREFERENCES</span>
              <h1
                style={{
                  fontSize: "24px",
                  fontWeight: "800",
                  color: "#0f172a",
                  marginTop: "4px",
                }}
              >
                Account Settings
              </h1>
            </div>
          </div>

          {initialLoading ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                padding: "40px 0",
                color: "#64748b",
                gap: "10px",
              }}
            >
              <Loader2 size={20} className="animate-spin" />
              Loading your profile...
            </div>
          ) : (
            <form onSubmit={handleProfileSave} style={{ marginTop: "24px" }}>
              {profileError && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "12px 16px",
                    backgroundColor: "#fef2f2",
                    border: "1px solid #fecaca",
                    borderRadius: "10px",
                    color: "#b91c1c",
                    fontSize: "13px",
                    marginBottom: "16px",
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{profileError}</span>
                </div>
              )}

              <div className="auth-field">
                <label>
                  <User
                    size={14}
                    style={{ display: "inline", marginRight: "6px" }}
                  />
                  Full Name
                </label>
                <input
                  type="text"
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                />
              </div>

              <div className="auth-field">
                <label>Email Address</label>
                <input
                  type="email"
                  name="email"
                  value={email}
                  disabled
                  style={{ background: "#f1f5f9", cursor: "not-allowed" }}
                />
                <small style={{ fontSize: "11px", color: "#64748b" }}>
                  Email address is verified and tied to your account identity.
                </small>
              </div>

              <div
                style={{
                  margin: "24px 0",
                  borderTop: "1px solid #e2e8f0",
                  paddingTop: "20px",
                }}
              >
                <h3
                  style={{
                    fontSize: "16px",
                    fontWeight: "700",
                    color: "#0f172a",
                    marginBottom: "12px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <Bell size={16} />
                  Notification Preferences
                </h3>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      fontSize: "14px",
                      color: "#334155",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="emailNotifications"
                      checked={prefs.emailNotifications}
                      onChange={handlePrefChange}
                    />
                    <span>
                      Email notifications (enrollment confirmations and updates)
                    </span>
                  </label>

                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      fontSize: "14px",
                      color: "#334155",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="courseNotifications"
                      checked={prefs.courseNotifications}
                      onChange={handlePrefChange}
                    />
                    <span>
                      Course notifications (enrollments and academic updates)
                    </span>
                  </label>

                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      fontSize: "14px",
                      color: "#334155",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="placementNotifications"
                      checked={prefs.placementNotifications}
                      onChange={handlePrefChange}
                    />
                    <span>
                      Placement notifications (drive applications and status)
                    </span>
                  </label>

                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      fontSize: "14px",
                      color: "#334155",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="eventNotifications"
                      checked={prefs.eventNotifications}
                      onChange={handlePrefChange}
                    />
                    <span>
                      Event notifications (registrations and campus activities)
                    </span>
                  </label>

                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      fontSize: "14px",
                      color: "#334155",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="systemNotifications"
                      checked={prefs.systemNotifications}
                      onChange={handlePrefChange}
                    />
                    <span>
                      System notifications (important announcements and alerts)
                    </span>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                className="add-student-btn"
                disabled={loading}
                style={{ width: "100%", justifyContent: "center" }}
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Save size={18} />
                )}
                Save Settings
              </button>
            </form>
          )}
        </div>

        {/* Security / Change Password */}
        {!initialLoading && user?.authProvider !== "google" && (
          <div className="dashboard-panel">
            <div className="panel-header">
              <div>
                <span className="dashboard-badge">SECURITY</span>
                <h2
                  style={{
                    fontSize: "20px",
                    fontWeight: "800",
                    color: "#0f172a",
                    marginTop: "4px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <Shield size={18} />
                  Change Password
                </h2>
              </div>
            </div>

            <form
              onSubmit={handlePasswordSubmit}
              style={{ marginTop: "20px" }}
            >
              {passwordError && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "12px 16px",
                    backgroundColor: "#fef2f2",
                    border: "1px solid #fecaca",
                    borderRadius: "10px",
                    color: "#b91c1c",
                    fontSize: "13px",
                    marginBottom: "16px",
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{passwordError}</span>
                </div>
              )}

              <div className="auth-field">
                <label>
                  <Lock
                    size={14}
                    style={{ display: "inline", marginRight: "6px" }}
                  />
                  Current Password
                </label>
                <input
                  type="password"
                  name="currentPassword"
                  value={passwordForm.currentPassword}
                  onChange={handlePasswordChangeInput}
                  placeholder="Enter current password"
                  required
                />
              </div>

              <div className="auth-field">
                <label>New Password</label>
                <input
                  type="password"
                  name="newPassword"
                  value={passwordForm.newPassword}
                  onChange={handlePasswordChangeInput}
                  placeholder="Minimum 6 characters"
                  minLength={6}
                  required
                />
              </div>

              <div className="auth-field">
                <label>Confirm New Password</label>
                <input
                  type="password"
                  name="confirmPassword"
                  value={passwordForm.confirmPassword}
                  onChange={handlePasswordChangeInput}
                  placeholder="Re-enter new password"
                  minLength={6}
                  required
                />
              </div>

              <button
                type="submit"
                className="add-student-btn"
                disabled={loading}
                style={{ width: "100%", justifyContent: "center" }}
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Lock size={18} />
                )}
                Update Password
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default Settings;
