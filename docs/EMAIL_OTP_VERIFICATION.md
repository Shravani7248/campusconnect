# EduFlow / CampusConnect — Resend Email OTP Verification

## Overview

EduFlow / CampusConnect integrates the **Resend** transactional email API (`resend` Node.js SDK) to deliver unique, 6-digit Email Verification and Password Reset OTPs directly to each registering user's email address.

Raw verification codes are never stored in plaintext, printed to terminal logs, or returned in API responses.

---

## 1. Environment Configuration

Configure these variables inside `backend/.env`:

```env
NODE_ENV=development
PORT=5000

MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_strong_random_jwt_secret
OTP_HMAC_SECRET=your_separate_strong_random_secret

RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx
RESEND_FROM_EMAIL=EduFlow <noreply@your-verified-domain.com>

CLIENT_URL=http://localhost:5173
```

---

## 2. Architecture & File Structure

```text
backend/
├── config/
│   ├── db.js                            # MongoDB connection (persistent required in production)
│   └── resend.js                        # Resend SDK client & environment validation
├── templates/
│   ├── emailVerificationTemplate.js     # EduFlow HTML & plain-text OTP email template
│   └── passwordResetTemplate.js         # EduFlow HTML & plain-text password reset template
├── services/
│   └── emailService.js                  # Reusable Resend transactional email dispatcher
├── controllers/
│   └── authController.js                # Registration, OTP verification, resend, & reset logic
├── middleware/
│   ├── authMiddleware.js                # JWT + isVerified enforcement & role authorization
│   └── rateLimitMiddleware.js           # IP rate limiters for register, verify, resend, login
├── models/
│   └── User.js                          # User schema with HMAC OTP storage & cooldown timestamps
└── utils/
    ├── generateOTP.js                   # crypto.randomInt OTP & context-bound HMAC-SHA256
    ├── generateToken.js                 # JWT signing & secret validation
    └── verifyResendConfig.js            # CLI diagnostic & optional live test email sender
```

---

## 3. Security Controls

1. **Cryptographic OTP Generation**: `crypto.randomInt(100000, 1000000)` produces uniform 6-digit numeric codes.
2. **Context-Bound HMAC-SHA256 Storage**: OTPs are hashed with `OTP_HMAC_SECRET` alongside user email and purpose (`verify` vs. `reset`) and verified using `crypto.timingSafeEqual`.
3. **10-Minute Expiration & Single Use**: Expired codes are rejected and cleared; valid codes are immediately invalidated on verification or resend.
4. **5-Attempt Lockout**: On the 5th failed verification or password-reset attempt, the stored OTP is immediately cleared (`HTTP 429`).
5. **45-Second Cooldown & IP Rate Limiting**: Enforced per account (`lastOtpSentAt` / `lastResetOtpSentAt`) and per IP across `/register`, `/verify-email`, `/resend-otp`, `/forgot-password`, `/verify-reset-otp`, and `/reset-password`.
6. **Verified Account Enforcement**: `protect()` middleware requires `user.isVerified === true`, and `verifyEmail` rejects already-verified accounts without issuing a JWT.
7. **Atomic Registration Failure Handling**: If Resend rejects email dispatch during registration, the newly created unverified record is rolled back so no orphaned accounts remain.

---

## 4. Verification & Diagnostics

- **Run Automated OTP & Security Tests (Mocked Resend HTTP):**
  ```bash
  cd backend
  npm run test:otp
  npm run test:multi
  ```
- **Validate Resend & Secret Configuration (Values Redacted):**
  ```bash
  cd backend
  npm run test:resend
  ```
- **Send an Explicit Live Test Email via Resend:**
  ```bash
  cd backend
  node utils/verifyResendConfig.js recipient@example.com --send
  ```
