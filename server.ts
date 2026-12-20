import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import type {
  UserRole,
  DashboardSummary,
  Appointment,
  InsuranceStatus,
  BillingStatus,
} from './shared/types.ts';
import {
  getDb,
  saveDb,
  createId,
  toSafeUser,
  recordAudit,
  createNotification,
  UPLOAD_DIR,
} from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  extractBearerToken,
  requireRoles,
  type AuthedRequest,
} from './server/auth.ts';
import {
  runAgentCoordinator,
  analyzeDocumentWithAI,
  isLiveAiAvailable,
} from './server/agents.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '2mb' }));

// Security headers (iframe-safe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Safe in-memory multipart upload with strict file type & size checks
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error('Only PDF, PNG, JPEG, and TXT files are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function sanitizeFileName(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'document';
}

function validateFileSignature(mimeType: string, buffer: Buffer): boolean {
  if (mimeType === 'application/pdf') {
    return buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mimeType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'text/plain') {
    return true;
  }
  return false;
}

// Auth middleware for protected routes
function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.sub && u.isActive);
  if (!user) {
    res.status(401).json({ error: 'User account not found or deactivated.' });
    return;
  }
  req.user = toSafeUser(user);
  next();
}

// Public health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'MediAdmin AI',
    aiMode: isLiveAiAvailable() ? 'live' : 'demo',
    timestamp: new Date().toISOString(),
  });
});

// Auth status (whether initial Admin account still needs setup)
app.get('/api/auth/status', (_req, res) => {
  const db = getDb();
  const hasAdmin = db.users.some((u) => u.role === 'Administrator' && u.isActive);
  res.json({
    needsAdminSetup: !hasAdmin,
    aiMode: isLiveAiAvailable() ? 'live' : 'demo',
    hasUsers: db.users.length > 0,
  });
});

// One-time atomic initial Administrator claim (locks immediately once an Admin exists)
const setupAdminSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
});

app.post('/api/auth/setup-admin', async (req: Request, res: Response) => {
  try {
    const db = getDb();
    if (db.users.some((u) => u.role === 'Administrator')) {
      res.status(409).json({ error: 'An administrator account has already been configured.' });
      return;
    }
    const parsed = setupAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup data.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const { hash, salt } = await hashPassword(parsed.data.password);
    const now = new Date().toISOString();
    const adminUser = {
      id: createId('usr'),
      name: parsed.data.name,
      email,
      passwordHash: hash,
      passwordSalt: salt,
      role: 'Administrator' as UserRole,
      department: 'Hospital Administration',
      avatarUrl: '/src/assets/images/staff_admin_avatar_1797760988877.jpg',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(adminUser);
    saveDb();

    const safe = toSafeUser(adminUser);
    recordAudit(
      safe,
      'ADMIN_BOOTSTRAP',
      'user',
      safe.id,
      'Initial administrator account created and setup route locked.',
    );
    const token = signSessionToken(safe);
    res.status(201).json({ token, user: safe });
  } catch {
    res.status(500).json({ error: 'Unable to complete administrator setup.' });
  }
});

// Staff registration (always assigns non-Admin role)
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(128),
  role: z.enum(['Receptionist', 'Billing Staff', 'Insurance Staff']),
  department: z.string().trim().min(2).max(80).optional(),
});

app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const db = getDb();
    if (!db.users.some((u) => u.role === 'Administrator')) {
      res.status(400).json({ error: 'Complete initial administrator setup first.' });
      return;
    }
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const { hash, salt } = await hashPassword(parsed.data.password);
    const now = new Date().toISOString();
    const user = {
      id: createId('usr'),
      name: parsed.data.name,
      email,
      passwordHash: hash,
      passwordSalt: salt,
      role: parsed.data.role as UserRole,
      department: parsed.data.department || parsed.data.role,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    saveDb();

    const safe = toSafeUser(user);
    recordAudit(safe, 'REGISTER_STAFF', 'user', safe.id, `Registered new ${safe.role} account.`);
    const token = signSessionToken(safe);
    res.status(201).json({ token, user: safe });
  } catch {
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

// Login
const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }
    const db = getDb();
    const email = parsed.data.email.toLowerCase();
    const user = db.users.find((u) => u.email === email);
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const valid = await verifyPassword(parsed.data.password, user.passwordHash, user.passwordSalt);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const safe = toSafeUser(user);
    recordAudit(safe, 'SIGN_IN', 'user', safe.id, `${safe.role} signed into MediAdmin AI.`);
    const token = signSessionToken(safe);
    res.json({ token, user: safe });
  } catch {
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.user, aiMode: isLiveAiAvailable() ? 'live' : 'demo' });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.user) {
    recordAudit(req.user, 'SIGN_OUT', 'user', req.user.id, `${req.user.role} signed out.`);
  }
  res.json({ ok: true });
});

