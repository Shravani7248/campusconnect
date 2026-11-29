import { Link } from "react-router-dom";
import { ArrowLeft, ShieldAlert } from "lucide-react";

function NotFound() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f8fafc",
        padding: "24px",
      }}
    >
      <div
        style={{
          maxWidth: "480px",
          width: "100%",
          background: "#ffffff",
          borderRadius: "16px",
          border: "1px solid #e2e8f0",
          padding: "40px 32px",
          textAlign: "center",
        }}
      >
        <ShieldAlert
          size={48}
          style={{ color: "#2563eb", margin: "0 auto 16px" }}
        />
        <span className="dashboard-badge">404 NOT FOUND</span>
        <h1
          style={{
            fontSize: "28px",
            fontWeight: "800",
            color: "#0f172a",
            marginTop: "8px",
            marginBottom: "8px",
          }}
        >
          Page Not Found
        </h1>
        <p
          style={{
            fontSize: "14px",
            color: "#64748b",
            marginBottom: "24px",
          }}
        >
          The page you are looking for does not exist or you do not have
          permission to view it.
        </p>
        <Link
          to="/dashboard"
          className="add-student-btn"
          style={{ display: "inline-flex", justifyContent: "center" }}
        >
          <ArrowLeft size={16} />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}

export default NotFound;
