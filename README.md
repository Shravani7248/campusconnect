
# CampusConnect — Smart Campus Management Platform

CampusConnect is a full-stack MERN (MongoDB, Express.js, React, Node.js) web application for smart campus management, academic administration, placements, events, notifications, and role-based analytics.

---

## Key Features

- **Authentication & Security**:
  - JWT Bearer authentication with verified-account enforcement (`protect` & `authorize` middleware).
  - 6-digit cryptographically secure OTP email verification & password reset via **Resend**, stored with **HMAC-SHA256** hashing, 45-second resend cooldown, 10-minute expiry, and 5-attempt lockout.
  - **Google OAuth 2.0** sign-in.
  - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `HSTS` in production), NoSQL operator sanitization, CORS origin enforcement, and rate limiting.
- **Role-Based Access Control**:
  - `admin` / `administrator`: Platform-wide governance, user role management, analytics, and full CRUD across modules.
  - `faculty`: Course & lesson management, student management, event & placement drive management, and course-scoped analytics.
  - `student`: Course enrollment & progress tracking, placement applications, event registrations, notifications, and personal analytics.
- **Modules**:
  - **Students**: Full CRUD with duplicate email/roll number validation and search.
  - **Academics & Courses**: Course creation, publishing, Cloudinary thumbnail uploads, lesson management, student enrollment, and progress tracking.
  - **Placements**: Placement drive management, eligibility checks, student applications, and application status tracking.
  - **Events**: Campus event publishing, capacity & deadline enforcement, duplicate registration prevention, and cancellation.
  - **Notifications**: Persistent in-app notifications with pagination, type filtering, unread count, mark-read, read-all, delete, and clear-read.
  - **Settings**: Profile updates, password change with bcrypt verification, and persisted notification preferences.
  - **Dashboard & Analytics**: Live MongoDB aggregations, Recharts visualizations, date-range filters, and role-scoped metrics.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite, React Router DOM 7, Redux Toolkit 2, Axios, TailwindCSS 4, Recharts 3, Lucide React, Sonner |
| **Backend** | Node.js (v18+, tested on v24), Express.js 5, Mongoose 9, MongoDB |
| **Auth & Security** | `jsonwebtoken`, `bcryptjs`, `crypto` (HMAC-SHA256 OTP), `express-rate-limit`, `cors`, custom security & sanitization middleware |
| **Email & Media** | Resend (`resend` SDK), Cloudinary (`cloudinary`), Multer (`multer`) |

---

## Project Structure

```text
campus-connect/
├── backend/
│   ├── config/             # db.js, resend.js, cloudinary.js, weeklyProgressScheduler.js
│   ├── controllers/        # auth, student, course, placement, event, notification, dashboard, user
│   ├── middleware/         # authMiddleware, errorMiddleware, rateLimitMiddleware, securityMiddleware, courseUploadMiddleware
│   ├── models/             # User, Student, Course, Lesson, Enrollment, Placement, PlacementApplication, Event, EventRegistration, Notification, NotificationAttempt
│   ├── routes/             # authRoutes, studentRoutes, courseRoutes, placementRoutes, eventRoutes, notificationRoutes, dashboardRoutes, userRoutes
│   ├── services/           # emailService.js, notificationService.js
│   ├── tests/              # Automated integration & security test suites
│   ├── utils/              # generateOTP.js, generateToken.js, seedAdmin.js, verifyResendConfig.js
│   ├── index.js            # Express server entry point
│   └── .env.example
├── src/
│   ├── components/         # common/ErrorBoundary.jsx, routing/ProtectedRoute.jsx, auth/, layout/
│   ├── pages/              # Home, Login, Register, VerifyEmail, Dashboard, Students, Academics, Placements, Events, Notifications, Settings, Analytics, NotFound
│   ├── redux/              # store.js & slices (auth, student, course, placement, event, notification, dashboard)
│   ├── services/           # api.js (Axios client with JWT & session-expiry interceptor)
│   ├── App.jsx
│   └── main.jsx
├── package.json
├── .env.example
└── README.md
```

---

## Prerequisites

- **Node.js** v18+ (tested on Node v24)
- **MongoDB** (Local MongoDB or MongoDB Atlas)
- **Resend** account & verified sending domain (for transactional OTP/enrollment emails)
- **Cloudinary** account (optional, for course thumbnail uploads)
- **Google Cloud OAuth 2.0** credentials (optional, for Google Sign-In)

---

## Local Installation & Setup

### 1. Install Dependencies

```bash
# Frontend dependencies (from project root)
npm install

# Backend dependencies
cd backend
npm install
```

