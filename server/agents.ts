import { GoogleGenAI } from '@google/genai';
import type { AgentName, SafeUser } from '../shared/types.ts';
import { getDb } from './db.ts';

const GEMINI_MODEL = 'gemini-helium';

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) return null;
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isLiveAiAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

const VALID_AGENTS: AgentName[] = [
  'Administrative Coordinator Agent',
  'Patient Registration Agent',
  'Appointment Scheduling Agent',
  'Appointment Reminder Agent',
  'Insurance Management Agent',
  'Billing Assistance Agent',
  'Document Processing Agent',
];

function buildAuthorizedContext(user: SafeUser): string {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const doctorMap = new Map(db.doctors.map((d) => [d.id, d]));
  const deptMap = new Map(db.departments.map((d) => [d.id, d]));

  const lines: string[] = [
    `Logged-in staff role: ${user.role} (${user.name}).`,
    `Current date: ${today}.`,
    `Departments: ${db.departments.map((d) => `${d.name} (${d.code})`).join(', ')}.`,
    `Doctors: ${db.doctors
      .map((d) => `${d.fullName} - ${deptMap.get(d.departmentId)?.name ?? d.specialty}`)
      .join('; ')}.`,
  ];

  // Role-filtered patient directory summary
  const activePatients = db.patients.filter((p) => p.isActive);
  lines.push(
    `Registered active patients (${activePatients.length}): ${activePatients
      .slice(0, 12)
      .map((p) => `${p.patientCode} ${p.fullName}`)
      .join(', ')}.`,
  );

  // Appointments visible to Administrator and Receptionist (and summary counts for others)
  if (user.role === 'Administrator' || user.role === 'Receptionist') {
    const todaysAppts = db.appointments.filter((a) => a.appointmentDate === today);
    lines.push(
      `Today's appointments (${todaysAppts.length}): ${
        todaysAppts
          .map(
            (a) =>
              `${a.appointmentCode} ${a.appointmentTime} ${
                patientMap.get(a.patientId)?.fullName ?? a.patientId
              } with ${doctorMap.get(a.doctorId)?.fullName ?? a.doctorId} [${a.status}, reminder: ${
                a.reminderStatus
              }]`,
          )
          .join('; ') || 'None'
      }.`,
    );
    const pendingReminders = db.appointments.filter(
      (a) =>
        (a.status === 'Scheduled' || a.status === 'Pending') && a.reminderStatus !== 'Marked Sent',
    );
    lines.push(`Appointments awaiting reminder dispatch: ${pendingReminders.length}.`);
  }

  // Insurance visible to Administrator and Insurance Staff
  if (user.role === 'Administrator' || user.role === 'Insurance Staff') {
    const pendingIns = db.insuranceRecords.filter(
      (r) => r.status === 'Pending' || r.status === 'Under Review',
    );
    lines.push(
      `Pending/Under Review insurance records (${pendingIns.length}): ${
        pendingIns
          .map(
            (r) =>
              `${r.policyNumber} (${r.providerName}) for ${
                patientMap.get(r.patientId)?.fullName ?? r.patientId
              } [${r.status}]`,
          )
          .join('; ') || 'None'
      }.`,
    );
  }

  // Billing visible to Administrator and Billing Staff
  if (user.role === 'Administrator' || user.role === 'Billing Staff') {
    const unpaid = db.billingRecords.filter((b) => b.status !== 'Paid');
    const outstanding = unpaid.reduce((sum, b) => sum + Math.max(0, b.totalAmount - b.paidAmount), 0);
    lines.push(
      `Unpaid/partially paid invoices (${unpaid.length}, total outstanding $${outstanding.toFixed(
        2,
      )}): ${
        unpaid
          .map(
            (b) =>
              `${b.invoiceNumber} ${patientMap.get(b.patientId)?.fullName ?? b.patientId} $${(
                b.totalAmount - b.paidAmount
              ).toFixed(2)} due [${b.status}]`,
          )
          .join('; ') || 'None'
      }.`,
    );
  }

  // Documents & Approvals
  const pendingDocs = db.documents.filter(
    (d) => d.processingStatus === 'Pending Review' || d.processingStatus === 'Processed',
  );
  lines.push(
    `Documents awaiting staff review (${pendingDocs.length}): ${
      pendingDocs.map((d) => `${d.fileName} (${d.category})`).join('; ') || 'None'
    }.`,
  );

  const pendingApprovals = db.approvalRequests.filter((a) => a.status === 'Pending');
  lines.push(`Pending human approval requests: ${pendingApprovals.length}.`);

  return lines.join('\n');
}

