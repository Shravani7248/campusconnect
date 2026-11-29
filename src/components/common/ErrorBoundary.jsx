import { Component } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Home } from "lucide-react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    if (import.meta.env.DEV) {
      console.error("Application ErrorBoundary caught:", error);
    }
  }

  render() {
    if (this.state.hasError) {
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
              maxWidth: "460px",
              width: "100%",
              background: "#ffffff",
              borderRadius: "16px",
              border: "1px solid #e2e8f0",
              padding: "32px",
              textAlign: "center",
            }}
          >
            <AlertTriangle
              size={48}
              style={{ color: "#f59e0b", margin: "0 auto 16px" }}
            />
            <h1
              style={{
                fontSize: "22px",
                fontWeight: "800",
                color: "#0f172a",
                marginBottom: "8px",
              }}
            >
              Something went wrong
            </h1>
            <p
              style={{
                fontSize: "14px",
                color: "#64748b",
                marginBottom: "24px",
              }}
            >
              An unexpected error occurred. Please refresh the page or return to
              the dashboard.
            </p>
            <Link
              to="/dashboard"
              onClick={() => this.setState({ hasError: false })}
              className="add-student-btn"
              style={{ display: "inline-flex", justifyContent: "center" }}
            >
              <Home size={16} />
              Return to Dashboard
            </Link>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