### 2. Environment Variables

Copy `.env.example` to `.env` in both root and `backend/`:

#### Backend (`backend/.env`)
| Variable | Description |
| :--- | :--- |
| `PORT` | Backend server port (default: `5000`) |
| `NODE_ENV` | `development` or `production` |
| `MONGO_URI` | MongoDB connection string (`mongodb://127.0.0.1:27017/campusconnect` or Atlas URI) |
| `CLIENT_URL` | Frontend URL for CORS & OAuth redirects (e.g., `http://localhost:5173`) |
| `CORS_ORIGINS` | Comma-separated additional allowed origins |
| `JWT_SECRET` | Secret key for signing JWTs (32+ characters in production) |
| `OTP_HMAC_SECRET` | Secret key for HMAC-SHA256 OTP hashing |
| `RESEND_API_KEY` | Resend API key (`re_...`) |
| `RESEND_FROM_EMAIL` | Verified sender email address |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 Client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 Client Secret |
| `GOOGLE_CALLBACK_URL` | Google OAuth callback URL (`http://localhost:5000/api/auth/google/callback`) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name (optional) |
| `CLOUDINARY_API_KEY` | Cloudinary API key (optional) |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret (optional) |
| `TRUST_PROXY` | Set `true` behind a reverse proxy for accurate rate limiting |

#### Frontend (`.env`)
| Variable | Description |
| :--- | :--- |
| `VITE_API_URL` | Backend API base URL (e.g., `http://localhost:5000/api`) |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth Client ID for frontend sign-in button |

### 3. Run Locally

```bash
# Run both backend and frontend concurrently from root
npm run dev

# Or run separately:
npm run backend
npm run frontend
```

---

## API Endpoints Overview

All protected endpoints require `Authorization: Bearer <token>`.

### Authentication & Profile (`/api/auth`)
- `POST /api/auth/register` — Register user & send verification OTP
- `POST /api/auth/verify-email` — Verify email with 6-digit OTP
- `POST /api/auth/resend-otp` — Resend verification OTP (45s cooldown)
- `POST /api/auth/login` — Login with email & password
- `POST /api/auth/forgot-password` / `POST /api/auth/verify-reset-otp` / `POST /api/auth/reset-password`
- `GET /api/auth/google` / `GET /api/auth/google/callback` / `POST /api/auth/google/credential`
- `GET /api/auth/me` — Get current user profile & notification preferences
- `PUT /api/auth/me` — Update `name` and `notificationPreferences`
- `POST /api/auth/change-password` — Change password (verifies current password)

### Core Modules
- **Students (`/api/students`)**: `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` (`admin`/`faculty`)
- **Courses (`/api/courses`)**: `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/enroll`, `GET /my-enrollments`
- **Placements (`/api/placements`)**: `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/apply`, `GET /my-applications`, `GET /:id/applications`
- **Events (`/api/events`)**: `GET /`, `GET /my-registrations`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `POST /:id/register`, `DELETE /:id/register`
- **Notifications (`/api/notifications`)**: `GET /`, `GET /unread-count`, `PATCH /:id/read`, `PATCH /read-all`, `DELETE /:id`, `DELETE /clear-read`
- **Dashboard & Analytics (`/api/dashboard`)**: `GET /stats`, `GET /analytics` (supports `range`, `startDate`, `endDate`)
- **Users (`/api/users`)**: `GET /`, `PUT /:id/role`, `DELETE /:id` (`admin` only)

#### Example Response Format
```json
{
  "success": true,
  "message": "Events fetched successfully",
  "data": [ ... ],
  "count": 3
}
```

---

## Testing

```bash
# Backend test suites (from project root)
node backend/tests/testEmailOtpVerification.js
node backend/tests/testMultiUserEmailOtp.js
node backend/tests/testEvents.js
node backend/tests/testNotifications.js
node backend/tests/testSettings.js
node backend/tests/testDashboardAnalytics.js
node backend/tests/testSecurity.js

# Frontend lint & production build
npm run lint
npm run build
```

---

## Production Build & Deployment

1. Set `NODE_ENV=production` in `backend/.env` with a strong `JWT_SECRET`, `OTP_HMAC_SECRET`, persistent `MONGO_URI`, `RESEND_API_KEY`, and production `CLIENT_URL` / `CORS_ORIGINS`.
2. Build the frontend:
   ```bash
   npm run build
   ```
   This outputs optimized static assets to `dist/`.
3. Start the backend server:
   ```bash
   npm start --prefix backend
   ```