export interface AgentChatResult {
  agentName: AgentName;
  reply: string;
  suggestedSteps: string[];
  aiMode: 'live' | 'demo';
  approvalProposal?: {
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
    entityType: string;
    entityId?: string;
    assignedRole: SafeUser['role'];
  };
}

function runDemoCoordinator(message: string, user: SafeUser): AgentChatResult {
  const lower = message.toLowerCase();
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const patientMap = new Map(db.patients.map((p) => [p.id, p]));
  const doctorMap = new Map(db.doctors.map((d) => [d.id, d]));

  if (
    /diagnos|prescrib|symptom|treatment|medicine|medication|dosage|chest pain|disease|cancer|cure/.test(
      lower,
    )
  ) {
    return {
      agentName: 'Administrative Coordinator Agent',
      reply:
        'MediAdmin Assistant handles administrative workflows only. I cannot diagnose medical conditions, recommend treatments, or prescribe medication. Please consult a qualified clinician or direct urgent medical questions to emergency care.',
      suggestedSteps: [
        'Schedule a consultation appointment with the appropriate department',
        'Ask a licensed physician to review clinical inquiries',
      ],
      aiMode: 'demo',
    };
  }

  if (/today|schedule|book|reschedul|cancel|appointment/.test(lower)) {
    const todays = db.appointments.filter((a) => a.appointmentDate === today);
    if (lower.includes('today')) {
      if (user.role !== 'Administrator' && user.role !== 'Receptionist') {
        return {
          agentName: 'Appointment Scheduling Agent',
          reply: `Your current role (${user.role}) does not have access to individual appointment schedules. Ask a Receptionist or Administrator to check today's ${todays.length} clinic visits.`,
          suggestedSteps: ['Open Dashboard for high-level metrics', 'Switch to an authorized role'],
          aiMode: 'demo',
        };
      }
      const list =
        todays.length > 0
          ? todays
              .map(
                (a) =>
                  `• ${a.appointmentTime} — ${patientMap.get(a.patientId)?.fullName ?? a.patientId} with ${
                    doctorMap.get(a.doctorId)?.fullName ?? a.doctorId
                  } (${a.status}, reminder: ${a.reminderStatus})`,
              )
              .join('\n')
          : 'No appointments are scheduled for today.';
      return {
        agentName: 'Appointment Scheduling Agent',
        reply: `Here are today's appointments (${today}):\n${list}`,
        suggestedSteps: [
          'Open Appointments to reschedule or update status',
          'Open Reminders to mark pending notifications as sent',
        ],
        aiMode: 'demo',
      };
    }
    return {
      agentName: 'Appointment Scheduling Agent',
      reply:
        'I can help prepare a booking or rescheduling request. Please specify: patient name or ID, preferred department/doctor, date, and time slot. All slot conflict checks run automatically and high-impact cancellations route through the Human Approval queue.',
      suggestedSteps: [
        'Open Appointments > Book Appointment to select a verified slot',
        'Provide patient, doctor, date, and time in your next message',
      ],
      aiMode: 'demo',
    };
  }

  if (/reminder|notify|upcoming/.test(lower)) {
    const unsent = db.appointments.filter(
      (a) =>
        (a.status === 'Scheduled' || a.status === 'Pending') && a.reminderStatus !== 'Marked Sent',
    );
    return {
      agentName: 'Appointment Reminder Agent',
      reply: `There are ${unsent.length} upcoming appointment(s) whose reminders are not yet marked as sent. Note: this app tracks reminder status internally and does not claim external SMS or email delivery without a connected messaging provider.`,
      suggestedSteps: [
        'Open Reminders to adjust 2h / 24h / 48h schedules',
        'Review each upcoming patient before marking a reminder sent',
      ],
      aiMode: 'demo',
    };
  }

  if (/insurance|policy|verif|coverage/.test(lower)) {
    if (user.role !== 'Administrator' && user.role !== 'Insurance Staff') {
      return {
        agentName: 'Insurance Management Agent',
        reply: `Your role (${user.role}) does not have access to detailed insurance policy records.`,
        suggestedSteps: ['Contact Insurance Staff for verification inquiries'],
        aiMode: 'demo',
      };
    }
    const pending = db.insuranceRecords.filter(
      (r) => r.status === 'Pending' || r.status === 'Under Review',
    );
    const list =
      pending
        .map(
          (r) =>
            `• ${r.policyNumber} (${r.providerName}) — ${
              patientMap.get(r.patientId)?.fullName ?? r.patientId
            } [${r.status}]`,
        )
        .join('\n') || 'No pending insurance records.';
    return {
      agentName: 'Insurance Management Agent',
      reply: `Pending and under-review insurance records (${pending.length}):\n${list}\n\nAI never approves insurance claims automatically; please verify eligibility before updating status.`,
      suggestedSteps: [
        'Open Insurance to inspect policy numbers and expiry dates',
        'Check Approvals to sign off on pending review requests',
      ],
      aiMode: 'demo',
    };
  }

  if (/bill|invoice|unpaid|payment|balance|fee/.test(lower)) {
    if (user.role !== 'Administrator' && user.role !== 'Billing Staff') {
      return {
        agentName: 'Billing Assistance Agent',
        reply: `Your role (${user.role}) does not have access to billing invoice records.`,
        suggestedSteps: ['Contact Billing Staff for payment inquiries'],
        aiMode: 'demo',
      };
    }
    const unpaid = db.billingRecords.filter((b) => b.status !== 'Paid');
    const total = unpaid.reduce((s, b) => s + Math.max(0, b.totalAmount - b.paidAmount), 0);
    const list =
      unpaid
        .map(
          (b) =>
            `• ${b.invoiceNumber} — ${patientMap.get(b.patientId)?.fullName ?? b.patientId}: $${(
              b.totalAmount - b.paidAmount
            ).toFixed(2)} remaining [${b.status}]`,
        )
        .join('\n') || 'All invoices are marked paid.';
    return {
      agentName: 'Billing Assistance Agent',
      reply: `Unpaid and partially paid invoices (${unpaid.length}, total outstanding $${total.toFixed(
        2,
      )}):\n${list}\n\nPayment updates are recorded manually for administrative tracking; no real payment gateway transactions are executed.`,
      suggestedSteps: [
        'Open Billing to record payment updates or inquiry notes',
        'Review Approval Queue for pending billing adjustments',
      ],
      aiMode: 'demo',
    };
  }

  if (/document|summar|pdf|upload|scan|extract/.test(lower)) {
    const pendingDocs = db.documents.filter(
      (d) => d.processingStatus === 'Pending Review' || d.processingStatus === 'Processed',
    );
    const list =
      pendingDocs
        .map((d) => `• ${d.fileName} (${d.category}) — ${d.aiSummary.slice(0, 110)}...`)
        .join('\n') || 'No documents are currently waiting for review.';
    return {
      agentName: 'Document Processing Agent',
      reply: `Documents awaiting human review (${pendingDocs.length}):\n${list}\n\nUpload a PDF, image, or text file in the Documents module for extraction and summary. All extracted fields require staff approval before modifying records.`,
      suggestedSteps: [
        'Open Documents to upload a file and review extracted fields',
        'Confirm accuracy before approving in the Approval Queue',
      ],
      aiMode: 'demo',
    };
  }

  if (/register|new patient|patient/.test(lower)) {
    return {
      agentName: 'Patient Registration Agent',
      reply:
        'To register a new patient, please collect the required fields: full name, date of birth, contact number, email address, residential address, and emergency contact. Use the Patients module to save the record with automatic Patient ID assignment.',
      suggestedSteps: [
        'Open Patients > Add Patient to enter synthetic demo information',
        'Link insurance details immediately after registration if applicable',
      ],
      aiMode: 'demo',
    };
  }

  return {
    agentName: 'Administrative Coordinator Agent',
    reply:
      'MediAdmin Assistant (Demo Mode) can route your request to six specialized administrative agents: Patient Registration, Appointment Scheduling, Appointment Reminders, Insurance Management, Billing Assistance, and Document Processing. Try asking: "Show today\'s appointments", "Find pending insurance documents", or "Show unpaid billing records".',
    suggestedSteps: [
      'Show today\'s appointments',
      'Find pending insurance documents',
      'Show unpaid billing records',
    ],
    aiMode: 'demo',
  };
}

