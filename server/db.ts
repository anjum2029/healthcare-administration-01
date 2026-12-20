import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  SafeUser,
  UserRole,
  Department,
  Doctor,
  Patient,
  Appointment,
  InsuranceRecord,
  BillingRecord,
  AdminDocument,
  AppNotification,
  AuditLog,
  ApprovalRequest,
  ChatMessage,
} from '../shared/types.ts';

export interface StoredUser extends SafeUser {
  passwordHash: string;
  passwordSalt: string;
}

export interface StoredDocument extends AdminDocument {
  storedName?: string;
}

export interface DatabaseState {
  users: StoredUser[];
  departments: Department[];
  doctors: Doctor[];
  patients: Patient[];
  appointments: Appointment[];
  insuranceRecords: InsuranceRecord[];
  billingRecords: BillingRecord[];
  documents: StoredDocument[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  approvalRequests: ApprovalRequest[];
  chatMessages: ChatMessage[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'mediadmin-store.json');

function isoDateOffset(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function isoTimestampOffset(hours: number): string {
  const d = new Date();
  d.setUTCHours(d.getUTCHours() + hours);
  return d.toISOString();
}

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function toSafeUser(user: StoredUser): SafeUser {
  const { passwordHash: _h, passwordSalt: _s, ...safe } = user;
  return safe;
}

function buildSeedState(): DatabaseState {
  const today = isoDateOffset(0);
  const yesterday = isoDateOffset(-1);
  const twoDaysAgo = isoDateOffset(-2);
  const tomorrow = isoDateOffset(1);
  const inTwoDays = isoDateOffset(2);
  const inThreeDays = isoDateOffset(3);

  const departments: Department[] = [
    {
      id: 'dept-im',
      name: 'Internal Medicine',
      code: 'IM',
      location: 'Wing A, Floor 2',
      description: 'General adult consultations, preventive check-ups, and chronic care follow-ups.',
    },
    {
      id: 'dept-cardio',
      name: 'Cardiology',
      code: 'CAR',
      location: 'Wing B, Floor 3',
      description: 'Outpatient cardiac evaluations, ECG scheduling, and specialist follow-ups.',
    },
    {
      id: 'dept-neuro',
      name: 'Neurology',
      code: 'NEU',
      location: 'Wing C, Floor 4',
      description: 'Neurological outpatient clinics, migraine reviews, and diagnostic referrals.',
    },
    {
      id: 'dept-ortho',
      name: 'Orthopedics',
      code: 'ORT',
      location: 'Wing A, Floor 1',
      description: 'Musculoskeletal clinic, mobility assessments, and post-injury visits.',
    },
    {
      id: 'dept-peds',
      name: 'Pediatrics',
      code: 'PED',
      location: 'Wing D, Floor 1',
      description: 'Child wellness appointments, routine vaccinations, and family care.',
    },
  ];

  const doctors: Doctor[] = [
    {
      id: 'doc-evans',
      fullName: 'Dr. David Evans',
      departmentId: 'dept-im',
      specialty: 'Internal Medicine',
      email: 'd.evans@mediadmin-demo.local',
      phone: '+1 (555) 210-4401',
      availabilityDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      slotDurationMin: 30,
      avatarUrl: '/src/assets/images/doctor_cardio_1797760989749.jpg',
    },
    {
      id: 'doc-brooks',
      fullName: 'Dr. Hannah Brooks',
      departmentId: 'dept-neuro',
      specialty: 'Neurology',
      email: 'h.brooks@mediadmin-demo.local',
      phone: '+1 (555) 210-4402',
      availabilityDays: ['Mon', 'Wed', 'Thu', 'Fri'],
      slotDurationMin: 30,
      avatarUrl: '/src/assets/images/doctor_neuro_1797760990484.jpg',
    },
    {
      id: 'doc-patel',
      fullName: 'Dr. Rajesh Patel',
      departmentId: 'dept-cardio',
      specialty: 'Cardiology',
      email: 'r.patel@mediadmin-demo.local',
      phone: '+1 (555) 210-4403',
      availabilityDays: ['Tue', 'Wed', 'Thu', 'Fri'],
      slotDurationMin: 30,
    },
    {
      id: 'doc-kim',
      fullName: 'Dr. Lauren Kim',
      departmentId: 'dept-ortho',
      specialty: 'Orthopedics',
      email: 'l.kim@mediadmin-demo.local',
      phone: '+1 (555) 210-4404',
      availabilityDays: ['Mon', 'Tue', 'Thu'],
      slotDurationMin: 30,
    },
    {
      id: 'doc-gomez',
      fullName: 'Dr. Carlos Gomez',
      departmentId: 'dept-peds',
      specialty: 'Pediatrics',
      email: 'c.gomez@mediadmin-demo.local',
      phone: '+1 (555) 210-4405',
      availabilityDays: ['Mon', 'Tue', 'Wed', 'Fri'],
      slotDurationMin: 30,
    },
  ];

  // Fictional demonstration patients only
  const patients: Patient[] = [
    {
      id: 'pat-1001',
      patientCode: 'PT-1001',
      fullName: 'Priya Nair',
      dob: '1991-04-12',
      contactNumber: '+1 (555) 301-8812',
      email: 'priya.nair@example.test',
      address: '214 Cedar Lane, Apt 4B, Brookhaven',
      emergencyContact: 'Arjun Nair (+1 555 301-8813)',
      isActive: true,
      notes: 'Prefers morning appointment reminders.',
      registrationDate: isoDateOffset(-45),
      updatedAt: isoTimestampOffset(-18),
    },
    {
      id: 'pat-1002',
      patientCode: 'PT-1002',
      fullName: 'Daniel Mercer',
      dob: '1978-09-23',
      contactNumber: '+1 (555) 302-1944',
      email: 'daniel.mercer@example.test',
      address: '89 Harbor View Drive, Westgate',
      emergencyContact: 'Claire Mercer (+1 555 302-1945)',
      isActive: true,
      notes: 'Updated insurance policy card requested at check-in.',
      registrationDate: isoDateOffset(-38),
      updatedAt: isoTimestampOffset(-10),
    },
    {
      id: 'pat-1003',
      patientCode: 'PT-1003',
      fullName: 'Meera Krishnan',
      dob: '1986-12-03',
      contactNumber: '+1 (555) 303-5521',
      email: 'meera.krishnan@example.test',
      address: '402 Oakridge Blvd, Northfield',
      emergencyContact: 'Vikram Krishnan (+1 555 303-5522)',
      isActive: true,
      registrationDate: isoDateOffset(-31),
      updatedAt: isoTimestampOffset(-5),
    },
    {
      id: 'pat-1004',
      patientCode: 'PT-1004',
      fullName: 'Thomas Gallagher',
      dob: '1965-02-19',
      contactNumber: '+1 (555) 304-7710',
      email: 'thomas.gallagher@example.test',
      address: '15 Maple Court, Fairview',
      emergencyContact: 'Eileen Gallagher (+1 555 304-7711)',
      isActive: true,
      notes: 'Requires wheelchair-accessible consultation room.',
      registrationDate: isoDateOffset(-27),
      updatedAt: isoTimestampOffset(-24),
    },
    {
      id: 'pat-1005',
      patientCode: 'PT-1005',
      fullName: 'Aisha Rahman',
      dob: '1994-07-30',
      contactNumber: '+1 (555) 305-6090',
      email: 'aisha.rahman@example.test',
      address: '718 Elmwood Street, Eastside',
      emergencyContact: 'Tariq Rahman (+1 555 305-6091)',
      isActive: true,
      registrationDate: isoDateOffset(-19),
      updatedAt: isoTimestampOffset(-12),
    },
    {
      id: 'pat-1006',
      patientCode: 'PT-1006',
      fullName: 'Samuel Okafor',
      dob: '1982-11-15',
      contactNumber: '+1 (555) 306-4430',
      email: 'samuel.okafor@example.test',
      address: '560 Birch Avenue, Oak Park',
      emergencyContact: 'Grace Okafor (+1 555 306-4431)',
      isActive: true,
      registrationDate: isoDateOffset(-14),
      updatedAt: isoTimestampOffset(-30),
    },
    {
      id: 'pat-1007',
      patientCode: 'PT-1007',
      fullName: 'Emily Sato',
      dob: '2016-05-08',
      contactNumber: '+1 (555) 307-2319',
      email: 'parent.sato@example.test',
      address: '301 Pinecrest Road, Hilltop',
      emergencyContact: 'Kenji Sato (+1 555 307-2320)',
      isActive: true,
      notes: 'Guardian contact listed for scheduling consent.',
      registrationDate: isoDateOffset(-9),
      updatedAt: isoTimestampOffset(-8),
    },
    {
      id: 'pat-1008',
      patientCode: 'PT-1008',
      fullName: 'Robert Alvarez',
      dob: '1972-03-27',
      contactNumber: '+1 (555) 308-9182',
      email: 'robert.alvarez@example.test',
      address: '920 Sunset Terrace, Meadowbrook',
      emergencyContact: 'Sofia Alvarez (+1 555 308-9183)',
      isActive: false,
      notes: 'Transferred to partner clinic; archived record.',
      registrationDate: isoDateOffset(-90),
      updatedAt: isoTimestampOffset(-120),
    },
  ];

  const appointments: Appointment[] = [
    {
      id: 'apt-2001',
      appointmentCode: 'AP-2001',
      patientId: 'pat-1001',
      doctorId: 'doc-evans',
      departmentId: 'dept-im',
      appointmentDate: today,
      appointmentTime: '09:30',
      reason: 'Annual administrative wellness check-in',
      status: 'Scheduled',
      reminderStatus: 'Marked Sent',
      reminderSchedule: '24h Before',
      createdAt: isoTimestampOffset(-48),
      updatedAt: isoTimestampOffset(-20),
    },
    {
      id: 'apt-2002',
      appointmentCode: 'AP-2002',
      patientId: 'pat-1002',
      doctorId: 'doc-patel',
      departmentId: 'dept-cardio',
      appointmentDate: today,
      appointmentTime: '11:00',
      reason: 'Follow-up scheduling review',
      status: 'Pending',
      reminderStatus: 'Queued',
      reminderSchedule: '24h Before',
      createdAt: isoTimestampOffset(-36),
      updatedAt: isoTimestampOffset(-10),
    },
    {
      id: 'apt-2003',
      appointmentCode: 'AP-2003',
      patientId: 'pat-1003',
      doctorId: 'doc-brooks',
      departmentId: 'dept-neuro',
      appointmentDate: today,
      appointmentTime: '14:00',
      reason: 'Consultation intake verification',
      status: 'Completed',
      reminderStatus: 'Marked Sent',
      reminderSchedule: '24h Before',
      createdAt: isoTimestampOffset(-72),
      updatedAt: isoTimestampOffset(-2),
    },
    {
      id: 'apt-2004',
      appointmentCode: 'AP-2004',
      patientId: 'pat-1004',
      doctorId: 'doc-kim',
      departmentId: 'dept-ortho',
      appointmentDate: today,
      appointmentTime: '15:30',
      reason: 'Post-visit mobility documentation',
      status: 'Scheduled',
      reminderStatus: 'Not Sent',
      reminderSchedule: '2h Before',
      createdAt: isoTimestampOffset(-28),
      updatedAt: isoTimestampOffset(-28),
    },
    {
      id: 'apt-2005',
      appointmentCode: 'AP-2005',
      patientId: 'pat-1005',
      doctorId: 'doc-evans',
      departmentId: 'dept-im',
      appointmentDate: yesterday,
      appointmentTime: '10:00',
      reason: 'New patient registration follow-up',
      status: 'Completed',
      reminderStatus: 'Marked Sent',
      reminderSchedule: '24h Before',
      createdAt: isoTimestampOffset(-96),
      updatedAt: isoTimestampOffset(-24),
    },
    {
      id: 'apt-2006',
      appointmentCode: 'AP-2006',
      patientId: 'pat-1006',
      doctorId: 'doc-patel',
      departmentId: 'dept-cardio',
      appointmentDate: yesterday,
      appointmentTime: '13:30',
      reason: 'Referral paperwork review',
      status: 'Cancelled',
      reminderStatus: 'Marked Sent',
      reminderSchedule: '48h Before',
      notes: 'Cancelled by patient request; reschedule pending.',
      createdAt: isoTimestampOffset(-110),
      updatedAt: isoTimestampOffset(-26),
    },
    {
      id: 'apt-2007',
      appointmentCode: 'AP-2007',
      patientId: 'pat-1007',
      doctorId: 'doc-gomez',
      departmentId: 'dept-peds',
      appointmentDate: tomorrow,
      appointmentTime: '10:30',
      reason: 'Routine pediatric check-in',
      status: 'Scheduled',
      reminderStatus: 'Queued',
      reminderSchedule: '24h Before',
      createdAt: isoTimestampOffset(-16),
      updatedAt: isoTimestampOffset(-16),
    },
    {
      id: 'apt-2008',
      appointmentCode: 'AP-2008',
      patientId: 'pat-1001',
      doctorId: 'doc-brooks',
      departmentId: 'dept-neuro',
      appointmentDate: inTwoDays,
      appointmentTime: '11:30',
      reason: 'Specialist referral appointment',
      status: 'Pending',
      reminderStatus: 'Not Sent',
      reminderSchedule: '48h Before',
      createdAt: isoTimestampOffset(-14),
      updatedAt: isoTimestampOffset(-14),
    },
    {
      id: 'apt-2009',
      appointmentCode: 'AP-2009',
      patientId: 'pat-1005',
      doctorId: 'doc-kim',
      departmentId: 'dept-ortho',
      appointmentDate: inThreeDays,
      appointmentTime: '09:00',
      reason: 'Orthopedic intake consultation',
      status: 'Scheduled',
      reminderStatus: 'Not Sent',
      reminderSchedule: '48h Before',
      createdAt: isoTimestampOffset(-12),
      updatedAt: isoTimestampOffset(-12),
    },
    {
      id: 'apt-2010',
      appointmentCode: 'AP-2010',
      patientId: 'pat-1003',
      doctorId: 'doc-evans',
      departmentId: 'dept-im',
      appointmentDate: twoDaysAgo,
      appointmentTime: '16:00',
      reason: 'Administrative records update',
      status: 'Completed',
      reminderStatus: 'Marked Sent',
      reminderSchedule: '24h Before',
      createdAt: isoTimestampOffset(-120),
      updatedAt: isoTimestampOffset(-50),
    },
  ];

  const insuranceRecords: InsuranceRecord[] = [
    {
      id: 'ins-3001',
      patientId: 'pat-1001',
      providerName: 'BlueCross Horizon',
      policyNumber: 'BCH-88412-90',
      groupNumber: 'GRP-4401',
      planType: 'PPO Gold',
      coverageLimit: 50000,
      expiryDate: isoDateOffset(180),
      status: 'Verified',
      verifiedBy: 'Insurance Desk',
      createdAt: isoTimestampOffset(-300),
      updatedAt: isoTimestampOffset(-48),
    },
    {
      id: 'ins-3002',
      patientId: 'pat-1002',
      providerName: 'Aetna CarePlus',
      policyNumber: 'ACP-51029-44',
      groupNumber: 'GRP-2190',
      planType: 'HMO Standard',
      coverageLimit: 35000,
      expiryDate: isoDateOffset(120),
      status: 'Pending',
      notes: 'Awaiting updated front/back insurance card scan.',
      documentId: 'doc-5001',
      createdAt: isoTimestampOffset(-40),
      updatedAt: isoTimestampOffset(-40),
    },
    {
      id: 'ins-3003',
      patientId: 'pat-1003',
      providerName: 'UnitedHealth Shield',
      policyNumber: 'UHS-77401-12',
      groupNumber: 'GRP-8802',
      planType: 'PPO Platinum',
      coverageLimit: 100000,
      expiryDate: isoDateOffset(240),
      status: 'Under Review',
      notes: 'Policy holder employer name matches; verifying effective date.',
      createdAt: isoTimestampOffset(-22),
      updatedAt: isoTimestampOffset(-6),
    },
    {
      id: 'ins-3004',
      patientId: 'pat-1004',
      providerName: 'Cigna MetroHealth',
      policyNumber: 'CMH-33982-05',
      groupNumber: 'GRP-1120',
      planType: 'Senior Advantage',
      coverageLimit: 75000,
      expiryDate: isoDateOffset(90),
      status: 'Verified',
      verifiedBy: 'Insurance Desk',
      createdAt: isoTimestampOffset(-220),
      updatedAt: isoTimestampOffset(-72),
    },
    {
      id: 'ins-3005',
      patientId: 'pat-1006',
      providerName: 'CareFirst Select',
      policyNumber: 'CFS-19044-88',
      groupNumber: 'GRP-6055',
      planType: 'EPO Basic',
      coverageLimit: 25000,
      expiryDate: isoDateOffset(-10),
      status: 'Rejected',
      notes: 'Policy expired before requested appointment date. Patient notified.',
      createdAt: isoTimestampOffset(-140),
      updatedAt: isoTimestampOffset(-18),
    },
  ];

  const billingRecords: BillingRecord[] = [
    {
      id: 'bill-4001',
      invoiceNumber: 'INV-2026-101',
      patientId: 'pat-1001',
      appointmentId: 'apt-2001',
      serviceDescription: 'Internal Medicine Outpatient Consultation Fee',
      totalAmount: 185,
      paidAmount: 185,
      dueDate: isoDateOffset(10),
      status: 'Paid',
      createdAt: isoTimestampOffset(-72),
      updatedAt: isoTimestampOffset(-24),
    },
    {
      id: 'bill-4002',
      invoiceNumber: 'INV-2026-102',
      patientId: 'pat-1002',
      appointmentId: 'apt-2002',
      serviceDescription: 'Cardiology Follow-up & Diagnostic Administration',
      totalAmount: 420,
      paidAmount: 0,
      dueDate: isoDateOffset(14),
      status: 'Pending',
      inquiryNotes: 'Patient requested itemized insurance co-pay breakdown.',
      createdAt: isoTimestampOffset(-36),
      updatedAt: isoTimestampOffset(-10),
    },
    {
      id: 'bill-4003',
      invoiceNumber: 'INV-2026-103',
      patientId: 'pat-1003',
      appointmentId: 'apt-2003',
      serviceDescription: 'Neurology Specialist Intake Consultation',
      totalAmount: 310,
      paidAmount: 150,
      dueDate: isoDateOffset(7),
      status: 'Partially Paid',
      inquiryNotes: 'Initial deposit received; awaiting insurance adjustment.',
      createdAt: isoTimestampOffset(-60),
      updatedAt: isoTimestampOffset(-14),
    },
    {
      id: 'bill-4004',
      invoiceNumber: 'INV-2026-104',
      patientId: 'pat-1004',
      appointmentId: 'apt-2004',
      serviceDescription: 'Orthopedic Documentation & Records Fee',
      totalAmount: 240,
      paidAmount: 0,
      dueDate: isoDateOffset(20),
      status: 'Pending',
      createdAt: isoTimestampOffset(-20),
      updatedAt: isoTimestampOffset(-20),
    },
    {
      id: 'bill-4005',
      invoiceNumber: 'INV-2026-105',
      patientId: 'pat-1005',
      appointmentId: 'apt-2005',
      serviceDescription: 'New Patient Registration & Screening Admin',
      totalAmount: 145,
      paidAmount: 145,
      dueDate: isoDateOffset(-2),
      status: 'Paid',
      createdAt: isoTimestampOffset(-96),
      updatedAt: isoTimestampOffset(-48),
    },
    {
      id: 'bill-4006',
      invoiceNumber: 'INV-2026-106',
      patientId: 'pat-1007',
      appointmentId: 'apt-2007',
      serviceDescription: 'Pediatrics Routine Wellness Check-in',
      totalAmount: 160,
      paidAmount: 80,
      dueDate: isoDateOffset(12),
      status: 'Partially Paid',
      createdAt: isoTimestampOffset(-16),
      updatedAt: isoTimestampOffset(-8),
    },
  ];

  const documents: StoredDocument[] = [
    {
      id: 'doc-5001',
      patientId: 'pat-1002',
      fileName: 'aetna_policy_card_mercer.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 248320,
      category: 'Insurance Verification',
      extractedText:
        'Subscriber: Daniel Mercer | Plan: Aetna CarePlus HMO Standard | Policy: ACP-51029-44 | Group: GRP-2190 | Effective: 01/01/2026',
      aiSummary:
        'Fictional demonstration insurance card confirming subscriber name, HMO Standard plan, and policy number ACP-51029-44. Requires staff verification against eligibility portal before approval.',
      keyFields: {
        Patient: 'Daniel Mercer',
        Provider: 'Aetna CarePlus',
        'Policy Number': 'ACP-51029-44',
        'Group Number': 'GRP-2190',
        'Effective Date': '2026-01-01',
      },
      processingStatus: 'Pending Review',
      aiMode: 'manual',
      uploadedBy: 'Demo Seed',
      createdAt: isoTimestampOffset(-38),
    },
    {
      id: 'doc-5002',
      patientId: 'pat-1001',
      fileName: 'neuro_referral_intake_nair.txt',
      mimeType: 'text/plain',
      sizeBytes: 1842,
      category: 'Referral Form',
      extractedText:
        'Administrative Referral Intake — Patient: Priya Nair (PT-1001). Referred from Internal Medicine (Dr. David Evans) to Neurology (Dr. Hannah Brooks) for scheduling priority review.',
      aiSummary:
        'Standard internal administrative referral form moving patient PT-1001 from Internal Medicine to Neurology. Ready for receptionist confirmation and appointment linking.',
      keyFields: {
        Patient: 'Priya Nair (PT-1001)',
        'Referring Doctor': 'Dr. David Evans',
        'Target Department': 'Neurology',
        Type: 'Internal Referral',
      },
      processingStatus: 'Approved',
      aiMode: 'manual',
      uploadedBy: 'Demo Seed',
      reviewedBy: 'Admin Operations',
      reviewedAt: isoTimestampOffset(-12),
      createdAt: isoTimestampOffset(-26),
    },
  ];

  const approvalRequests: ApprovalRequest[] = [
    {
      id: 'apr-6001',
      requestType: 'Update Insurance Status',
      title: 'Verify Aetna Policy ACP-51029-44',
      description:
        'Insurance card uploaded for Daniel Mercer (PT-1002). Extracted policy number matches pending record INS-3002.',
      aiSuggestion:
        'Recommend marking insurance record as "Under Review" until staff confirms active payer coverage.',
      requestedPayload: {
        insuranceId: 'ins-3002',
        newStatus: 'Under Review',
      },
      entityType: 'insurance',
      entityId: 'ins-3002',
      status: 'Pending',
      requestedBy: 'system-seed',
      requestedByName: 'Insurance Management Agent',
      assignedRole: 'Insurance Staff',
      createdAt: isoTimestampOffset(-9),
      updatedAt: isoTimestampOffset(-9),
    },
    {
      id: 'apr-6002',
      requestType: 'Billing Adjustment',
      title: 'Confirm Co-Pay Breakdown for INV-2026-102',
      description:
        'Daniel Mercer requested an itemized administrative billing review prior to final payment update.',
      aiSuggestion:
        'Keep invoice status as Pending and attach an itemized fee summary for Billing Staff sign-off.',
      requestedPayload: {
        billingId: 'bill-4002',
        inquiryNote: 'Itemized breakdown prepared for staff review.',
      },
      entityType: 'billing',
      entityId: 'bill-4002',
      status: 'Pending',
      requestedBy: 'system-seed',
      requestedByName: 'Billing Assistance Agent',
      assignedRole: 'Billing Staff',
      createdAt: isoTimestampOffset(-5),
      updatedAt: isoTimestampOffset(-5),
    },
    {
      id: 'apr-6003',
      requestType: 'Document Approval',
      title: 'Approve Extracted Fields: aetna_policy_card_mercer.pdf',
      description:
        'Document processing extracted policy details for PT-1002. Human verification required before updating official record.',
      aiSuggestion:
        'Staff should inspect policy number ACP-51029-44 and group number GRP-2190 against the original file.',
      requestedPayload: {
        documentId: 'doc-5001',
        newStatus: 'Approved',
      },
      entityType: 'document',
      entityId: 'doc-5001',
      status: 'Pending',
      requestedBy: 'system-seed',
      requestedByName: 'Document Processing Agent',
      assignedRole: 'Administrator',
      createdAt: isoTimestampOffset(-3),
      updatedAt: isoTimestampOffset(-3),
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'not-7001',
      title: 'Upcoming appointment reminder pending',
      message: 'Thomas Gallagher (AP-2004) scheduled today at 15:30 has not been marked sent.',
      type: 'reminder',
      targetRole: 'Receptionist',
      isRead: false,
      relatedEntityType: 'appointment',
      relatedEntityId: 'apt-2004',
      createdAt: isoTimestampOffset(-4),
    },
    {
      id: 'not-7002',
      title: 'Insurance review awaiting approval',
      message: 'Aetna CarePlus policy ACP-51029-44 requires human verification.',
      type: 'insurance',
      targetRole: 'Insurance Staff',
      isRead: false,
      relatedEntityType: 'approval',
      relatedEntityId: 'apr-6001',
      createdAt: isoTimestampOffset(-9),
    },
    {
      id: 'not-7003',
      title: 'Billing inquiry logged',
      message: 'Invoice INV-2026-102 has a pending co-pay breakdown inquiry.',
      type: 'billing',
      targetRole: 'Billing Staff',
      isRead: false,
      relatedEntityType: 'billing',
      relatedEntityId: 'bill-4002',
      createdAt: isoTimestampOffset(-5),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'aud-8001',
      actorUserId: 'system-seed',
      actorName: 'System Seed',
      actorRole: 'Administrator',
      action: 'INITIALIZE_DEMO_DATA',
      entityType: 'system',
      entityId: 'mediadmin-store',
      details: 'Loaded synthetic fictional clinic records for administrative demonstration.',
      createdAt: isoTimestampOffset(-48),
    },
    {
      id: 'aud-8002',
      actorUserId: 'system-seed',
      actorName: 'Document Processing Agent',
      actorRole: 'Administrator',
      action: 'QUEUE_APPROVAL_REQUEST',
      entityType: 'document',
      entityId: 'doc-5001',
      details: 'Queued extracted policy fields for human staff verification (never auto-approved).',
      createdAt: isoTimestampOffset(-3),
    },
  ];

  return {
    users: [], // Initial admin account is claimed on first run
    departments,
    doctors,
    patients,
    appointments,
    insuranceRecords,
    billingRecords,
    documents,
    notifications,
    auditLogs,
    approvalRequests,
    chatMessages: [],
  };
}

let cachedState: DatabaseState | null = null;

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

export function getDb(): DatabaseState {
  if (cachedState) return cachedState;
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseState;
      cachedState = {
        users: parsed.users ?? [],
        departments: parsed.departments ?? [],
        doctors: parsed.doctors ?? [],
        patients: parsed.patients ?? [],
        appointments: parsed.appointments ?? [],
        insuranceRecords: parsed.insuranceRecords ?? [],
        billingRecords: parsed.billingRecords ?? [],
        documents: parsed.documents ?? [],
        notifications: parsed.notifications ?? [],
        auditLogs: parsed.auditLogs ?? [],
        approvalRequests: parsed.approvalRequests ?? [],
        chatMessages: parsed.chatMessages ?? [],
      };
      return cachedState;
    } catch {
      // Fallback to fresh seed if store file is malformed
    }
  }
  cachedState = buildSeedState();
  saveDb();
  return cachedState;
}

export function saveDb(): void {
  if (!cachedState) return;
  ensureDirs();
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(cachedState, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function recordAudit(
  actor: { id: string; name: string; role: UserRole },
  action: string,
  entityType: string,
  entityId: string,
  details: string,
): AuditLog {
  const db = getDb();
  const entry: AuditLog = {
    id: createId('aud'),
    actorUserId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
  saveDb();
  return entry;
}

export function createNotification(
  title: string,
  message: string,
  type: AppNotification['type'],
  targetRole: UserRole | 'All',
  relatedEntityType?: string,
  relatedEntityId?: string,
): AppNotification {
  const db = getDb();
  const n: AppNotification = {
    id: createId('not'),
    title,
    message,
    type,
    targetRole,
    isRead: false,
    relatedEntityType,
    relatedEntityId,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(n);
  if (db.notifications.length > 200) {
    db.notifications = db.notifications.slice(0, 200);
  }
  saveDb();
  return n;
}
