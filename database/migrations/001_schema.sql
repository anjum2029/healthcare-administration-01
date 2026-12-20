-- MediAdmin AI – Reference PostgreSQL Schema Migration
-- Matches the 11 relational collections used in server/db.ts.

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('Administrator', 'Receptionist', 'Billing Staff', 'Insurance Staff')),
  department VARCHAR(120) NOT NULL,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS departments (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(16) UNIQUE NOT NULL,
  location VARCHAR(120) NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS doctors (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  department_id VARCHAR(64) NOT NULL REFERENCES departments(id),
  specialty VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  phone VARCHAR(40),
  availability_days TEXT[] NOT NULL DEFAULT '{}',
  slot_duration_min INTEGER NOT NULL DEFAULT 30,
  avatar_url TEXT
);

CREATE TABLE IF NOT EXISTS patients (
  id VARCHAR(64) PRIMARY KEY,
  patient_code VARCHAR(32) UNIQUE NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  dob DATE NOT NULL,
  contact_number VARCHAR(40) NOT NULL,
  email VARCHAR(160) NOT NULL,
  address TEXT NOT NULL,
  emergency_contact VARCHAR(160) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointments (
  id VARCHAR(64) PRIMARY KEY,
  appointment_code VARCHAR(32) UNIQUE NOT NULL,
  patient_id VARCHAR(64) NOT NULL REFERENCES patients(id),
  doctor_id VARCHAR(64) NOT NULL REFERENCES doctors(id),
  department_id VARCHAR(64) NOT NULL REFERENCES departments(id),
  appointment_date DATE NOT NULL,
  appointment_time TIME NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('Scheduled', 'Pending', 'Completed', 'Cancelled')),
  reminder_status VARCHAR(24) NOT NULL DEFAULT 'Not Sent',
  reminder_schedule VARCHAR(24) NOT NULL DEFAULT '24h Before',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate active bookings for the same doctor and time slot
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_doctor_slot
  ON appointments (doctor_id, appointment_date, appointment_time)
  WHERE status <> 'Cancelled';

CREATE TABLE IF NOT EXISTS documents (
  id VARCHAR(64) PRIMARY KEY,
  patient_id VARCHAR(64) REFERENCES patients(id),
  file_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255),
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INTEGER NOT NULL,
  category VARCHAR(80) NOT NULL,
  extracted_text TEXT,
  ai_summary TEXT,
  key_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  processing_status VARCHAR(32) NOT NULL DEFAULT 'Pending Review',
  ai_mode VARCHAR(16) NOT NULL DEFAULT 'demo',
  uploaded_by VARCHAR(120) NOT NULL,
  reviewed_by VARCHAR(120),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS insurance_records (
  id VARCHAR(64) PRIMARY KEY,
  patient_id VARCHAR(64) NOT NULL REFERENCES patients(id),
  provider_name VARCHAR(160) NOT NULL,
  policy_number VARCHAR(80) NOT NULL,
  group_number VARCHAR(80) NOT NULL,
  plan_type VARCHAR(100) NOT NULL,
  coverage_limit NUMERIC(12, 2) NOT NULL,
  expiry_date DATE NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('Pending', 'Under Review', 'Verified', 'Rejected')),
  document_id VARCHAR(64) REFERENCES documents(id),
  notes TEXT,
  verified_by VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS billing_records (
  id VARCHAR(64) PRIMARY KEY,
  invoice_number VARCHAR(40) UNIQUE NOT NULL,
  patient_id VARCHAR(64) NOT NULL REFERENCES patients(id),
  appointment_id VARCHAR(64) REFERENCES appointments(id),
  service_description TEXT NOT NULL,
  total_amount NUMERIC(12, 2) NOT NULL,
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  due_date DATE NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('Paid', 'Pending', 'Partially Paid')),
  inquiry_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(32) NOT NULL,
  target_role VARCHAR(32) NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  related_entity_type VARCHAR(40),
  related_entity_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor_user_id VARCHAR(64) NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS approval_requests (
  id VARCHAR(64) PRIMARY KEY,
  request_type VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  ai_suggestion TEXT NOT NULL,
  requested_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  entity_type VARCHAR(40) NOT NULL,
  entity_id VARCHAR(64),
  status VARCHAR(24) NOT NULL CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  requested_by VARCHAR(64) NOT NULL,
  requested_by_name VARCHAR(120) NOT NULL,
  assigned_role VARCHAR(32) NOT NULL,
  reviewed_by VARCHAR(64),
  reviewed_by_name VARCHAR(120),
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