export async function runAgentCoordinator(
  userMessage: string,
  user: SafeUser,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
): Promise<AgentChatResult> {
  const ai = getClient();
  if (!ai) {
    return runDemoCoordinator(userMessage, user);
  }

  const context = buildAuthorizedContext(user);
  const recentHistory = history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Staff' : 'Assistant'}: ${h.content}`)
    .join('\n');

  const systemInstruction = `You are MediAdmin Assistant, the Administrative Coordinator Agent for MediAdmin AI (a healthcare administrative automation platform).
Route each request to the most appropriate logical agent:
- Administrative Coordinator Agent
- Patient Registration Agent
- Appointment Scheduling Agent
- Appointment Reminder Agent
- Insurance Management Agent
- Billing Assistance Agent
- Document Processing Agent

STRICT SAFETY RULES:
1. Administrative tasks ONLY. Never diagnose diseases, recommend treatments, prescribe medication, or interpret clinical symptoms. If asked, politely decline and advise consulting a licensed clinician.
2. Never approve insurance claims, execute payments, or modify official records independently.
3. Only reference information authorized for the logged-in user's role provided below. Never invent patient records, invoice numbers, or delivery claims.
4. Clearly remind staff that reminders are internal statuses (no SMS/email sent unless a provider is integrated) and billing updates are record-keeping only.
5. Keep replies concise, structured, and actionable.`;

  const prompt = `Authorized workspace context:
${context}

Recent conversation:
${recentHistory || '(Start of session)'}

Latest staff request:
${userMessage}`;

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          agentName: { type: 'string' },
          reply: { type: 'string' },
          suggestedSteps: {
            type: 'array',
            items: { type: 'string' },
          },
          shouldCreateApproval: { type: 'boolean' },
          approvalTitle: { type: 'string' },
          approvalDescription: { type: 'string' },
          approvalSuggestion: { type: 'string' },
          approvalRequestType: { type: 'string' },
        },
        required: ['agentName', 'reply', 'suggestedSteps', 'shouldCreateApproval'],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('The AI service returned an empty response.');
  }
  const parsed = JSON.parse(raw) as {
    agentName: string;
    reply: string;
    suggestedSteps?: string[];
    shouldCreateApproval?: boolean;
    approvalTitle?: string;
    approvalDescription?: string;
    approvalSuggestion?: string;
    approvalRequestType?: string;
  };

  const agentName: AgentName = VALID_AGENTS.includes(parsed.agentName as AgentName)
    ? (parsed.agentName as AgentName)
    : 'Administrative Coordinator Agent';

  const result: AgentChatResult = {
    agentName,
    reply: parsed.reply,
    suggestedSteps: Array.isArray(parsed.suggestedSteps) ? parsed.suggestedSteps.slice(0, 4) : [],
    aiMode: 'live',
  };

  if (parsed.shouldCreateApproval && parsed.approvalTitle && parsed.approvalDescription) {
    const allowedTypes = [
      'Create Appointment',
      'Reschedule Appointment',
      'Cancel Appointment',
      'Update Insurance Status',
      'Billing Adjustment',
      'Document Approval',
      'Patient Deactivation',
    ] as const;
    const reqType = allowedTypes.includes(parsed.approvalRequestType as (typeof allowedTypes)[number])
      ? (parsed.approvalRequestType as (typeof allowedTypes)[number])
      : 'Document Approval';
    result.approvalProposal = {
      requestType: reqType,
      title: parsed.approvalTitle,
      description: parsed.approvalDescription,
      aiSuggestion: parsed.approvalSuggestion || 'Requires authorized staff review before execution.',
      entityType: 'workflow',
      assignedRole:
        reqType === 'Update Insurance Status'
          ? 'Insurance Staff'
          : reqType === 'Billing Adjustment'
            ? 'Billing Staff'
            : 'Administrator',
    };
  }

  return result;
}