// Reference directories
app.get('/api/departments', requireAuth, (_req, res) => {
  res.json(getDb().departments);
});

app.get('/api/doctors', requireAuth, (_req, res) => {
  res.json(getDb().doctors);
});

// User management (Administrator only)
app.get('/api/users', requireAuth, requireRoles('Administrator'), (_req, res) => {
  res.json(getDb().users.map(toSafeUser));
});

const updateUserRoleSchema = z.object({
  role: z.enum(['Administrator', 'Receptionist', 'Billing Staff', 'Insurance Staff']).optional(),
  isActive: z.boolean().optional(),
});

app.patch('/api/users/:id', requireAuth, requireRoles('Administrator'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const parsed = updateUserRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user update.' });
    return;
  }
  if (target.id === req.user!.id && parsed.data.isActive === false) {
    res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
    return;
  }
  if (parsed.data.role) target.role = parsed.data.role;
  if (typeof parsed.data.isActive === 'boolean') target.isActive = parsed.data.isActive;
  target.updatedAt = new Date().toISOString();
  saveDb();
  recordAudit(
    req.user!,
    'UPDATE_USER_ACCESS',
    'user',
    target.id,
    `Updated ${target.email} role=${target.role}, active=${target.isActive}.`,
  );
  res.json(toSafeUser(target));
});

// Dashboard analytics (available to all authenticated roles)
app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const doctorMap = new Map(db.doctors.map((d) => [d.id, d]));
  const deptMap = new Map(db.departments.map((d) => [d.id, d]));

  const unpaid = db.billingRecords.filter((b) => b.status !== 'Paid');
  const outstandingBalance = unpaid.reduce(
    (sum, b) => sum + Math.max(0, b.totalAmount - b.paidAmount),
    0,
  );

  const dayOffsets = [-3, -2, -1, 0, 1, 2, 3];
  const appointmentsByDay = dayOffsets.map((offset) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + offset);
    const dateStr = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const dayAppts = db.appointments.filter((a) => a.appointmentDate === dateStr);
    return {
      date: dateStr,
      label: offset === 0 ? 'Today' : label,
      scheduled: dayAppts.filter((a) => a.status === 'Scheduled' || a.status === 'Pending').length,
      completed: dayAppts.filter((a) => a.status === 'Completed').length,
      cancelled: dayAppts.filter((a) => a.status === 'Cancelled').length,
    };
  });

  const departmentActivity = db.departments.map((dept) => ({
    department: dept.name,
    appointments: db.appointments.filter((a) => a.departmentId === dept.id).length,
  }));

  const billingBreakdown = (['Paid', 'Partially Paid', 'Pending'] as BillingStatus[]).map(
    (status) => {
      const items = db.billingRecords.filter((b) => b.status === status);
      return {
        status,
        count: items.length,
        amount: items.reduce(
          (sum, b) => sum + (status === 'Paid' ? b.paidAmount : b.totalAmount - b.paidAmount),
          0,
        ),
      };
    },
  );

  const upcomingAppointments = db.appointments
    .filter((a) => a.appointmentDate >= today && a.status !== 'Cancelled')
    .sort((a, b) => `${a.appointmentDate} ${a.appointmentTime}`.localeCompare(`${b.appointmentDate} ${b.appointmentTime}`))
    .slice(0, 5)
    .map((a) => ({
      ...a,
      patientName: patientMap.get(a.patientId)?.fullName ?? 'Unknown',
      doctorName: doctorMap.get(a.doctorId)?.fullName ?? 'Unknown',
      departmentName: deptMap.get(a.departmentId)?.name ?? 'Unknown',
    }));

  const summary: DashboardSummary = {
    metrics: {
      totalPatients: db.patients.length,
      activePatients: db.patients.filter((p) => p.isActive).length,
      todaysAppointments: db.appointments.filter((a) => a.appointmentDate === today).length,
      pendingAppointments: db.appointments.filter((a) => a.status === 'Pending').length,
      completedAppointments: db.appointments.filter((a) => a.status === 'Completed').length,
      cancelledAppointments: db.appointments.filter((a) => a.status === 'Cancelled').length,
      pendingInsurance: db.insuranceRecords.filter(
        (r) => r.status === 'Pending' || r.status === 'Under Review',
      ).length,
      pendingBilling: unpaid.length,
      outstandingBalance,
      pendingApprovals: db.approvalRequests.filter((a) => a.status === 'Pending').length,
      pendingDocuments: db.documents.filter(
        (d) => d.processingStatus === 'Pending Review' || d.processingStatus === 'Processed',
      ).length,
    },
    appointmentsByDay,
    departmentActivity,
    billingBreakdown,
    recentAudit: db.auditLogs.slice(0, 6),
    upcomingAppointments:
      req.user!.role === 'Administrator' || req.user!.role === 'Receptionist'
        ? upcomingAppointments
        : [],
  };

  res.json(summary);
});

