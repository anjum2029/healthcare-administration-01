# MediAdmin AI – Intelligent Healthcare Administrative Automation Agent

A full-stack healthcare administrative automation platform designed to streamline hospital and clinic front-office workflows under strict human supervision.

> **Administrative Scope & Safety:** MediAdmin AI automates administrative workflows only. It does **not** diagnose diseases, prescribe medications, recommend treatments, process live financial transactions, or auto-approve insurance claims or official documents. All seeded patient records are synthetic fictional data.

## Key Features

- **Role-Based Access Control (RBAC):** Secure authentication with four roles (`Administrator`, `Receptionist`, `Billing Staff`, `Insurance Staff`), server-side `scrypt` password hashing, and HMAC-signed session tokens held strictly in memory.
- **One-Time First-Run Admin Setup:** Claim the initial Administrator account on first launch; setup locks permanently afterward.
- **Executive Dashboard:** Live metrics for patients, today's/pending/completed/cancelled appointments, pending insurance, outstanding billing, and pending approvals, plus interactive Recharts visualizations.
- **Patient Management:** Register, search, edit, inspect details, and deactivate/reactivate records with confirmation dialogs.
- **Appointment Scheduling & Conflict Prevention:** Book, reschedule, complete, and cancel appointments while preventing duplicate bookings for the same doctor and time slot.
- **Appointment Reminder System:** Configurable `2h / 24h / 48h Before` schedules and internal reminder status tracking (honestly labeled—no external SMS/email provider claimed).
- **Insurance Management:** Track providers, policies, coverage limits, expiry dates, and authorized verification statuses (`Pending`, `Under Review`, `Verified`, `Rejected`).
- **Billing Management:** Create invoices, view outstanding balances, record offline payment updates, and handle billing inquiries.
- **Document Processing:** Upload PDF, PNG, JPEG, or TXT administrative forms with file-signature validation, extraction, categorization, AI summary, and mandatory staff approval.
- **MediAdmin Assistant (7 Logical Agents):** Administrative Coordinator Agent routes natural-language requests to Patient Registration, Appointment Scheduling, Appointment Reminder, Insurance Management, Billing Assistance, and Document Processing agents. Runs live via the Gemini API (`@google/genai` Interactions API) when `GEMINI_API_KEY` is set, or falls back to a clearly labeled **Demo Mode**.
- **Human Approval Queue & Audit Logs:** Review pending administrative actions, AI suggestions, and record changes before execution, with full audit traceability.

## Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React
- **Backend:** Node.js, Express, Zod validation, Multer file upload validation
- **AI Integration:** `@google/genai` (`gemini-helium` via `ai.interactions.create`) server-side only
- **Persistence:** Persistent structured JSON store (`data/mediadmin-store.json`) inside this preview workspace, paired with a full PostgreSQL reference migration in `database/migrations/001_schema.sql`.

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` — Enables live Gemini chatbot routing and multimodal document analysis. When unset, the app operates safely in clearly labeled Demo Mode.
- `APP_URL` — Hosting base URL.

## Running Locally

```bash
npm install
npm run dev
```

Build and type-check:

```bash
npm run lint
npm run build
```

## Notes on Runtime Environment

This workspace runs inside a single full-stack Node.js/React runtime (Vite + Express on port 3000) rather than separate Python FastAPI, Vercel, Render, or external GitHub deployments. The reference PostgreSQL schema (`database/migrations/001_schema.sql`) and architecture docs (`docs/architecture.md`) are included to support future external PostgreSQL/cloud deployment if desired.
