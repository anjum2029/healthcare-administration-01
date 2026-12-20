# MediAdmin AI – Architecture & API Documentation

## System Architecture

```
Browser (React 19 + TypeScript + Tailwind CSS + Recharts)
        │  Authorization: Bearer <HMAC-SHA256 Token in memory>
        ▼
Express Backend (server.ts)
  ├── Authentication & RBAC (server/auth.ts) — scrypt + timingSafeEqual
  ├── Input Validation (zod) & Safe File Upload (multer + magic-byte checks)
  ├── Persistent Relational Store (server/db.ts -> data/mediadmin-store.json)
  │     └── Reference PostgreSQL DDL: database/migrations/001_schema.sql
  └── AI Administrative Agents (server/agents.ts)
        ├── Administrative Coordinator Agent
        ├── Patient Registration Agent
        ├── Appointment Scheduling Agent
        ├── Appointment Reminder Agent
        ├── Insurance Management Agent
        ├── Billing Assistance Agent
        └── Document Processing Agent
              │
              ▼
      Gemini API (@google/genai Interactions API, server-side only)
      (Explicit Demo Mode fallback when GEMINI_API_KEY is unset)
```

## REST Endpoints

| Method | Path | Role Access | Description |
|--------|------|-------------|-------------|
| GET | `/api/health` | Public | Service health and AI mode (`live` or `demo`) |
| GET | `/api/auth/status` | Public | Checks whether initial Admin account needs setup |
| POST | `/api/auth/setup-admin` | Public (one-time) | Atomic first-run Administrator bootstrap |
| POST | `/api/auth/register` | Public | Registers non-admin staff account |
| POST | `/api/auth/login` | Public | Authenticates and returns in-memory Bearer token |
| GET | `/api/dashboard` | All signed-in | Returns 8 KPI counts, 7-day trend, dept & billing charts |
| GET/POST | `/api/patients` | All / Admin, Receptionist | Search, filter, and register patients |
| PUT/PATCH | `/api/patients/:id` | Admin, Receptionist | Update details or toggle active/inactive status |
| GET/POST | `/api/appointments` | All / Admin, Receptionist | List & book appointments with slot conflict blocking |
| PATCH | `/api/appointments/:id` | Admin, Receptionist | Reschedule, cancel, complete, or update reminder status |
| GET/POST | `/api/insurance` | Admin, Insurance, Receptionist | List & add policy records |
| PATCH | `/api/insurance/:id` | Admin, Insurance | Update verification status |
| GET/POST | `/api/billing` | Admin, Billing | List & create invoices |
| PATCH | `/api/billing/:id` | Admin, Billing | Update recorded payment amount & inquiry notes |
| GET | `/api/documents` | All signed-in | List uploaded administrative documents |
| POST | `/api/documents/upload` | All signed-in | Validate PDF/PNG/JPEG/TXT upload, extract & summarize |
| PATCH | `/api/documents/:id/review` | Admin, Insurance | Approve or reject extracted document info |
| GET | `/api/approvals` | All signed-in | List pending and historical approval requests |
| POST | `/api/approvals/:id/decision` | Admin or assigned role | Approve or reject queued actions (audited) |
| GET/POST/DELETE | `/api/chat` | All signed-in | Multi-agent administrative chatbot & history |
| GET | `/api/audit-logs` | Admin | Chronological traceability log |
| GET/PATCH | `/api/users` | Admin | Manage staff roles and account status |
