import { useState, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useLocation, Link } from "react-router-dom";
import {
  verifyEmail,
  resendOTP,
  setPendingEmail,
  clearAuthError,
  clearAuthSuccess,
} from "../redux/slices/authSlice";
import { toast } from "sonner";

const COOLDOWN_SECONDS = 45;
const COOLDOWN_STORAGE_KEY = "campusconnect_otp_cooldown_until";

const readRemainingCooldown = (targetEmail) => {
  if (!targetEmail) return 0;
  try {
    const raw = localStorage.getItem(COOLDOWN_STORAGE_KEY);
    if (!raw) return COOLDOWN_SECONDS;
    const parsed = JSON.parse(raw);
    if (parsed.email !== targetEmail) return COOLDOWN_SECONDS;
    const remaining = Math.ceil((parsed.expiresAt - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
};

const persistCooldownDeadline = (targetEmail, seconds) => {
  if (!targetEmail) return;
  try {
    localStorage.setItem(
      COOLDOWN_STORAGE_KEY,
      JSON.stringify({
        email: targetEmail,
        expiresAt: Date.now() + seconds * 1000,
      })
    );
  } catch {
    // Ignore storage errors
  }
};

function VerifyEmail() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const { loading, error, successMessage, pendingEmail, token } = useSelector(
    (state) => state.auth
  );

  const initialEmail = (location.state?.email || pendingEmail || "")
    .trim()
    .toLowerCase();

  const [emailInput, setEmailInput] = useState(initialEmail);
  const email = (initialEmail || emailInput).trim().toLowerCase();

  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [cooldown, setCooldown] = useState(() => {
    if (!initialEmail) return 0;
    const existing = readRemainingCooldown(initialEmail);
    if (existing === COOLDOWN_SECONDS && !localStorage.getItem(COOLDOWN_STORAGE_KEY)) {
      persistCooldownDeadline(initialEmail, COOLDOWN_SECONDS);
    }
    return existing;
  });
  const [localError, setLocalError] = useState("");
  const inputRefs = useRef([]);
  const submittingRef = useRef(false);

  useEffect(() => {
    dispatch(clearAuthError());
    dispatch(clearAuthSuccess());
  }, [dispatch]);

  // Persist initial cooldown when arriving right after registration
  useEffect(() => {
    if (initialEmail) {
      const raw = localStorage.getItem(COOLDOWN_STORAGE_KEY);
      if (!raw) {
        persistCooldownDeadline(initialEmail, COOLDOWN_SECONDS);
        setCooldown(COOLDOWN_SECONDS);
      } else {
        setCooldown(readRemainingCooldown(initialEmail));
      }
    }
  }, [initialEmail]);

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Redirect if already authenticated
  useEffect(() => {
    if (token) {
      navigate("/dashboard");
    }
  }, [token, navigate]);

  // Focus the first OTP input on initial mount when email is present
  useEffect(() => {
    if (email && inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, [email]);

  const handleDigitChange = (value, index) => {
    if (loading || submittingRef.current) return;

    const cleaned = value.replace(/\D/g, "");
    if (!cleaned && value !== "") return;

    const char = cleaned.slice(-1);
    const newOtp = [...otp];
    newOtp[index] = char;
    setOtp(newOtp);
    setLocalError("");

    if (char && index < 5 && inputRefs.current[index + 1]) {
      inputRefs.current[index + 1].focus();
    }

    // Auto-submit if all 6 digits are complete
    if (char && index === 5) {
      const fullCode = newOtp.join("");
      if (fullCode.length === 6) {
        submitVerification(fullCode);
      }
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace") {
      if (otp[index] === "" && index > 0 && inputRefs.current[index - 1]) {
        e.preventDefault();
        const newOtp = [...otp];
        newOtp[index - 1] = "";
        setOtp(newOtp);
        inputRefs.current[index - 1].focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    if (loading || submittingRef.current) return;

    const pastedData = e.clipboardData.getData("text");
    const digitsOnly = pastedData.replace(/\D/g, "").slice(0, 6);

    if (!digitsOnly) return;

    const newOtp = ["", "", "", "", "", ""];
    for (let i = 0; i < digitsOnly.length; i++) {
      newOtp[i] = digitsOnly[i];
    }
    setOtp(newOtp);
    setLocalError("");

    const nextIndex = Math.min(digitsOnly.length, 5);
    inputRefs.current[nextIndex]?.focus();

    if (digitsOnly.length === 6) {
      submitVerification(digitsOnly);
    }
  };

  const submitVerification = async (codeToVerify) => {
    if (loading || submittingRef.current) return;

    const finalOtp = codeToVerify || otp.join("");
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError("Please enter a valid registered email address.");
      toast.error("Valid email address is required.");
      return;
    }

    if (finalOtp.length !== 6) {
      setLocalError("Please enter all 6 digits of your verification code.");
      return;
    }

    submittingRef.current = true;
    try {
      dispatch(setPendingEmail(cleanEmail));
      const result = await dispatch(verifyEmail({ email: cleanEmail, otp: finalOtp }));

      if (verifyEmail.fulfilled.match(result)) {
        localStorage.removeItem(COOLDOWN_STORAGE_KEY);
        toast.success("Email verified successfully! Welcome to EduFlow.");
        setTimeout(() => {
          navigate("/dashboard");
        }, 1000);
      } else {
        const errMsg =
          result.payload || "Verification failed. Please check the code and try again.";
        setLocalError(errMsg);
        toast.error(errMsg);
        inputRefs.current[0]?.focus();
        inputRefs.current[0]?.select();
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitVerification(otp.join(""));
  };

  const handleResend = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (cooldown > 0 || loading || submittingRef.current) return;

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError("Please enter your registered email address first.");
      toast.error("Please enter a valid email address.");
      return;
    }

    setLocalError("");
    dispatch(setPendingEmail(cleanEmail));
    const result = await dispatch(resendOTP({ email: cleanEmail }));

    if (resendOTP.fulfilled.match(result)) {
      persistCooldownDeadline(cleanEmail, COOLDOWN_SECONDS);
      setCooldown(COOLDOWN_SECONDS);
      setOtp(["", "", "", "", "", ""]);
      inputRefs.current[0]?.focus();
      toast.success("A new 6-digit verification code was sent to your email!");
    } else {
      const errMsg = result.payload || "Unable to resend verification code.";
      // Sync countdown with backend 429 cooldown message if present
      const match =
        typeof errMsg === "string" && errMsg.match(/wait\s+(\d+)\s+second/i);
      if (match) {
        const remaining = parseInt(match[1], 10);
        if (!Number.isNaN(remaining) && remaining > 0) {
          persistCooldownDeadline(cleanEmail, remaining);
          setCooldown(remaining);
        }
      }
      setLocalError(errMsg);
      toast.error(errMsg);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-card" style={{ maxWidth: "460px" }}>
        {/* Logo */}
        <div className="auth-logo">
          <div className="auth-logo-box">C</div>
          <div>
            <div className="logo-title">CampusConnect</div>
            <div className="logo-subtitle">SMART CAMPUS PLATFORM</div>
          </div>
        </div>

        <h1>Verify Your Email</h1>
        <p>
          We've sent a 6-digit verification code to:
          <br />
          <strong style={{ color: "#2563eb", wordBreak: "break-all" }}>
            {email || "your registered email address"}
          </strong>
        </p>

        {/* Error notification */}
        {(error || localError) && (
          <div
            style={{
              padding: "12px 14px",
              backgroundColor: "rgba(244, 63, 94, 0.1)",
              border: "1px solid #f43f5e",
              borderRadius: "8px",
              color: "#f43f5e",
              fontSize: "13px",
              marginBottom: "18px",
              lineHeight: "1.5",
            }}
          >
            {error || localError}
          </div>
        )}

        {/* Success notification */}
        {successMessage && !error && !localError && (
          <div
            style={{
              padding: "12px 14px",
              backgroundColor: "rgba(34, 197, 94, 0.1)",
              border: "1px solid #22c55e",
              borderRadius: "8px",
              color: "#22c55e",
              fontSize: "13px",
              marginBottom: "18px",
              lineHeight: "1.5",
            }}
          >
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Fallback email input when page is opened without pendingEmail */}
          {!initialEmail && (
            <div className="auth-field" style={{ marginBottom: "12px" }}>
              <label htmlFor="verify-email-input">Registered Email Address</label>
              <input
                id="verify-email-input"
                type="email"
                placeholder="Enter your registered email"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  setLocalError("");
                }}
                autoComplete="email"
                required
              />
            </div>
          )}

          {/* Responsive 6-Digit OTP Inputs */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "clamp(6px, 2vw, 12px)",
              margin: "24px 0",
              width: "100%",
              overflow: "hidden",
            }}
          >
            {otp.map((data, index) => (
              <input
                key={index}
                ref={(el) => (inputRefs.current[index] = el)}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength="1"
                value={data}
                onChange={(e) => handleDigitChange(e.target.value, index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                onPaste={handlePaste}
                onFocus={(e) => e.target.select()}
                disabled={loading}
                style={{
                  width: "clamp(38px, 12vw, 52px)",
                  height: "clamp(48px, 14vw, 60px)",
                  fontSize: "clamp(20px, 5vw, 26px)",
                  fontWeight: "700",
                  textAlign: "center",
                  borderRadius: "10px",
                  border: data ? "2px solid #2563eb" : "1px solid #cbd5e1",
                  backgroundColor: data ? "rgba(37, 99, 235, 0.04)" : "#ffffff",
                  color: "#0f172a",
                  outline: "none",
                  transition: "all 0.15s ease-in-out",
                  boxShadow: data ? "0 0 0 3px rgba(37, 99, 235, 0.1)" : "none",
                }}
              />
            ))}
          </div>

          <button
            type="submit"
            className="auth-submit"
            disabled={loading || otp.join("").length !== 6 || !email}
          >
            {loading ? "Verifying Code..." : "Verify Code & Activate"}
          </button>
        </form>

        {/* Resend Cooldown Section */}
        <div
          style={{
            marginTop: "24px",
            textAlign: "center",
            fontSize: "14px",
            color: "#64748b",
          }}
        >
          Didn't receive the email code?{" "}
          <button
            type="button"
            onClick={handleResend}
            disabled={cooldown > 0 || loading || !email}
            style={{
              background: "none",
              border: "none",
              color: cooldown > 0 || !email ? "#94a3b8" : "#2563eb",
              fontWeight: "600",
              cursor: cooldown > 0 || loading || !email ? "not-allowed" : "pointer",
              padding: "4px 8px",
              borderRadius: "4px",
              transition: "all 0.2s ease",
            }}
          >
            {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
          </button>
        </div>

        <div className="auth-footer" style={{ marginTop: "20px" }}>
          <Link to="/login">← Back to Log In</Link>
        </div>
      </div>
    </section>
  );
}

export default VerifyEmail;
