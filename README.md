<div align="center">

# HealthHelp API

**Express + TypeScript + MongoDB backend for the HealthHelp healthcare platform.**

Doctor discovery, verification workflows, chamber schedules, appointment booking, payment confirmation, admin operations, image uploads, and AI-assisted health guidance.

[![Express](https://img.shields.io/badge/Express-5-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Better Auth](https://img.shields.io/badge/Better_Auth-1.7-4F46E5?style=for-the-badge)](https://www.better-auth.com/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Key Capabilities](#key-capabilities)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [API Conventions](#api-conventions)
- [API Reference](#api-reference)
- [Data and Collections](#data-and-collections)
- [Booking and Payment Lifecycle](#booking-and-payment-lifecycle)
- [Verification Workflow](#verification-workflow)
- [Authentication and Security Notes](#authentication-and-security-notes)
- [Frontend Integration](#frontend-integration)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Known Limitations](#known-limitations)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

The **HealthHelp API** is the companion Express service for the [HealthHelp client](https://github.com/md-towhidul-islam0/caresync-client) (`caresync-client`). It exposes a versioned REST API under `/api/v1` for:

- Verified doctor profiles and department listings
- Clinic and doctor verification applications, plus admin review
- Weekly chamber schedules and available booking slots
- Appointment bookings with a payment expiry window
- Payment confirmation and payment history
- Admin dashboard metrics, user management, and transaction records
- AI-assisted health guidance powered by Gemini with Groq fallback
- Base64 image uploads to ImgBB

The API shares its MongoDB database (`HealthHelp`) with the client. The Next.js client handles user sign-in/sign-up through its own Better Auth route, creates Stripe Checkout Sessions in its Route Handlers, and calls this API server-to-server for payment verification.

---

## Key Capabilities

| Area | What the API provides |
| --- | --- |
| **Doctor directory** | List doctor records, load a combined user + doctor profile, and update profile fields |
| **Departments** | Department list with approved-doctor counts, single department details, and a `specialties` fallback |
| **Schedules** | Create, list, update, and delete doctor chamber schedules |
| **Bookings** | Server-priced booking creation, capacity and duplicate checks, slot lookup, expiry handling, and checkout validation |
| **Payments** | Idempotent payment confirmation linked to bookings, plus patient payment history |
| **Verification** | Doctor and clinic application intake, duplicate-pending protection, and banner status lookup |
| **Admin** | Verification review transaction, KPI overview, user role/status management, and transaction audit |
| **AI assistant** | Chat endpoint that injects department/doctor context and returns a reply plus optional recommendations |
| **Uploads** | Image proxy to ImgBB using the server-side API key |
| **Security plumbing** | Better Auth session helpers and Mongo index creation at startup (see [Authentication and Security Notes](#authentication-and-security-notes)) |

---

## Tech Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Runtime | **Node.js 20+** | ESM (`"type": "module"`) with TypeScript executed through `tsx` |
| Framework | **Express 5** | Async handlers, CORS, JSON body parser with `10mb` limit |
| Language | **TypeScript 7** | Strict mode, `module` / `moduleResolution` set to `NodeNext`, `noEmit: true` |
| Database | **MongoDB Node driver 7** | Shared database `HealthHelp`; startup index creation |
| Authentication | **Better Auth 1.7** + `@better-auth/mongo-adapter` | Session helper configuration, email/password, optional Google OAuth |
| AI | **Google Gemini REST API**, **Groq chat completions API** | Gemini primary, Groq fallback in `ai.controller.ts`; `@google/genai` and `groq-sdk` are installed, and `src/config/gemini.ts` defines a `GoogleGenAI` client |
| File uploads | **ImgBB API** via `fetch` | Accepts base64 images and returns hosted URLs |
| Utilities | **dotenv**, **cors** | Environment loading and credentialed CORS; **multer** is also installed as an upload dependency |

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["HealthHelp Next.js Client"]
        Browser["Browser / React UI"]
        NextAuth["Better Auth<br/>/api/auth/*"]
        NextHandlers["Route Handlers<br/>Stripe checkout, verify, webhook"]
    end

    subgraph Api["HealthHelp API (Express)"]
        Router["routes/index.ts<br/>/api/v1/*"]
        Modules["Models<br/>controller + service + route"]
        Middleware["requireAuth / requireRole<br/>helpers (not wired yet)"]
    end

    subgraph Services["External Services"]
        Gemini["Google Gemini"]
        Groq["Groq"]
        ImgBB["ImgBB"]
        Stripe["Stripe Checkout"]
    end

    Mongo[("MongoDB<br/>HealthHelp")]

    Browser -->|REST calls with credentials| Router
    Browser --> NextAuth
    Browser --> NextHandlers
    NextHandlers -->|"checkout validation +<br/>verify-payment"| Router
    Router --> Modules
    Modules --> Mongo
    NextAuth --> Mongo
    Modules -.->|primary chat| Gemini
    Modules -.->|fallback chat| Groq
    Modules -->|image upload| ImgBB
    NextHandlers -->|create Checkout Session| Stripe
    Stripe -->|"checkout.session.completed"| NextHandlers
```

**Request flow**

1. The Express app in `src/app.ts` enables CORS for `FRONTEND_URL`, parses JSON bodies up to `10mb`, and mounts `routes/index.ts` at `/api/v1`.
2. Each module in `src/models/<module>/` follows a `route → controller → service → model` layout.
3. Services query MongoDB collections in the shared `HealthHelp` database.
4. The Next.js client also has its own server-side route handlers that call this API for booking/payment validation and confirmation.

---

## Project Structure

```text
.
├── routes/
│   └── index.ts                     # Mounts all module routers under /api/v1
├── server.ts                        # Loads .env, starts Express, connects to MongoDB
├── src/
│   ├── app.ts                       # Express app, CORS, JSON limit, route mounting
│   ├── config/
│   │   ├── auth.ts                  # Better Auth config with MongoDB adapter
│   │   ├── db.ts                    # MongoClient, HealthHelp DB, startup indexes
│   │   └── gemini.ts                # GoogleGenAI client configuration
│   ├── middleware/
│   │   └── auth.middleware.ts       # requireAuth and requireRole helpers
│   └── models/
│       ├── admin/
│       │   ├── admin.controller.ts  # Overview, users, transactions, verification review
│       │   ├── admin.route.ts
│       │   └── admin.service.ts
│       ├── ai/
│       │   ├── ai.controller.ts     # Gemini/Groq chat and recommendation logic
│       │   └── ai.route.ts
│       ├── booking/
│       │   ├── booking.controller.ts
│       │   ├── booking.model.ts     # Booking types, collection, indexes
│       │   ├── booking.route.ts
│       │   └── booking.service.ts   # Pricing, capacity, expiry, payment marking
│       ├── department/
│       │   ├── department.controller.ts
│       │   ├── department.model.ts
│       │   ├── department.route.ts
│       │   └── department.service.ts
│       ├── doctor/
│       │   ├── doctor.controller.ts
│       │   ├── doctor.model.ts
│       │   ├── doctor.route.ts
│       │   └── doctor.service.ts
│       ├── payment/
│       │   ├── payment.controller.ts
│       │   ├── payment.model.ts     # Payment types, collection, indexes
│       │   ├── payment.route.ts
│       │   └── payment.service.ts
│       ├── schedule/
│       │   ├── schedule.controller.ts
│       │   ├── schedule.model.ts
│       │   ├── schedule.route.ts
│       │   └── schedule.service.ts
│       ├── upload/
│       │   ├── upload.controller.ts # ImgBB upload proxy
│       │   └── upload.route.ts
│       └── verification/
│           ├── verification.controller.ts
│           ├── verification.model.ts
│           ├── verification.route.ts
│           ├── verification.service.ts
│           └── verification.types.ts
├── .env                             # Local secrets (git-ignored)
├── .gitignore
├── package.json
├── package-lock.json
└── tsconfig.json
```

---

## Getting Started

### Prerequisites

- **Node.js 20 or newer** (the project runs TypeScript through `tsx`)
- **npm** (the repository uses `package-lock.json`)
- **MongoDB** (local instance or MongoDB Atlas)
- The **HealthHelp client** ([`caresync-client`](https://github.com/md-towhidul-islam0/caresync-client)) for browser-facing flows
- Optional: **Gemini** and/or **Groq** API keys for `/api/v1/ai/chat`
- Optional: **ImgBB** API key for `/api/v1/upload/image`

### 1. Clone and install

```bash
git clone https://github.com/md-towhidul-islam0/caresync-api.git
cd caresync-api
npm install
```

If you are working inside the full `A-10` workspace, run the commands from the `api/` directory instead.

### 2. Configure environment variables

Create a `.env` file in the project root using the template in [Environment Variables](#environment-variables). At minimum, set `MONGODB_URI`, `FRONTEND_URL`, and `PORT`. Never commit `.env`; it is listed in `.gitignore`.

> **Port note:** `PORT` defaults to `3000`, which collides with the Next.js client's default dev port. Set `PORT=5000` and keep the client's `NEXT_PUBLIC_API_URL=http://localhost:5000` so the two services match.

### 3. Start the server

```bash
npm run dev
```

This runs `tsx watch server.ts`. A successful start logs:

```text
Server is running on port 5000
You successfully connected to MongoDB!
```

For a non-watch process:

```bash
npm start
```

### 4. Verify the API

```bash
curl http://localhost:5000/
```

The root route returns the plain-text response `Hello World!`. All application endpoints live under `/api/v1`:

```bash
curl http://localhost:5000/api/v1/department
```

### 5. Connect the client

In the client's `.env`, configure:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:5000
INTERNAL_API_SECRET=replace-with-the-same-secret-used-by-the-api
```

The API and client must use the same `MONGODB_URI` database (`HealthHelp`), and `FRONTEND_URL` in the API must exactly match the client's browser origin.

---

## Environment Variables

All variables are loaded from `.env` by `dotenv`. Never commit real credentials; the values below are placeholders only.

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | Port the Express server listens on. Defaults to `3000`; use `5000` to match the client's default API URL. |
| `MONGODB_URI` | Yes | MongoDB connection string. The API connects to the hardcoded database name `HealthHelp`. |
| `FRONTEND_URL` | Yes | Allowed CORS origin with credentials, e.g. `http://localhost:3000`. Must be the exact scheme, host, and port of the client. |
| `BETTER_AUTH_URL` | Optional | Public origin where Better Auth runs, e.g. `http://localhost:3000`. Included for shared auth configuration; not read directly by the current API source. |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth client ID. Google is registered in `src/config/auth.ts` only when both Google variables are set. |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth client secret. |
| `GEMINI_API_KEY` | Conditional | Google Gemini API key. Used as the primary AI provider; at least one of `GEMINI_API_KEY` or `GROQ_API_KEY` is needed for `/api/v1/ai/chat`. |
| `GROQ_API_KEY` | Conditional | Groq API key. Used as the fallback AI provider when Gemini is unavailable or fails. |
| `IMGBB_API_KEY` | Conditional | ImgBB API key required by `/api/v1/upload/image`. |
| `INTERNAL_API_SECRET` | Strongly recommended | Shared secret for server-to-server payment confirmation. When set, `POST /api/v1/booking/:id/verify-payment` requires a matching `x-internal-secret` header. Set the same value in the client. |
| `BOOKING_PAYMENT_EXPIRATION_MINUTES` | No | Minutes before an unpaid booking expires. Defaults to `15`. |

### Example `.env`

```dotenv
# Server
PORT=5000
FRONTEND_URL=http://localhost:3000
BETTER_AUTH_URL=http://localhost:3000

# MongoDB
MONGODB_URI=mongodb://127.0.0.1:27017/HealthHelp

# Better Auth / Google OAuth (optional)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# AI providers (at least one required for AI chat)
GEMINI_API_KEY=replace-with-gemini-api-key
GROQ_API_KEY=replace-with-groq-api-key

# Image uploads
IMGBB_API_KEY=replace-with-imgbb-api-key

# Server-to-server payment verification
INTERNAL_API_SECRET=replace-with-a-long-random-secret

# Booking expiry window
BOOKING_PAYMENT_EXPIRATION_MINUTES=15
```

> **Note:** Restart the dev server after changing `.env`. `INTERNAL_API_SECRET` must match the value configured in the client for payment verification to succeed.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the API with file watching using `tsx watch server.ts`. |
| `npm start` | Start the API once using `tsx server.ts`. |
| `npm test` | Placeholder script (`no test specified`); no automated tests are configured yet. |
| `npx tsc --noEmit` | Run the TypeScript compiler in type-check-only mode (verified passing with the current code). |

There is no build step; TypeScript is executed at runtime by `tsx`.

---

## API Conventions

### Base URL

```text
http://localhost:5000/api/v1
```

`PORT` is configurable. The root health-style endpoint is `GET /` (returns `Hello World!`).

### Response format

Most routes return a consistent JSON envelope:

```json
{
  "success": true,
  "data": {}
}
```

Errors generally return:

```json
{
  "success": false,
  "message": "Human-readable error message."
}
```

**Exceptions to the envelope**

- `GET /` returns plain text: `Hello World!`.
- `GET /api/v1/schedule/getschedule` returns the raw JSON array of schedule documents, not `{ success, data }`.
- Some schedule write endpoints return raw MongoDB mutation results inside `data`.

### Content type and limits

- Send `Content-Type: application/json` for JSON endpoints.
- JSON request bodies are limited to **10 MB**.
- Upload endpoints accept base64 image strings inside JSON.

### CORS

CORS is configured with:

```ts
cors({
  origin: process.env.FRONTEND_URL,
  credentials: true,
})
```

Set `FRONTEND_URL` to the exact client origin. Requests from other origins are not allowed by the browser CORS policy.

### Common HTTP status codes

| Status | Typical use |
| --- | --- |
| `200` | Successful read/update |
| `201` | Booking or verification application created |
| `400` | Missing or invalid input |
| `401` | Missing session from `requireAuth` (when middleware is wired) |
| `403` | Role mismatch / wrong patient / invalid internal secret |
| `404` | Resource not found |
| `409` | Duplicate pending application, capacity reached, or already-paid booking |
| `410` | Booking payment window expired |
| `500` | Unexpected server, database, or provider error |
| `503` | AI providers unavailable or unconfigured |

> **Authentication note:** The `requireAuth` / `requireRole` middleware helpers exist, but no route currently uses them. See [Authentication and Security Notes](#authentication-and-security-notes) before exposing this API publicly.

---

## API Reference

### Health Check

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Plain-text response: `Hello World!`. |

---

### Doctor

Base path: `/api/v1/doctor`

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Return all documents in the `doctor` collection. No verification or suspension filtering is applied by the API. |
| `GET` | `/profile?userId=<id>` | Return the user account and doctor profile for `userId`. |
| `PATCH` | `/profile` | Update fields on the `user` and/or `doctor` document for `userId`. |

**`GET /profile` response shape**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "<userId>",
      "name": "Dr. Example",
      "email": "doctor@example.com",
      "phone": "+8801XXXXXXXXX",
      "image": "https://..."
    },
    "doctor": {
      "id": "<doctorId>",
      "name": "Dr. Example",
      "specialtyName": "Cardiologist",
      "qualifications": "MBBS, MD",
      "experienceYears": 12,
      "consultationFee": 1500,
      "workplace": "Example Hospital",
      "workingArea": "Dhaka",
      "bio": "Short professional bio.",
      "image": "https://..."
    }
  }
}
```

Either `user` or `doctor` can be `null` if no matching document exists. The client's admin profile screen also uses this endpoint to load a normal user profile.

**`PATCH /profile` request body**

```json
{
  "userId": "<userId>",
  "user": {
    "name": "Dr. Example",
    "phone": "+8801XXXXXXXXX",
    "image": "https://..."
  },
  "doctor": {
    "name": "Dr. Example",
    "specialtyName": "Cardiologist",
    "qualifications": "MBBS, MD",
    "experienceYears": 12,
    "consultationFee": 1500,
    "workplace": "Example Hospital",
    "workingArea": "Dhaka",
    "bio": "Short professional bio."
  }
}
```

Notes:

- `user` and `doctor` sections are both optional, but `userId` is required.
- Only recognized fields are written.
- Changing `doctor.specialtyName` regenerates `doctor.specialtySlug`.
- If `user.image` is provided and non-empty, it is copied to `doctor.image`.
- Response: `{ "success": true, "message": "Profile updated successfully." }`.

---

### Departments

Base path: `/api/v1/department`

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | List departments sorted by name, each with an approved `doctorCount`. |
| `GET` | `/:slug` | Get one department and its approved doctors, case-insensitive by slug. |

**Behavior**

- Reads from the `departments` collection. If that collection is empty, it falls back to `specialties` documents.
- `doctorCount` counts only doctors with `verificationStatus: "approved"` and `isSuspended` not `true`, matching the department slug or name against `specialtySlug`, `specialty`, or `department`.
- `GET /api/v1/department/:slug` returns `404` with `{ "success": false, "message": "Department not found" }` when no department matches.
- Each doctor in the detail response includes `id`, `name`, `email`, `image`, `specialty`, `experience`, and `consultationFee`.

---

### Schedules

Base path: `/api/v1/schedule`

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/getschedule` | Return **all** schedules as a raw JSON array. |
| `POST` | `/` | Insert a new schedule document. |
| `PATCH` | `/:id` | Update a schedule by MongoDB ObjectId. |
| `DELETE` | `/:id` | Delete a schedule by MongoDB ObjectId. |

**Fields commonly sent by the client**

```json
{
  "doctorId": "<doctorId>",
  "doctorName": "Dr. Example",
  "title": "Evening Chamber",
  "clinicName": "Example Hospital",
  "clinicAddress": "Dhanmondi, Dhaka",
  "weekdays": ["Sunday", "Tuesday"],
  "startTime": "17:00",
  "endTime": "21:00",
  "duration": 30,
  "maxPatients": 12,
  "fee": 1000,
  "consultationType": "in_person",
  "breakStart": "19:00",
  "breakEnd": "19:30",
  "notes": "Room 204",
  "isActive": true
}
```

Notes:

- `POST` spreads the supplied payload into the document and adds `createdAt`; no schema validation is performed here.
- `PATCH` strips `_id` from the body and applies the remaining fields with `$set`.
- `GET /getschedule` returns every schedule; the client filters by `doctorId` after fetching.
- Responses from write operations include the MongoDB insert/update/delete result in `data`.
- No ownership or role checks are applied (see [Known Limitations](#known-limitations)).

---

### Bookings

Base path: `/api/v1/booking`

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/` | Create an unpaid booking for a schedule slot. |
| `GET` | `/my?patientId=<id>` | List bookings for a patient, newest first. |
| `GET` | `/slots?scheduleId=<id>&appointmentDate=YYYY-MM-DD` | Return the `startTime` values that are already paid for a schedule/date. |
| `GET` | `/:id?patientId=<id>` | Fetch one booking; if `patientId` is supplied and does not match, returns `403`. |
| `POST` | `/:id/checkout` | Validate that a booking is eligible for payment before the client creates a Stripe session. |
| `POST` | `/:id/verify-payment` | Mark a booking paid and create its payment record (server-to-server; optional shared-secret guard). |

**Create booking request body**

```json
{
  "scheduleId": "<scheduleObjectId>",
  "appointmentDate": "2026-12-30",
  "startTime": "17:30",
  "patientId": "<patientUserId>",
  "patientName": "Patient Name",
  "patientEmail": "patient@example.com",
  "patientPhone": "+8801XXXXXXXXX",
  "consultationType": "in_person",
  "paymentMethod": "stripe"
}
```

**Validation and business rules**

- Required: valid `scheduleId`, `appointmentDate` in `YYYY-MM-DD`, `startTime` in `HH:mm`, `patientPhone` with at least 6 characters, and `patientId` (from the request body in the current setup).
- The schedule must exist and must not have `isActive: false`.
- If `schedule.maxPatients` is a positive number, active bookings for that schedule/date (paid or non-expired unpaid) cannot exceed it; otherwise `409`.
- A duplicate active booking for the same patient, schedule, date, and start time returns the existing booking instead of creating a new one.
- The consultation fee is always read from `schedule.fee`; the client cannot override the price.
- `consultationType` is derived from `schedule.consultationType` (`in_person`, `online`, or `both` using the request value).
- A new booking starts as `paymentStatus: "unpaid"` and `bookingStatus: "pending"` with an `expiresAt` timestamp based on `BOOKING_PAYMENT_EXPIRATION_MINUTES` (default 15 minutes).
- `bookingReference` format: `HH-YYYYMMDD-XXXXXX`.
- Response: `201` with `{ "success": true, "data": <booking> }`.

**Expiry behavior**

- `GET /my` and `GET /:id` lazily mark overdue unpaid bookings as `bookingStatus: "expired"`.
- `POST /:id/checkout` rejects paid bookings (`409`), expired or overdue unpaid bookings (`410`), and `sslcommerz` (`400`, coming soon).
- `GET /slots` returns only bookings with `paymentStatus: "paid"`.

**Checkout validation**

`POST /:id/checkout` accepts an optional payment method:

```json
{
  "paymentMethod": "stripe"
}
```

It returns the validated booking in `data`. The actual Stripe Checkout Session is created by the client's Next.js route handler, not by this API.

**Payment verification**

`POST /:id/verify-payment` accepts:

```json
{
  "stripeSessionId": "cs_test_placeholder",
  "stripePaymentIntentId": "pi_test_placeholder",
  "paymentMethod": "stripe"
}
```

If `INTERNAL_API_SECRET` is configured, the caller must send:

```http
x-internal-secret: <INTERNAL_API_SECRET>
```

Without a matching header the endpoint returns `403` `{ "success": false, "message": "Forbidden." }`. On success it marks the booking `paid` and `confirmed`, sets `paidAt`, stores Stripe identifiers, and records a payment document. Calling it again for an already-paid booking is idempotent and ensures the payment record exists.

> ⚠️ If `INTERNAL_API_SECRET` is not set, the verify-payment endpoint accepts requests without the shared-secret header.

---

### Payments

Base path: `/api/v1/payment`

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/my?patientId=<id>` | List payment records for a patient, sorted by `paidAt` descending. |
| `GET` | `/booking/:bookingId` | Fetch the payment record linked to a booking ID, or `404` if none exists. |

- `GET /my` requires `patientId`; a missing value returns `400`.
- Payment records are created automatically when `POST /api/v1/booking/:id/verify-payment` succeeds.
- The `payment` collection has a unique index on `bookingId` to prevent duplicate payment records.

---

### Verification

Base path: `/api/v1/verification`

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/doctor` | Submit a doctor verification application. |
| `POST` | `/clinic` | Submit a clinic verification application. |
| `GET` | `/status?userId=<id>` | Return the verification banner state for a user. |

**Doctor application fields**

| Field | Required | Notes |
| --- | --- | --- |
| `userId` | Yes* | Send explicitly; auth middleware is not wired yet. |
| `name`, `email`, `phone` | Yes | Email and phone are format-validated. |
| `qualifications`, `specialization`, `licenseNumber` | Yes | Non-empty strings. `specialization` is converted to a slug. |
| `experienceYears` | Yes | Number, `0` or greater. |
| `consultationFee` | Yes | Number greater than `0`. |
| `workplace`, `workingArea` | Yes | Non-empty strings. |
| `documents` | Yes | Non-empty array of `{ "title": "...", "url": "..." }`. |
| `additionalInfo` | No | Stored as `bio`. |
| `image` | No | Stored as the profile image URL/path. |

**Clinic application fields**

| Field | Required | Notes |
| --- | --- | --- |
| `userId` | Yes* | Send explicitly; auth middleware is not wired yet. |
| `clinicName`, `authorizedPerson` | Yes | Non-empty strings; `authorizedPerson` is stored as `ownerName`. |
| `email`, `phone` | Yes | Format-validated. |
| `address`, `division`, `district`, `area` | Yes | Non-empty strings. |
| `departments` | Yes | Comma-separated string converted to the `services` array. |
| `tradeLicenseNumber`, `registrationNumber` | Yes | Non-empty strings. |
| `documents` | Yes | Non-empty array of `{ "title": "...", "url": "..." }`. |
| `additionalInfo` | No | Stored as `description`. |
| `logoUrl` | No | Stored as the clinic logo URL/path. |

**Behavior**

- Only one `pending` application per user per type is allowed. A second pending application returns `409`.
- Successful submissions return `201` with `{ "success": true, "message": "...", "data": { "id": "<applicationId>" } }`.
- Applications are stored in `applydoctor` and `applyclinic` with `status: "pending"`.

**Status response**

```json
{
  "success": true,
  "data": {
    "kind": "hidden"
  }
}
```

`kind` can be:

- `hidden` — the user already has an approved doctor or clinic profile
- `pending` — the latest application is pending
- `rejected` — the latest application was rejected; `reviewNote` may also be present
- `unverified` — no approved profile or pending/rejected application found

---

### Admin

Base path: `/api/v1/admin`

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/overview` | Dashboard stats, last 6 months of revenue, top 5 specialties, and 5 recent transactions. |
| `GET` | `/verifications` | List all doctor and clinic verification applications. |
| `PATCH` | `/verifications` | Approve or reject a doctor or clinic application. |
| `GET` | `/users` | List users with role, account status, and join date. |
| `PATCH` | `/users/:id/status` | Set a user's `accountStatus` to `active` or `suspended`. |
| `PATCH` | `/users/:id/role` | Set a user's role to `patient`, `doctor`, or `admin`. |
| `GET` | `/transactions` | List normalized payment transaction records. |

**Verification review payload**

```json
{
  "targetType": "doctor",
  "id": "<applicationObjectId>",
  "decision": "approved",
  "reviewNote": "Documents verified."
}
```

- `targetType`: `"doctor"` or `"clinic"`.
- `decision`: `"approved"` or `"rejected"`.
- `id` must be a valid MongoDB ObjectId.
- Rejection updates the application to `status: "rejected"` and stores `reviewedBy`, `reviewedAt`, and optional `reviewNote`.
- Approval runs in a MongoDB transaction: it creates a `doctor` or `clinic` profile, updates the linked `user` document, and removes the application from `applydoctor` / `applyclinic`.
- If auth middleware is not active, `reviewedBy` falls back to `req.body.adminId`, `req.body.userId`, or the literal string `"admin"`.
- Pending-only transitions prevent reviewing the same application twice (`409`), and unknown applications return `404`.

**User role and status payloads**

```json
{ "accountStatus": "suspended" }
```

```json
{ "role": "doctor" }
```

**Transactions**

`GET /api/v1/admin/transactions` returns normalized records including `id`, `transactionId`, `bookingReference`, `patient`, `appointment`, `amount`, `currency`, `method`, `paymentMethod`, `status`, `paymentStatus`, `date`, and `transactionDate`.

---

### AI Assistant

Base path: `/api/v1/ai`

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/chat` | Send conversation messages and receive an AI reply with optional department/doctor recommendations. |

**Request body**

```json
{
  "messages": [
    { "role": "user", "content": "I have had a headache and mild fever for two days." },
    { "role": "assistant", "content": "..." },
    { "role": "user", "content": "Which specialist should I see?" }
  ]
}
```

**Response shape**

```json
{
  "success": true,
  "data": {
    "reply": "Assistant reply text...",
    "recommendedDepartment": "General Practitioner",
    "recommendedDoctors": [
      {
        "id": "<doctorId>",
        "name": "Dr. Example",
        "specialty": "General Practitioner",
        "experienceYears": 10,
        "consultationFee": 800,
        "image": "https://..."
      }
    ]
  }
}
```

**Behavior**

- Requires at least one valid message with `role` set to `"user"` or `"assistant"` and non-empty `content`; otherwise returns `400`.
- Requires `GEMINI_API_KEY` or `GROQ_API_KEY`. If neither is set, returns `500` with `AI service is not configured on the server.`
- Tries **Google Gemini first**, then falls back to **Groq** if Gemini fails or returns no text.
- If all configured providers fail, returns `503`.
- Loads department records from `departments` and up to 50 doctors from the `doctor` collection to build context for the model.
- The prompt asks the model to emit `[[DEPARTMENT: <Department Name>]]` at the end when recommending a department. The tag is stripped from the returned reply and used to attach `recommendedDepartment` and up to 3 matching `recommendedDoctors`.
- The endpoint is unauthenticated and has no rate limiting.

---

### Uploads

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/v1/upload/image` | Upload a base64 image to ImgBB and return hosted URLs. |
| `POST` | `/api/upload/image` | Alias for the same handler, mounted by `src/app.ts`. |

The canonical path used by the client is `/api/v1/upload/image`.

**Request body**

```json
{
  "image": "data:image/png;base64,<BASE64_DATA>",
  "name": "profile-photo.png"
}
```

**Response**

```json
{
  "success": true,
  "data": {
    "url": "https://i.ibb.co/.../profile-photo.png",
    "deleteUrl": "https://ibb.co/delete/..."
  }
}
```

**Behavior**

- `image` is required and may be a raw base64 string or a `data:image/<type>;base64,` data URL.
- `name` is optional and forwarded to ImgBB.
- Requires `IMGBB_API_KEY`; if missing, returns `500`.
- Sends a form-encoded request to `https://api.imgbb.com/1/upload?key=...`.
- JSON body size is limited to 10 MB by the Express JSON parser.

---

## Data and Collections

MongoDB connection details come from `MONGODB_URI`; the database name is fixed to `HealthHelp` in `src/config/db.ts`.

| Collection | Purpose |
| --- | --- |
| `user` | Better Auth user documents plus application fields such as `role`, `phone`, `accountStatus`, `isVerified`, and `verificationStatus`. |
| `session`, `account`, `verification` | Better Auth-managed collections in the shared database. |
| `doctor` | Doctor records and approved doctor profiles. Public clients filter on `verificationStatus: "approved"` and `isSuspended != true`. |
| `clinic` | Approved clinic profiles created on verification approval. |
| `applydoctor` | Pending/rejected doctor verification applications. |
| `applyclinic` | Pending/rejected clinic verification applications. |
| `departments` | Department directory used by `/api/v1/department` and AI context. |
| `specialties` | Fallback source for departments when `departments` is empty. |
| `schedule` | Chamber schedules and slot configuration. |
| `booking` | Appointment bookings, payment status, Stripe references, and expiry timestamps. |
| `payment` | Paid payment records created by payment verification. |

**Indexes created at startup**

- `applydoctor`: unique pending application per `userId` (partial index where `status: "pending"`); index on `status, submittedAt`.
- `applyclinic`: unique pending application per `userId` (partial index where `status: "pending"`); index on `status, submittedAt`.
- `doctor`: unique index on `userId`.
- `clinic`: index on `userId`.
- `booking`: unique `bookingReference`; index on `patientId, createdAt`; index on `scheduleId, appointmentDate`; sparse index on `stripeSessionId`.
- `payment`: unique `bookingId`; index on `patientId, paidAt`; sparse index on `stripeSessionId`.

Index creation is triggered by `connectToMongoDB()` when the server starts.

---

## Booking and Payment Lifecycle

1. **Create booking** — The client posts the selected schedule, date, start time, patient details, and consultation type to `POST /api/v1/booking`. The API calculates the fee from the schedule, checks capacity/duplicates, stores an unpaid booking with an expiry timestamp, and returns its `_id`.
2. **Open booking page** — The client redirects the patient to `/patient/bookings/<bookingId>` and displays the payment countdown using the returned `expiresAt`.
3. **Start checkout** — The client calls its Next.js `POST /api/checkout_sessions`, which validates the booking through `POST /api/v1/booking/:id/checkout`, then creates a Stripe Checkout Session in BDT.
4. **Return from Stripe** — Stripe redirects to the client with `session_id`; the client's Next.js verify-payment route handler retrieves the session, checks ownership and `payment_status === "paid"`, and forwards the details to `POST /api/v1/booking/:id/verify-payment` with `x-internal-secret` when configured.
5. **Webhook confirmation** — The client's Stripe webhook handler also calls the same verify-payment endpoint for `checkout.session.completed`.
6. **Mark paid** — This API updates the booking to `paymentStatus: "paid"` and `bookingStatus: "confirmed"`, records `paidAt`, and upserts a matching document in `payment`. The operation is idempotent.
7. **Expiry** — Unpaid bookings past `expiresAt` are marked `expired` when fetched or rejected with `410` at checkout. The default window is 15 minutes and can be changed with `BOOKING_PAYMENT_EXPIRATION_MINUTES`.

**Payment provider status**

- **Stripe** is the active provider. Checkout creation and Stripe signature verification live in the client's Next.js handlers.
- **SSLCommerz** is not implemented. `POST /api/v1/booking/:id/checkout` returns `400` with `SSLCommerz payment is coming soon.`

---

## Verification Workflow

1. **Submit application** — A signed-in doctor or clinic representative completes the client verification form. Images are uploaded through `POST /api/v1/upload/image`; the form then submits the application to `POST /api/v1/verification/doctor` or `POST /api/v1/verification/clinic`.
2. **Store as pending** — The API validates required fields and at least one document reference, blocks duplicate pending applications for the same user and type, and inserts the application with `status: "pending"`.
3. **Admin review** — An admin fetches `GET /api/v1/admin/verifications` and sends a decision to `PATCH /api/v1/admin/verifications`.
4. **Rejection** — The application is updated to `status: "rejected"` with review metadata; `GET /api/v1/verification/status` then returns `{ "kind": "rejected", "reviewNote": "..." }` when it is the latest application.
5. **Approval** — A transaction inserts the approved profile into `doctor` or `clinic` with `verificationStatus: "approved"`, removes the application, and updates the user document with `isVerified: true` and `verificationStatus: "approve"`.
6. **Banner state** — `GET /api/v1/verification/status` returns `hidden` when an approved doctor or clinic profile exists, `pending` while an application is open, `rejected` for a rejected application, and `unverified` otherwise.

> The user update on approval writes the literal value `"approve"` to `verificationStatus`; keep that in mind if downstream code expects `"approved"`.

---

## Authentication and Security Notes

Authentication is primarily implemented in the **Next.js client**, which mounts Better Auth at `/api/auth/*`. This API contains Better Auth configuration in `src/config/auth.ts` with the MongoDB adapter, email/password support, optional Google linking, and additional user fields `role` and `phone`, so it can validate sessions via `auth.api.getSession()`.

However, the current state of this repository has important security gaps:

- **No API routes are protected by session or role middleware.** `requireAuth` and `requireRole` are defined in `src/middleware/auth.middleware.ts`, but they are not attached to any route in `routes/index.ts` or the module route files.
- **Admin endpoints do not verify an admin role.** `GET` and `PATCH` admin routes, user role changes, user suspension, and verification approval/rejection can be called without a session.
- **Doctor/profile, schedule, booking, payment, and verification endpoints trust caller-supplied IDs** such as `userId`, `doctorId`, `patientId`, and `scheduleId`. For example, `POST /api/v1/booking` falls back to `req.body.patientId` because `req.user` is not populated by middleware, and verification status reads `req.query.userId`.
- **No ownership checks exist** for schedules, bookings, or profile updates. A caller who knows another user's ID can read or modify their data through these routes.
- **`INTERNAL_API_SECRET` is the only optional endpoint guard.** When set, it protects `POST /api/v1/booking/:id/verify-payment` via the `x-internal-secret` header. When unset, that endpoint is unrestricted.
- **CORS is a browser restriction, not authentication.** Server-to-server or non-browser clients are not blocked by `FRONTEND_URL`.
- **AI chat and image upload are unauthenticated** and can consume paid provider quotas if left public.
- **No rate limiting or global schema-validation middleware** is configured. Validation is limited to per-service checks on booking, verification, and profile fields.

Before exposing this API beyond a trusted local development environment, attach `requireAuth` and `requireRole("admin")` / `requireRole("doctor")` to the appropriate routes, derive user identity from the session rather than request bodies/queries, add ownership checks for bookings/schedules/profiles, and require `INTERNAL_API_SECRET`.

---

## Frontend Integration

The companion frontend is the **HealthHelp client**: [`md-towhidul-islam0/caresync-client`](https://github.com/md-towhidul-islam0/caresync-client).

| Setting | Client value | API value |
| --- | --- | --- |
| API base URL | `NEXT_PUBLIC_API_URL=http://localhost:5000` | `PORT=5000` |
| Frontend origin | Runs on `http://localhost:3000` | `FRONTEND_URL=http://localhost:3000` |
| Database | `MONGODB_URI=mongodb://127.0.0.1:27017/HealthHelp` | Same `MONGODB_URI`, database `HealthHelp` |
| Server-to-server secret | `INTERNAL_API_SECRET=<shared secret>` | Same `INTERNAL_API_SECRET` |
| Better Auth origin | `BETTER_AUTH_URL=http://localhost:3000` | `BETTER_AUTH_URL=http://localhost:3000` (optional/shared) |

**Division of responsibilities**

- **Client (Next.js)**: user sign-up/sign-in, Better Auth sessions, dashboard role guards, Stripe Checkout Session creation, Stripe webhook verification, catalog seeding (`npm run seed:catalog`), and public pages that read MongoDB directly.
- **API (this repo)**: booking/schedule/payment domain logic, verification intake and admin review, department counts, AI chat, image uploads, and admin data aggregation.
- **Browser calls**: most client components call `/api/v1/...` directly using `NEXT_PUBLIC_API_URL` with `credentials: "include"`.
- **Server-to-server calls**: the client calls `/api/v1/booking/:id/checkout` and `/api/v1/booking/:id/verify-payment` from Next.js Route Handlers.

No seed script exists in this API repository. Catalog data is populated through the client seed script or the verification workflow.

---

## Deployment

This repository is a long-running Node.js/Express service. It has no build step and no `vercel.json`, Dockerfile, or serverless adapter in source control.

### Production checklist

1. **Use Node.js 20+** on the host.
2. **Install dependencies** with `npm install` (or `npm ci`). Note that `npm start` runs `tsx server.ts`, and `tsx` is listed in `devDependencies`. If your host omits dev dependencies (`npm install --omit=dev`), install with full dependencies or move `tsx` to `dependencies` before deploying.
3. **Set environment variables** in the hosting dashboard or environment manager:
   - `MONGODB_URI` pointing to the production MongoDB database (the code always uses the `HealthHelp` database name)
   - `FRONTEND_URL` set to the exact deployed client origin, with no trailing slash or path
   - `PORT` if the platform requires a specific listening port
   - `INTERNAL_API_SECRET` matching the client's value
   - `GEMINI_API_KEY` and/or `GROQ_API_KEY` for AI chat
   - `IMGBB_API_KEY` for image uploads
   - `BOOKING_PAYMENT_EXPIRATION_MINUTES` if a non-default expiry window is desired
   - `BETTER_AUTH_URL` and any Google OAuth credentials if sharing auth configuration
4. **Allow network access to MongoDB** from the API host (for example, Atlas IP allowlist).
5. **Start the service** with `npm start`.
6. **Verify** `GET /` returns `Hello World!` and check that the startup log reports a successful MongoDB connection.
7. **Put the API behind HTTPS** and update the client's `NEXT_PUBLIC_API_URL` to the deployed HTTPS URL.
8. **Secure the routes before public exposure** — see [Authentication and Security Notes](#authentication-and-security-notes).

---

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Process exits with `MONGODB_URI environment variable is required` | Confirm `.env` exists at the repository root and `MONGODB_URI` is set to a valid connection string. |
| `EADDRINUSE` on port `3000` | The Next.js client dev server also defaults to port `3000`. Set `PORT=5000` in the API `.env` and `NEXT_PUBLIC_API_URL=http://localhost:5000` in the client. |
| Browser requests fail with a CORS error | `FRONTEND_URL` must exactly match the client origin, including protocol and port and with no trailing slash. Restart the API after changing `.env`. |
| Server starts but database requests hang or fail | `connectToMongoDB()` logs connection errors with `console.dir` while the HTTP listener can remain up. Check the startup logs, MongoDB URI, database user permissions, and network/Atlas allowlist. |
| AI endpoint returns `500` `AI service is not configured on the server.` | Set `GEMINI_API_KEY` and/or `GROQ_API_KEY` in the API `.env` and restart. |
| AI endpoint returns `503` | Both configured providers failed. Check provider API keys, quotas, model availability, and server logs prefixed with `[AI]`. |
| Image upload fails with a missing-key error | Set `IMGBB_API_KEY` and restart the server. |
| Image upload returns `413` or payload errors | Request bodies are limited to `10mb`; reduce the base64 image size. |
| `verify-payment` returns `403` `Forbidden.` | The API has `INTERNAL_API_SECRET` set and the caller's `x-internal-secret` header is missing or different. Ensure the client uses the same secret, or remove it from both environments. |
| `npm start` fails with `tsx` not found in production | The host installed production-only dependencies. Install dev dependencies or move `tsx` to `dependencies`. |
| Need a type check | Run `npx tsc --noEmit` from the `api/` directory. |

---

## Known Limitations

- **Authorization is not enforced yet.** `requireAuth` / `requireRole` middleware helpers exist but are unused; admin, doctor, verification, schedule, and booking routes trust request IDs. This is the main blocker for public deployment.
- **No automated test suite.** `npm test` is a placeholder that prints `no test specified`.
- **No API seed script.** Catalog seeding is handled by the client repository or through the admin verification workflow.
- **API does not host auth endpoints.** Sign-in, sign-up, Google OAuth, and session cookies are handled by the Next.js client's Better Auth routes; this API only shares the database and auth configuration for optional session lookup.
- **Schedule endpoints have minimal validation.** `POST /api/v1/schedule` stores the supplied payload without field validation, `GET /api/v1/schedule/getschedule` returns all schedules as a raw array, and invalid schedule ObjectIds in `PATCH`/`DELETE` surface as `500` errors.
- **Doctor list endpoint is unfiltered.** `GET /api/v1/doctor` returns all doctor documents regardless of verification or suspension status; public filtering is done by the client's direct MongoDB queries. The AI context also reads doctor records without an approval filter.
- **SSLCommerz is not implemented.** Only Stripe checkout is active; the checkout validation endpoint rejects SSLCommerz as coming soon.
- **Stripe processing lives in the client.** This API validates checkout eligibility and marks payments paid, but it does not create Stripe Checkout Sessions or verify Stripe webhook signatures itself.
- **Verification documents are stored as supplied URLs/titles.** The API does not upload PDFs or document files itself; only images can be uploaded through `/api/v1/upload/image`.
- **Verification user status value is inconsistent.** Approval writes `verificationStatus: "approve"` on the `user` document, while other parts of the system use `approved`, `pending`, `rejected`, and `unverified`.
- **No rate limiting or CORS origin list.** CORS supports a single origin from `FRONTEND_URL`, and unauthenticated AI/upload endpoints can be abused if exposed.

---

## Contributing

1. Create a feature branch from `main`.
2. Follow the existing module layout: `route → controller → service → model`.
3. Keep relative imports ending in `.js` (required by the `NodeNext` ESM configuration), even when editing `.ts` source files.
4. Return the standard `{ success, data }` / `{ success, message }` response shapes for new endpoints, unless there is a documented compatibility reason.
5. Add ownership/role checks (or reuse `requireAuth` / `requireRole`) when adding or modifying protected operations.
6. Update this README whenever routes, request bodies, environment variables, or database collections change.
7. Run the TypeScript check and smoke-test affected endpoints before opening a pull request:

```bash
npx tsc --noEmit
npm run dev
```

8. Never commit `.env` files, API keys, or real connection strings. Use placeholders in docs and examples.
9. Open a pull request describing the change, affected endpoints, any environment variable additions, and test/smoke-test results.

---

## License

`package.json` declares the **ISC** license. No standalone `LICENSE` file is currently included in this repository; add one if you plan to distribute the project. For questions about usage, contact the repository owner.
