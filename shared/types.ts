export type UserRole =
  | 'Administrator'
  | 'Receptionist'
  | 'Billing Staff'
  | 'Insurance Staff';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  avatarUrl?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  location: string;
  description: string;
}

export interface Doctor {
  id: string;
  fullName: string;
  departmentId: string;
  specialty: string;
  email: string;
  phone: string;
  availabilityDays: string[];
  slotDurationMin: number;
  avatarUrl?: string;
}

export interface Patient {
  id: string;
  patientCode: string;
  fullName: string;
  dob: string;
  contactNumber: string;
  email: string;
  address: string;
  emergencyContact: string;
  isActive: boolean;
  notes?: string;
  registrationDate: string;
  updatedAt: string;
}

export type AppointmentStatus = 'Scheduled' | 'Pending' | 'Completed' | 'Cancelled';
export type ReminderStatus = 'Not Sent' | 'Queued' | 'Marked Sent';
export type ReminderSchedule = '24h Before' | '48h Before' | '2h Before';

export interface Appointment {
  id: string;
  appointmentCode: string;
  patientId: string;
  doctorId: string;
  departmentId: string;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:MM
  reason: string;
  status: AppointmentStatus;
  reminderStatus: ReminderStatus;
  reminderSchedule: ReminderSchedule;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type InsuranceStatus = 'Pending' | 'Under Review' | 'Verified' | 'Rejected';

export interface InsuranceRecord {
  id: string;
  patientId: string;
  providerName: string;
  policyNumber: string;
  groupNumber: string;
  planType: string;
  coverageLimit: number;
  expiryDate: string;
  status: InsuranceStatus;
  documentId?: string;
  notes?: string;
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type BillingStatus = 'Paid' | 'Pending' | 'Partially Paid';

export interface BillingRecord {
  id: string;
  invoiceNumber: string;
  patientId: string;
  appointmentId?: string;
  serviceDescription: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: BillingStatus;
  inquiryNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type DocumentStatus =
  | 'Uploaded'
  | 'Processed'
  | 'Pending Review'
  | 'Approved'
  | 'Rejected';

export interface AdminDocument {
  id: string;
  patientId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: string;
  extractedText: string;
  aiSummary: string;
  keyFields: Record<string, string>;
  processingStatus: DocumentStatus;
  aiMode: 'live' | 'demo' | 'manual';
  uploadedBy: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'reminder' | 'approval' | 'insurance' | 'billing' | 'document';
  targetRole: UserRole | 'All';
  isRead: boolean;
  relatedEntityType?: string;
  relatedEntityId?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

export interface ApprovalRequest {
  id: string;
  requestType:
    | 'Create Appointment'
    | 'Reschedule Appointment'
    | 'Cancel Appointment'
    | 'Update Insurance Status'
    | 'Billing Adjustment'
    | 'Document Approval'
    | 'Patient Deactivation';
  title: string;
  description: string;
  aiSuggestion: string;
  requestedPayload: Record<string, unknown>;
  entityType: string;
  entityId?: string;
  status: ApprovalStatus;
  requestedBy: string;
  requestedByName: string;
  assignedRole: UserRole;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export type AgentName =
  | 'Administrative Coordinator Agent'
  | 'Patient Registration Agent'
  | 'Appointment Scheduling Agent'
  | 'Appointment Reminder Agent'
  | 'Insurance Management Agent'
  | 'Billing Assistance Agent'
  | 'Document Processing Agent';

export interface ChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  agentName?: AgentName;
  content: string;
  aiMode?: 'live' | 'demo';
  createdApprovalId?: string;
  suggestedSteps?: string[];
  createdAt: string;
}

export interface DashboardSummary {
  metrics: {
    totalPatients: number;
    activePatients: number;
    todaysAppointments: number;
    pendingAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    pendingInsurance: number;
    pendingBilling: number;
    outstandingBalance: number;
    pendingApprovals: number;
    pendingDocuments: number;
  };
  appointmentsByDay: Array<{
    date: string;
    label: string;
    scheduled: number;
    completed: number;
    cancelled: number;
  }>;
  departmentActivity: Array<{
    department: string;
    appointments: number;
  }>;
  billingBreakdown: Array<{
    status: string;
    amount: number;
    count: number;
  }>;
  recentAudit: AuditLog[];
  upcomingAppointments: Array<
    Appointment & { patientName: string; doctorName: string; departmentName: string }
  >;
}

export type PageId =
  | 'dashboard'
  | 'patients'
  | 'appointments'
  | 'reminders'
  | 'insurance'
  | 'billing'
  | 'documents'
  | 'approvals'
  | 'assistant'
  | 'audit'
  | 'users';