export interface DocumentAnalysisResult {
  category: string;
  extractedText: string;
  aiSummary: string;
  keyFields: Record<string, string>;
  aiMode: 'live' | 'demo';
}

export async function analyzeDocumentWithAI(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<DocumentAnalysisResult> {
  const ai = getClient();
  const isText = params.mimeType === 'text/plain' || params.fileName.toLowerCase().endsWith('.txt');
  const textContent = isText ? params.buffer.toString('utf8').slice(0, 8000) : '';

  if (!ai) {
    const lowerName = params.fileName.toLowerCase();
    const category = lowerName.includes('insur') || lowerName.includes('policy') || lowerName.includes('aetna')
      ? 'Insurance Verification'
      : lowerName.includes('inv') || lowerName.includes('bill') || lowerName.includes('receipt')
        ? 'Billing Invoice'
        : lowerName.includes('refer')
          ? 'Referral Form'
          : 'Administrative Intake';
    const preview = textContent
      ? textContent.slice(0, 600)
      : `Binary file uploaded (${params.mimeType}, ${(params.buffer.length / 1024).toFixed(
          1,
        )} KB). Live Gemini extraction is unavailable because GEMINI_API_KEY is not configured; staff must review the attached file manually.`;
    return {
      category,
      extractedText: preview,
      aiSummary:
        'Demo Mode summary: Document stored safely and queued for manual staff verification. Configure GEMINI_API_KEY in Settings > Secrets for live multimodal OCR and summarization.',
      keyFields: {
        'File Name': params.fileName,
        'Detected Category': category,
        'Review Requirement': 'Manual Staff Verification',
      },
      aiMode: 'demo',
    };
  }

  const promptText = `Analyze this healthcare administrative document strictly for office operations (do NOT make clinical diagnoses or treatment recommendations).
Return JSON with:
- category: one of "Insurance Verification", "Billing Invoice", "Referral Form", "Patient Intake", "Administrative Notice"
- extractedText: faithful transcription/key text excerpts (administrative details only)
- aiSummary: 2-3 sentence summary noting that human staff review is required
- keyFields: array of { label, value } pairs (e.g., Patient Name, Policy Number, Invoice Number, Date, Provider)`;

  const contentBlocks: Array<Record<string, unknown>> = [];
  if (isText) {
    contentBlocks.push({
      type: 'text',
      text: `${promptText}\n\nDocument (${params.fileName}):\n${textContent}`,
    });
  } else if (params.mimeType === 'application/pdf') {
    contentBlocks.push({
      type: 'document',
      mime_type: 'application/pdf',
      data: params.buffer.toString('base64'),
    });
    contentBlocks.push({ type: 'text', text: promptText });
  } else if (params.mimeType === 'image/png' || params.mimeType === 'image/jpeg') {
    contentBlocks.push({
      type: 'image',
      mime_type: params.mimeType,
      data: params.buffer.toString('base64'),
    });
    contentBlocks.push({ type: 'text', text: promptText });
  } else {
    throw new Error('Unsupported document type for analysis.');
  }

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: contentBlocks as unknown as string,
    store: false,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          category: { type: 'string' },
          extractedText: { type: 'string' },
          aiSummary: { type: 'string' },
          keyFields: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                value: { type: 'string' },
              },
              required: ['label', 'value'],
            },
          },
        },
        required: ['category', 'extractedText', 'aiSummary', 'keyFields'],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Gemini returned an empty document analysis response.');
  }
  const parsed = JSON.parse(raw) as {
    category: string;
    extractedText: string;
    aiSummary: string;
    keyFields: Array<{ label: string; value: string }>;
  };

  const fieldsObj: Record<string, string> = {};
  for (const item of parsed.keyFields ?? []) {
    if (item.label && item.value) {
      fieldsObj[item.label] = item.value;
    }
  }

  return {
    category: parsed.category || 'Administrative Notice',
    extractedText: parsed.extractedText || '',
    aiSummary: parsed.aiSummary || '',
    keyFields: fieldsObj,
    aiMode: 'live',
  };
}