// Patients CRUD
app.get('/api/patients', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
  let list = db.patients;
  if (statusFilter === 'active') list = list.filter((p) => p.isActive);
  if (statusFilter === 'inactive') list = list.filter((p) => !p.isActive);
  if (q) {
    list = list.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.patientCode.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q),
    );
  }
  res.json(list);
});

const patientSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  contactNumber: z.string().trim().min(6).max(30),
  email: z.string().trim().email().max(120),
  address: z.string().trim().min(4).max(240),
  emergencyContact: z.string().trim().min(4).max(120),
  notes: z.string().trim().max(500).optional(),
});

app.post(
  '/api/patients',
  requireAuth,
  requireRoles('Administrator', 'Receptionist'),
  (req: AuthedRequest, res: Response) => {
    const parsed = patientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid patient data.' });
      return;
    }
    const db = getDb();
    const nextNum = 1001 + db.patients.length + Math.floor(Math.random() * 5);
    let code = `PT-${nextNum}`;
    while (db.patients.some((p) => p.patientCode === code)) {
      code = `PT-${1001 + Math.floor(Math.random() * 8999)}`;
    }
    const now = new Date().toISOString();
    const patient = {
      id: createId('pat'),
      patientCode: code,
      ...parsed.data,
      isActive: true,
      registrationDate: now.slice(0, 10),
      updatedAt: now,
    };
    db.patients.unshift(patient);
    saveDb();
    recordAudit(req.user!, 'CREATE_PATIENT', 'patient', patient.id, `Registered ${patient.fullName} (${patient.patientCode}).`);
    res.status(201).json(patient);
  },
);

app.put(
  '/api/patients/:id',
  requireAuth,
  requireRoles('Administrator', 'Receptionist'),
  (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const patient = db.patients.find((p) => p.id === req.params.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient not found.' });
      return;
    }
    const parsed = patientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid patient update.' });
      return;
    }
    Object.assign(patient, parsed.data, { updatedAt: new Date().toISOString() });
    saveDb();
    recordAudit(req.user!, 'UPDATE_PATIENT', 'patient', patient.id, `Updated details for ${patient.fullName} (${patient.patientCode}).`);
    res.json(patient);
  },
);

app.patch(
  '/api/patients/:id/status',
  requireAuth,
  requireRoles('Administrator', 'Receptionist'),
  (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const patient = db.patients.find((p) => p.id === req.params.id);
    if (!patient) {
      res.status(404).json({ error: 'Patient not found.' });
      return;
    }
    const isActive = Boolean(req.body?.isActive);
    patient.isActive = isActive;
    patient.updatedAt = new Date().toISOString();
    saveDb();
    recordAudit(
      req.user!,
      isActive ? 'REACTIVATE_PATIENT' : 'DEACTIVATE_PATIENT',
      'patient',
      patient.id,
      `${isActive ? 'Reactivated' : 'Deactivated'} ${patient.fullName} (${patient.patientCode}).`,
    );
    res.json(patient);
  },
);

// Appointments CRUD with duplicate slot prevention
app.get('/api/appointments', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const doctorMap = new Map(db.doctors.map((d) => [d.id, d]));
  const deptMap = new Map(db.departments.map((d) => [d.id, d]));

  let list = db.appointments.map((a) => ({
    ...a,
    patientName: patientMap.get(a.patientId)?.fullName ?? 'Unknown',
    patientCode: patientMap.get(a.patientId)?.patientCode ?? '',
    doctorName: doctorMap.get(a.doctorId)?.fullName ?? 'Unknown',
    departmentName: deptMap.get(a.departmentId)?.name ?? 'Unknown',
  }));
  if (status !== 'all') list = list.filter((a) => a.status === status);
  if (q) {
    list = list.filter(
      (a) =>
        a.patientName.toLowerCase().includes(q) ||
        a.patientCode.toLowerCase().includes(q) ||
        a.doctorName.toLowerCase().includes(q) ||
        a.appointmentCode.toLowerCase().includes(q) ||
        a.departmentName.toLowerCase().includes(q),
    );
  }
  list.sort((a, b) =>
    `${b.appointmentDate} ${b.appointmentTime}`.localeCompare(
      `${a.appointmentDate} ${a.appointmentTime}`,
    ),
  );
  res.json(list);
});

