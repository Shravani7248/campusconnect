import { useEffect, useState } from "react";
import { ArrowLeft, BriefcaseBusiness, Plus, Search, X, CheckCircle, Pencil, Trash2, CalendarClock } from "lucide-react";
import { Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import {
  fetchPlacements,
  createPlacement,
  updatePlacement,
  deletePlacement,
  applyToPlacement,
  fetchMyApplications,
  clearPlacementError,
  clearPlacementSuccess,
} from "../redux/slices/placementSlice";

const emptyDrive = {
  companyName: "",
  role: "",
  description: "",
  location: "",
  package: "",
  applicationDeadline: "",
  eligibilityCriteria: "",
  minimumCGPA: "",
  eligibleDepartments: "",
  requiredSkills: "",
  applicationStatus: "open",
};

const formatDate = (value) => {
  if (!value) return "No deadline";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "No deadline" : date.toLocaleDateString();
};

const isDriveApplyable = (drive) => {
  if (drive.applicationStatus !== "open") return false;
  if (!drive.applicationDeadline) return true;
  const deadline = new Date(drive.applicationDeadline);
  return !Number.isNaN(deadline.getTime()) && deadline >= new Date();
};

const statusColor = (status) => {
  switch (status) {
    case "accepted":
      return { background: "#ecfdf5", color: "#047857" };
    case "shortlisted":
      return { background: "#eff6ff", color: "#1d4ed8" };
    case "rejected":
      return { background: "#fef2f2", color: "#b91c1c" };
    case "under_review":
      return { background: "#fef3c7", color: "#92400e" };
    default:
      return { background: "#f1f5f9", color: "#475569" };
  }
};

function Placements() {
  const dispatch = useDispatch();
  const { list, openCount, myApplications, loading, applying, error, successMessage } = useSelector(
    (state) => state.placements
  );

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
  const isStudent = role === "student";
  const canManage = role === "admin" || role === "administrator" || role === "faculty";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyDrive);
  const [formError, setFormError] = useState("");
  const [applyTarget, setApplyTarget] = useState(null);
  const [resumeUrl, setResumeUrl] = useState("");
  const [showMyApplications, setShowMyApplications] = useState(false);

  useEffect(() => {
    dispatch(fetchPlacements());
    if (isStudent) dispatch(fetchMyApplications());
  }, [dispatch, isStudent]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearPlacementError());
    }
  }, [error, dispatch]);

  useEffect(() => {
    if (successMessage) {
      toast.success(successMessage);
      dispatch(clearPlacementSuccess());
    }
  }, [successMessage, dispatch]);

  const appliedIds = new Set(
    myApplications.map((a) => a.placement?._id || a.placement).filter(Boolean)
  );

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyDrive);
    setFormError("");
    setShowForm(true);
  };

  const openEdit = (drive) => {
    setEditingId(drive._id);
    setForm({
      companyName: drive.companyName || "",
      role: drive.role || "",
      description: drive.description || "",
      location: drive.location || "",
      package: drive.package || "",
      applicationDeadline: drive.applicationDeadline ? String(drive.applicationDeadline).slice(0, 10) : "",
      eligibilityCriteria: drive.eligibilityCriteria || "",
      minimumCGPA: drive.minimumCGPA ?? "",
      eligibleDepartments: (drive.eligibleDepartments || []).join(", "),
      requiredSkills: (drive.requiredSkills || []).join(", "),
      applicationStatus: drive.applicationStatus || "open",
    });
    setFormError("");
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormError("");
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const result = editingId
      ? await dispatch(updatePlacement({ id: editingId, payload: form }))
      : await dispatch(createPlacement(form));

    const action = editingId ? updatePlacement : createPlacement;
    if (action.fulfilled.match(result)) closeForm();
    else setFormError(result.payload || "Failed to save placement drive.");
  };

  const handleDelete = (drive) => {
    const confirmed = window.confirm(
      `Delete the ${drive.companyName} drive? All applications for it will also be removed.`
    );
    if (!confirmed) return;
    dispatch(deletePlacement(drive._id));
  };

  const openApply = (drive) => {
    setApplyTarget(drive);
    setResumeUrl("");
  };

  const confirmApply = async () => {
    if (!applyTarget) return;
    const result = await dispatch(
      applyToPlacement({ id: applyTarget._id, resumeUrl })
    );
    if (applyToPlacement.fulfilled.match(result)) {
      setApplyTarget(null);
      setResumeUrl("");
    }
  };

  const filtered = list.filter((d) => {
    const matchesSearch = `${d.companyName} ${d.role} ${d.location}`
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesStatus = !statusFilter || d.applicationStatus === statusFilter;
    return matchesSearch && matchesStatus;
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
              Add Placement Drive
            </button>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "32px", background: "#ffffff", padding: "28px", borderRadius: "16px", border: "1px solid #e2e8f0" }}>
          <div>
            <span className="dashboard-badge">CAREER &amp; PLACEMENTS</span>
            <h1 style={{ fontSize: "28px", fontWeight: "800", color: "#0f172a", marginTop: "4px" }}>Placement Opportunities</h1>
            <p style={{ color: "#64748b", fontSize: "15px", marginTop: "4px" }}>
              Explore corporate recruitment drives, salary packages, eligibility criteria, and interview dates.
            </p>
          </div>

          <div style={{ display: "flex", gap: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", background: "#f8fafc", padding: "14px 20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
              <BriefcaseBusiness size={26} className="text-emerald-600" />
              <div>
                <strong style={{ display: "block", fontSize: "20px", color: "#0f172a", lineHeight: "1" }}>{openCount}</strong>
                <span style={{ fontSize: "12px", color: "#64748b", fontWeight: "600" }}>Open Drives</span>
              </div>
            </div>
            {isStudent && (
              <div style={{ display: "flex", alignItems: "center", gap: "12px", background: "#f8fafc", padding: "14px 20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                <CheckCircle size={26} className="text-blue-600" />
                <div>
                  <strong style={{ display: "block", fontSize: "20px", color: "#0f172a", lineHeight: "1" }}>{myApplications.length}</strong>
                  <span style={{ fontSize: "12px", color: "#64748b", fontWeight: "600" }}>My Applications</span>
                </div>
              </div>
            )}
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
              placeholder="Search company, role, location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ padding: "10px 14px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "14px" }}
          >
            <option value="">All Drives</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>

          {isStudent && (
            <button
              className="secondary-hero-btn"
              onClick={() => setShowMyApplications((prev) => !prev)}
              style={{ padding: "10px 16px", fontSize: "14px" }}
            >
              {showMyApplications ? "Hide My Applications" : "My Applications"}
            </button>
          )}
        </div>

        {showMyApplications && isStudent && (
          <div className="dashboard-panel" style={{ marginBottom: "24px" }}>
            <div className="panel-header">
              <div>
                <h2>My Applications</h2>
                <p>Status of the drives you have applied to</p>
              </div>
            </div>
            {myApplications.length === 0 ? (
              <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
                You have not applied to any drives yet.
              </div>
            ) : (
              <div className="students-table-wrapper">
                <table className="students-table">
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th>Role</th>
                      <th>Applied On</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myApplications.map((app) => (
                      <tr key={app._id}>
                        <td><strong>{app.placement?.companyName || "—"}</strong></td>
                        <td>{app.placement?.role || "—"}</td>
                        <td>{app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : "—"}</td>
                        <td>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3px 10px",
                              borderRadius: "9999px",
                              fontSize: "12px",
                              fontWeight: "700",
                              textTransform: "capitalize",
                              ...statusColor(app.status),
                            }}
                          >
                            {String(app.status || "applied").replace("_", " ")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {loading && list.length === 0 ? (
          <div className="dashboard-panel" style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            Loading placement drives...
          </div>
        ) : filtered.length === 0 ? (
          <div className="dashboard-panel" style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            {list.length === 0 ? "No placement drives published yet." : "No drives match your filters."}
          </div>
        ) : (
          <div className="cards-grid">
            {filtered.map((d) => {
              const applied = appliedIds.has(d._id);
              const applyable = isDriveApplyable(d);
              return (
                <div key={d._id} className="feature-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
                      <span style={{ background: "#ecfdf5", color: "#047857", padding: "4px 10px", borderRadius: "20px", fontWeight: "700", fontSize: "12px" }}>
                        Package: {d.package || "Not disclosed"}
                      </span>
                      <span style={{ fontSize: "12px", color: d.applicationStatus === "open" ? "#047857" : "#b91c1c", fontWeight: "700" }}>
                        {applyable ? "OPEN" : d.applicationStatus === "open" ? "DEADLINE PASSED" : "CLOSED"}
                      </span>
                    </div>

                    <h3 style={{ fontSize: "20px", fontWeight: "800", color: "#0f172a", marginBottom: "6px" }}>{d.companyName}</h3>
                    <h4 style={{ fontSize: "14px", fontWeight: "600", color: "#2563eb", marginBottom: "12px" }}>{d.role}</h4>
                    <p style={{ fontSize: "13px", color: "#64748b", marginBottom: "6px" }}>
                      Location: {d.location || "—"} • Eligibility: {d.eligibilityCriteria || "—"}
                    </p>
                    {d.minimumCGPA !== null && d.minimumCGPA !== undefined && (
                      <p style={{ fontSize: "13px", color: "#64748b", marginBottom: "6px" }}>Minimum CGPA: {d.minimumCGPA}</p>
                    )}
                    {d.requiredSkills?.length > 0 && (
                      <p style={{ fontSize: "13px", color: "#64748b", marginBottom: "6px" }}>Skills: {d.requiredSkills.join(", ")}</p>
                    )}
                    {d.description && (
                      <p style={{ fontSize: "13px", color: "#475569", marginBottom: "12px" }}>{d.description}</p>
                    )}
                  </div>

                  <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "14px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#64748b", marginBottom: "10px" }}>
                      <CalendarClock size={14} />
                      Apply by: {formatDate(d.applicationDeadline)}
                    </div>

                    {canManage ? (
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button className="secondary-hero-btn" onClick={() => openEdit(d)} style={{ padding: "6px 12px", fontSize: "12px" }}>
                          <Pencil size={14} /> Edit
                        </button>
                        <button className="delete-student-btn" onClick={() => handleDelete(d)} title="Delete Drive">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ) : isStudent ? (
                      <button
                        onClick={() => openApply(d)}
                        disabled={applied || !applyable}
                        className="primary-hero-btn"
                        style={{
                          padding: "8px 16px",
                          fontSize: "13px",
                          background: applied ? "#10b981" : !applyable ? "#94a3b8" : "#0f172a",
                          cursor: applied || !applyable ? "not-allowed" : "pointer",
                        }}
                      >
                        {applied ? "✓ Application Submitted" : applyable ? "Apply Now →" : d.applicationStatus === "open" ? "Deadline Passed" : "Applications Closed"}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Apply confirmation modal */}
        {applyTarget && (
          <div className="student-modal-overlay">
            <div className="student-modal" style={{ maxWidth: "480px" }}>
              <div className="student-modal-header">
                <div>
                  <span className="dashboard-badge">APPLICATION</span>
                  <h2 style={{ fontSize: "20px", fontWeight: "800", color: "#0f172a" }}>
                    Apply to {applyTarget.companyName}
                  </h2>
                  <p style={{ fontSize: "13px", color: "#64748b" }}>{applyTarget.role}</p>
                </div>
                <button type="button" onClick={() => setApplyTarget(null)} style={{ color: "#64748b" }}>
                  <X size={20} />
                </button>
              </div>

              <div className="auth-field">
                <label>Resume URL (optional)</label>
                <input
                  type="url"
                  value={resumeUrl}
                  onChange={(e) => setResumeUrl(e.target.value)}
                  placeholder="https://... (link to your resume)"
                />
              </div>

              <p style={{ fontSize: "13px", color: "#64748b", marginBottom: "16px" }}>
                By submitting, you confirm that you meet the eligibility criteria for this drive.
              </p>

              <div className="student-form-actions">
                <button type="button" className="cancel-btn" onClick={() => setApplyTarget(null)}>Cancel</button>
                <button
                  type="button"
                  className="add-student-btn"
                  onClick={confirmApply}
                  disabled={applying}
                >
                  {applying ? "Submitting..." : "Confirm Application"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Create/Edit drive modal */}
        {showForm && (
          <div className="student-modal-overlay">
            <div className="student-modal">
              <div className="student-modal-header">
                <div>
                  <span className="dashboard-badge">{editingId ? "EDIT DRIVE" : "CORPORATE DRIVE"}</span>
                  <h2 style={{ fontSize: "22px", fontWeight: "800", color: "#0f172a" }}>
                    {editingId ? "Edit Placement Drive" : "Add Placement Drive"}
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
                    <label>Company Name</label>
                    <input type="text" name="companyName" value={form.companyName} onChange={handleChange} required />
                  </div>
                  <div className="auth-field">
                    <label>Job Designation</label>
                    <input type="text" name="role" value={form.role} onChange={handleChange} required />
                  </div>
                  <div className="auth-field">
                    <label>Salary Package</label>
                    <input type="text" name="package" value={form.package} onChange={handleChange} placeholder="e.g. 12 LPA" />
                  </div>
                  <div className="auth-field">
                    <label>Location</label>
                    <input type="text" name="location" value={form.location} onChange={handleChange} />
                  </div>
                  <div className="auth-field">
                    <label>Application Deadline</label>
                    <input type="date" name="applicationDeadline" value={form.applicationDeadline} onChange={handleChange} />
                  </div>
                  <div className="auth-field">
                    <label>Minimum CGPA</label>
                    <input type="number" name="minimumCGPA" value={form.minimumCGPA} onChange={handleChange} min="0" max="10" step="0.1" />
                  </div>
                  <div className="auth-field">
                    <label>Eligible Departments (comma separated)</label>
                    <input type="text" name="eligibleDepartments" value={form.eligibleDepartments} onChange={handleChange} placeholder="Computer Engineering, IT" />
                  </div>
                  <div className="auth-field">
                    <label>Required Skills (comma separated)</label>
                    <input type="text" name="requiredSkills" value={form.requiredSkills} onChange={handleChange} placeholder="React, Node.js" />
                  </div>
                  <div className="auth-field">
                    <label>Application Status</label>
                    <select name="applicationStatus" value={form.applicationStatus} onChange={handleChange}>
                      <option value="open">Open</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  <div className="auth-field" style={{ gridColumn: "span 2" }}>
                    <label>Eligibility Criteria</label>
                    <input type="text" name="eligibilityCriteria" value={form.eligibilityCriteria} onChange={handleChange} placeholder="e.g. CGPA 7.0+" />
                  </div>
                  <div className="auth-field" style={{ gridColumn: "span 2" }}>
                    <label>Description</label>
                    <textarea name="description" value={form.description} onChange={handleChange} rows="3" style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px" }} />
                  </div>
                </div>

                <div className="student-form-actions">
                  <button type="button" className="cancel-btn" onClick={closeForm}>Cancel</button>
                  <button type="submit" className="add-student-btn" disabled={loading}>
                    <Plus size={18} /> {editingId ? "Save Changes" : "Publish Drive"}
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

export default Placements;