const appointmentCreateSchema = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
  departmentId: z.string().min(1),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  appointmentTime: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().trim().min(3).max(240),
  reminderSchedule: z.enum(['24h Before', '48h Before', '2h Before']).default('24h Before'),
  status: z.enum(['Scheduled', 'Pending', 'Completed', 'Cancelled']).optional(),
  notes: z.string().trim().max(400).optional(),
});

app.post(
  '/api/appointments',
  requireAuth,
  requireRoles('Administrator', 'Receptionist'),
  (req: AuthedRequest, res: Response) => {
    const parsed = appointmentCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid appointment data.' });
      return;
    }
    const db = getDb();
    const { patientId, doctorId, departmentId, appointmentDate, appointmentTime } = parsed.data;
    if (!db.patients.some((p) => p.id === patientId)) {
      res.status(404).json({ error: 'Selected patient was not found.' });
      return;
    }
    const doctor = db.doctors.find((d) => d.id === doctorId);
    if (!doctor) {
      res.status(404).json({ error: 'Selected doctor was not found.' });
      return;
    }
    if (!db.departments.some((d) => d.id === departmentId)) {
      res.status(404).json({ error: 'Selected department was not found.' });
      return;
    }
    // Duplicate slot conflict prevention
    const conflict = db.appointments.find(
      (a) =>
        a.doctorId === doctorId &&
        a.appointmentDate === appointmentDate &&
        a.appointmentTime === appointmentTime &&
        a.status !== 'Cancelled',
    );
    if (conflict) {
      res.status(409).json({
        error: `Conflict: ${doctor.fullName} already has ${conflict.appointmentCode} booked on ${appointmentDate} at ${appointmentTime}. Choose another time slot.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const appointment: Appointment = {
      id: createId('apt'),
      appointmentCode: `AP-${2001 + db.appointments.length + Math.floor(Math.random() * 50)}`,
      patientId,
      doctorId,
      departmentId,
      appointmentDate,
      appointmentTime,
      reason: parsed.data.reason,
      status: parsed.data.status || 'Scheduled',
      reminderStatus: 'Queued',
      reminderSchedule: parsed.data.reminderSchedule,
      notes: parsed.data.notes,
      createdAt: now,
      updatedAt: now,
    };
    db.appointments.unshift(appointment);
    saveDb();
    recordAudit(
      req.user!,
      'BOOK_APPOINTMENT',
      'appointment',
      appointment.id,
      `Booked ${appointment.appointmentCode} with ${doctor.fullName} on ${appointmentDate} at ${appointmentTime}.`,
    );
    res.status(201).json(appointment);
  },
);

const appointmentUpdateSchema = z.object({
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  appointmentTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  doctorId: z.string().min(1).optional(),
  status: z.enum(['Scheduled', 'Pending', 'Completed', 'Cancelled']).optional(),
  reminderStatus: z.enum(['Not Sent', 'Queued', 'Marked Sent']).optional(),
  reminderSchedule: z.enum(['24h Before', '48h Before', '2h Before']).optional(),
  notes: z.string().trim().max(400).optional(),
});

app.patch(
  '/api/appointments/:id',
  requireAuth,
  requireRoles('Administrator', 'Receptionist'),
  (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const appt = db.appointments.find((a) => a.id === req.params.id);
    if (!appt) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    const parsed = appointmentUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid appointment update.' });
      return;
    }
    const nextDoctor = parsed.data.doctorId ?? appt.doctorId;
    const nextDate = parsed.data.appointmentDate ?? appt.appointmentDate;
    const nextTime = parsed.data.appointmentTime ?? appt.appointmentTime;
    const nextStatus = parsed.data.status ?? appt.status;

    if (nextStatus !== 'Cancelled') {
      const conflict = db.appointments.find(
        (a) =>
          a.id !== appt.id &&
          a.doctorId === nextDoctor &&
          a.appointmentDate === nextDate &&
          a.appointmentTime === nextTime &&
          a.status !== 'Cancelled',
      );
      if (conflict) {
        res.status(409).json({
          error: `Slot conflict: ${nextDate} at ${nextTime} is already reserved by ${conflict.appointmentCode}.`,
        });
        return;
      }
    }

    Object.assign(appt, parsed.data, { updatedAt: new Date().toISOString() });
    saveDb();
    recordAudit(
      req.user!,
      'UPDATE_APPOINTMENT',
      'appointment',
      appt.id,
      `Updated ${appt.appointmentCode}: status=${appt.status}, ${appt.appointmentDate} ${appt.appointmentTime}, reminder=${appt.reminderStatus}.`,
    );
    res.json(appt);
  },
);

// Insurance CRUD
app.get('/api/insurance', requireAuth, requireRoles('Administrator', 'Insurance Staff', 'Receptionist'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';

  let list = db.insuranceRecords.map((r) => ({
    ...r,
    patientName: patientMap.get(r.patientId)?.fullName ?? 'Unknown',
    patientCode: patientMap.get(r.patientId)?.patientCode ?? '',
  }));
  if (status !== 'all') list = list.filter((r) => r.status === status);
  if (q) {
    list = list.filter(
      (r) =>
        r.providerName.toLowerCase().includes(q) ||
        r.policyNumber.toLowerCase().includes(q) ||
        r.patientName.toLowerCase().includes(q),
    );
  }
  res.json(list);
});

const insuranceCreateSchema = z.object({
  patientId: z.string().min(1),
  providerName: z.string().trim().min(2).max(120),
  policyNumber: z.string().trim().min(3).max(60),
  groupNumber: z.string().trim().min(1).max(60),
  planType: z.string().trim().min(2).max(80),
  coverageLimit: z.number().finite().positive().max(10000000),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(400).optional(),
});

app.post(
  '/api/insurance',
  requireAuth,
  requireRoles('Administrator', 'Insurance Staff', 'Receptionist'),
  (req: AuthedRequest, res: Response) => {
    const parsed = insuranceCreateSchema.safeParse({
      ...req.body,
      coverageLimit: Number(req.body?.coverageLimit),
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid insurance record.' });
      return;
    }
    const db = getDb();
    if (!db.patients.some((p) => p.id === parsed.data.patientId)) {
      res.status(404).json({ error: 'Selected patient not found.' });
      return;
    }
    const now = new Date().toISOString();
    const record = {
      id: createId('ins'),
      ...parsed.data,
      status: 'Pending' as InsuranceStatus,
      createdAt: now,
      updatedAt: now,
    };
    db.insuranceRecords.unshift(record);
    saveDb();
    recordAudit(req.user!, 'CREATE_INSURANCE', 'insurance', record.id, `Added policy ${record.policyNumber} (${record.providerName}).`);
    createNotification(
      'New insurance record pending review',
      `${record.providerName} policy ${record.policyNumber} requires verification.`,
      'insurance',
      'Insurance Staff',
      'insurance',
      record.id,
    );
    res.status(201).json(record);
  },
);

const insuranceStatusSchema = z.object({
  status: z.enum(['Pending', 'Under Review', 'Verified', 'Rejected']),
  notes: z.string().trim().max(400).optional(),
});

app.patch(
  '/api/insurance/:id',
  requireAuth,
  requireRoles('Administrator', 'Insurance Staff'),
  (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const rec = db.insuranceRecords.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Insurance record not found.' });
      return;
    }
    const parsed = insuranceStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status update.' });
      return;
    }
    rec.status = parsed.data.status;
    if (parsed.data.notes !== undefined) rec.notes = parsed.data.notes;
    if (rec.status === 'Verified') rec.verifiedBy = req.user!.name;
    rec.updatedAt = new Date().toISOString();
    saveDb();
    recordAudit(
      req.user!,
      'UPDATE_INSURANCE_STATUS',
      'insurance',
      rec.id,
      `Set policy ${rec.policyNumber} status to ${rec.status}.`,
    );
    res.json(rec);
  },
);

// Billing CRUD
app.get('/api/billing', requireAuth, requireRoles('Administrator', 'Billing Staff'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';

  let list = db.billingRecords.map((b) => ({
    ...b,
    patientName: patientMap.get(b.patientId)?.fullName ?? 'Unknown',
    patientCode: patientMap.get(b.patientId)?.patientCode ?? '',
  }));
  if (status !== 'all') list = list.filter((b) => b.status === status);
  if (q) {
    list = list.filter(
      (b) =>
        b.invoiceNumber.toLowerCase().includes(q) ||
        b.patientName.toLowerCase().includes(q) ||
        b.serviceDescription.toLowerCase().includes(q),
    );
  }
  res.json(list);
});

const billingCreateSchema = z.object({
  patientId: z.string().min(1),
  appointmentId: z.string().optional(),
  serviceDescription: z.string().trim().min(3).max(200),
  totalAmount: z.number().finite().positive().max(1000000),
  paidAmount: z.number().finite().min(0).max(1000000).default(0),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  inquiryNotes: z.string().trim().max(400).optional(),
});

app.post(
  '/api/billing',
  requireAuth,
  requireRoles('Administrator', 'Billing Staff'),
  (req: AuthedRequest, res: Response) => {
    const parsed = billingCreateSchema.safeParse({
      ...req.body,
      totalAmount: Number(req.body?.totalAmount),
      paidAmount: Number(req.body?.paidAmount ?? 0),
    });
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid invoice data.' });
      return;
    }
    const db = getDb();
    if (!db.patients.some((p) => p.id === parsed.data.patientId)) {
      res.status(404).json({ error: 'Patient not found.' });
      return;
    }
    const paidAmount = Math.min(parsed.data.paidAmount, parsed.data.totalAmount);
    const status: BillingStatus =
      paidAmount >= parsed.data.totalAmount
        ? 'Paid'
        : paidAmount > 0
          ? 'Partially Paid'
          : 'Pending';
    const now = new Date().toISOString();
    const record = {
      id: createId('bill'),
      invoiceNumber: `INV-${new Date().getUTCFullYear()}-${101 + db.billingRecords.length + Math.floor(Math.random() * 40)}`,
      patientId: parsed.data.patientId,
      appointmentId: parsed.data.appointmentId,
      serviceDescription: parsed.data.serviceDescription,
      totalAmount: parsed.data.totalAmount,
      paidAmount,
      dueDate: parsed.data.dueDate,
      status,
      inquiryNotes: parsed.data.inquiryNotes,
      createdAt: now,
      updatedAt: now,
    };
    db.billingRecords.unshift(record);
    saveDb();
    recordAudit(
      req.user!,
      'CREATE_INVOICE',
      'billing',
      record.id,
      `Created ${record.invoiceNumber} for $${record.totalAmount.toFixed(2)} (${record.status}).`,
    );
    res.status(201).json(record);
  },
);

const billingUpdateSchema = z.object({
  paidAmount: z.number().finite().min(0).optional(),
  inquiryNotes: z.string().trim().max(500).optional(),
});

app.patch(
  '/api/billing/:id',
  requireAuth,
  requireRoles('Administrator', 'Billing Staff'),
  (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const rec = db.billingRecords.find((b) => b.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Billing record not found.' });
      return;
    }
    const parsed = billingUpdateSchema.safeParse({
      paidAmount: req.body?.paidAmount !== undefined ? Number(req.body.paidAmount) : undefined,
      inquiryNotes: req.body?.inquiryNotes,
    });
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid billing update.' });
      return;
    }
    if (parsed.data.paidAmount !== undefined) {
      rec.paidAmount = Math.min(Math.max(0, parsed.data.paidAmount), rec.totalAmount);
      rec.status =
        rec.paidAmount >= rec.totalAmount
          ? 'Paid'
          : rec.paidAmount > 0
            ? 'Partially Paid'
            : 'Pending';
    }
    if (parsed.data.inquiryNotes !== undefined) {
      rec.inquiryNotes = parsed.data.inquiryNotes;
    }
    rec.updatedAt = new Date().toISOString();
    saveDb();
    recordAudit(
      req.user!,
      'UPDATE_BILLING_RECORD',
      'billing',
      rec.id,
      `Updated ${rec.invoiceNumber}: paid $${rec.paidAmount.toFixed(2)} / $${rec.totalAmount.toFixed(2)} (${rec.status}).`,
    );
    res.json(rec);
  },
);

// Administrative Document Upload & AI Analysis
app.get('/api/documents', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const docs = db.documents.map(({ storedName: _s, ...doc }) => ({
    ...doc,
    patientName: doc.patientId ? patientMap.get(doc.patientId)?.fullName : undefined,
  }));
  res.json(docs);
});

app.post(
  '/api/documents/upload',
  requireAuth,
  (req: AuthedRequest, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'File upload rejected.' });
        return;
      }
      next();
    });
  },
  async (req: AuthedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a PDF, PNG, JPEG, or TXT document to upload.' });
        return;
      }
      if (!validateFileSignature(file.mimetype, file.buffer)) {
        res.status(400).json({ error: 'File contents do not match the declared file type.' });
        return;
      }
      const safeOriginal = sanitizeFileName(file.originalname);
      const ext = path.extname(safeOriginal) || '.bin';
      const storedName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const targetPath = path.resolve(UPLOAD_DIR, storedName);
      if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination.' });
        return;
      }
      if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      }
      fs.writeFileSync(targetPath, file.buffer);

      const analysis = await analyzeDocumentWithAI({
        fileName: safeOriginal,
        mimeType: file.mimetype,
        buffer: file.buffer,
      });

      const db = getDb();
      const patientId =
        typeof req.body?.patientId === 'string' && req.body.patientId.trim()
          ? req.body.patientId.trim()
          : undefined;

      const doc = {
        id: createId('doc'),
        patientId: patientId && db.patients.some((p) => p.id === patientId) ? patientId : undefined,
        fileName: safeOriginal,
        storedName,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        category: analysis.category,
        extractedText: analysis.extractedText,
        aiSummary: analysis.aiSummary,
        keyFields: analysis.keyFields,
        processingStatus: 'Pending Review' as const,
        aiMode: analysis.aiMode,
        uploadedBy: req.user!.name,
        createdAt: new Date().toISOString(),
      };
      db.documents.unshift(doc);

      // Always route extracted documents to Human Approval queue (never auto-approve)
      const approval = {
        id: createId('apr'),
        requestType: 'Document Approval' as const,
        title: `Review Document: ${doc.fileName}`,
        description: `Uploaded by ${req.user!.name} (${doc.category}). Verify extracted fields before marking approved.`,
        aiSuggestion: doc.aiSummary,
        requestedPayload: { documentId: doc.id, newStatus: 'Approved' },
        entityType: 'document',
        entityId: doc.id,
        status: 'Pending' as const,
        requestedBy: req.user!.id,
        requestedByName: 'Document Processing Agent',
        assignedRole: 'Administrator' as UserRole,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.approvalRequests.unshift(approval);
      saveDb();

      recordAudit(
        req.user!,
        'UPLOAD_DOCUMENT',
        'document',
        doc.id,
        `Uploaded ${doc.fileName} (${doc.category}); AI mode=${doc.aiMode}; queued for human review.`,
      );
      createNotification(
        'New document ready for staff review',
        `${doc.fileName} (${doc.category}) is awaiting approval.`,
        'document',
        'Administrator',
        'document',
        doc.id,
      );

      const { storedName: _s, ...safeDoc } = doc;
      res.status(201).json(safeDoc);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to process uploaded document.',
      });
    }
  },
);

app.patch(
  '/api/documents/:id/review',
  requireAuth,
  requireRoles('Administrator', 'Insurance Staff'),
  (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const doc = db.documents.find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const status = req.body?.status;
    if (status !== 'Approved' && status !== 'Rejected') {
      res.status(400).json({ error: 'Status must be Approved or Rejected.' });
      return;
    }
    doc.processingStatus = status;
    doc.reviewedBy = req.user!.name;
    doc.reviewedAt = new Date().toISOString();
    saveDb();
    recordAudit(req.user!, 'REVIEW_DOCUMENT', 'document', doc.id, `Marked ${doc.fileName} as ${status}.`);
    const { storedName: _s, ...safeDoc } = doc;
    res.json(safeDoc);
  },
);

// Human Approval Queue
app.get('/api/approvals', requireAuth, (_req, res) => {
  res.json(getDb().approvalRequests);
});

app.post(
  '/api/approvals/:id/decision',
  requireAuth,
  (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const approval = db.approvalRequests.find((a) => a.id === req.params.id);
    if (!approval) {
      res.status(404).json({ error: 'Approval request not found.' });
      return;
    }
    if (approval.status !== 'Pending') {
      res.status(409).json({ error: 'This approval request has already been decided.' });
      return;
    }
    // Enforce assigned role or Administrator
    if (req.user!.role !== 'Administrator' && req.user!.role !== approval.assignedRole) {
      res.status(403).json({
        error: `Only ${approval.assignedRole} or Administrator can decide this request.`,
      });
      return;
    }
    const decision = req.body?.decision;
    const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim().slice(0, 400) : '';
    if (decision !== 'Approved' && decision !== 'Rejected') {
      res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
      return;
    }

    approval.status = decision;
    approval.reviewedBy = req.user!.id;
    approval.reviewedByName = req.user!.name;
    approval.reviewNote = reviewNote;
    approval.updatedAt = new Date().toISOString();

    // Apply approved safe side-effect
    if (decision === 'Approved') {
      if (approval.entityType === 'document' && approval.entityId) {
        const doc = db.documents.find((d) => d.id === approval.entityId);
        if (doc) {
          doc.processingStatus = 'Approved';
          doc.reviewedBy = req.user!.name;
          doc.reviewedAt = approval.updatedAt;
        }
      } else if (approval.entityType === 'insurance' && approval.entityId) {
        const ins = db.insuranceRecords.find((r) => r.id === approval.entityId);
        const newStatus = approval.requestedPayload.newStatus;
        if (
          ins &&
          (newStatus === 'Under Review' || newStatus === 'Verified' || newStatus === 'Rejected')
        ) {
          ins.status = newStatus;
          if (newStatus === 'Verified') ins.verifiedBy = req.user!.name;
          ins.updatedAt = approval.updatedAt;
        }
      } else if (approval.entityType === 'billing' && approval.entityId) {
        const bill = db.billingRecords.find((b) => b.id === approval.entityId);
        const note = approval.requestedPayload.inquiryNote;
        if (bill && typeof note === 'string') {
          bill.inquiryNotes = note;
          bill.updatedAt = approval.updatedAt;
        }
      }
    }

    saveDb();
    recordAudit(
      req.user!,
      `APPROVAL_${decision.toUpperCase()}`,
      'approval',
      approval.id,
      `${decision} "${approval.title}".${reviewNote ? ` Note: ${reviewNote}` : ''}`,
    );
    res.json(approval);
  },
);

// Notifications & Audit Logs
app.get('/api/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const list = db.notifications.filter(
    (n) =>
      req.user!.role === 'Administrator' ||
      n.targetRole === 'All' ||
      n.targetRole === req.user!.role,
  );
  res.json(list);
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const n = db.notifications.find((item) => item.id === req.params.id);
  if (!n) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  n.isRead = true;
  saveDb();
  res.json(n);
});

app.get('/api/audit-logs', requireAuth, requireRoles('Administrator'), (_req, res) => {
  res.json(getDb().auditLogs);
});

// AI Administrative Chatbot (Coordinator + 6 Specialized Logical Agents)
app.get('/api/chat/history', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const messages = db.chatMessages.filter((m) => m.userId === req.user!.id);
  res.json({
    aiMode: isLiveAiAvailable() ? 'live' : 'demo',
    messages,
  });
});

app.delete('/api/chat/history', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  db.chatMessages = db.chatMessages.filter((m) => m.userId !== req.user!.id);
  saveDb();
  res.json({ ok: true });
});

app.post('/api/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 2000) {
      res.status(400).json({ error: 'Please enter a message (max 2000 characters).' });
      return;
    }

    const db = getDb();
    const userHistory = db.chatMessages
      .filter((m) => m.userId === req.user!.id)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    const userMsg = {
      id: createId('msg'),
      userId: req.user!.id,
      role: 'user' as const,
      content: message,
      createdAt: new Date().toISOString(),
    };
    db.chatMessages.push(userMsg);

    const result = await runAgentCoordinator(message, req.user!, userHistory);

    let createdApprovalId: string | undefined;
    if (result.approvalProposal) {
      const appr = {
        id: createId('apr'),
        requestType: result.approvalProposal.requestType,
        title: result.approvalProposal.title,
        description: result.approvalProposal.description,
        aiSuggestion: result.approvalProposal.aiSuggestion,
        requestedPayload: { source: 'MediAdmin Assistant', request: message },
        entityType: result.approvalProposal.entityType,
        entityId: result.approvalProposal.entityId,
        status: 'Pending' as const,
        requestedBy: req.user!.id,
        requestedByName: result.agentName,
        assignedRole: result.approvalProposal.assignedRole,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.approvalRequests.unshift(appr);
      createdApprovalId = appr.id;
      createNotification(
        'AI action proposal awaiting approval',
        appr.title,
        'approval',
        appr.assignedRole,
        'approval',
        appr.id,
      );
    }

    const assistantMsg = {
      id: createId('msg'),
      userId: req.user!.id,
      role: 'assistant' as const,
      agentName: result.agentName,
      content: result.reply,
      aiMode: result.aiMode,
      createdApprovalId,
      suggestedSteps: result.suggestedSteps,
      createdAt: new Date().toISOString(),
    };
    db.chatMessages.push(assistantMsg);
    if (db.chatMessages.length > 400) {
      db.chatMessages = db.chatMessages.slice(-400);
    }
    saveDb();

    recordAudit(
      req.user!,
      'AI_CHAT_REQUEST',
      'chat',
      assistantMsg.id,
      `Routed to ${result.agentName} (${result.aiMode} mode)${
        createdApprovalId ? `; queued approval ${createdApprovalId}` : ''
      }.`,
    );

    res.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      aiMode: result.aiMode,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to reach MediAdmin AI service.',
    });
  }
});

// Mount Vite middleware in dev, or serve static build in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediAdmin AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MediAdmin AI server:', err);
  process.exit(1);
});
