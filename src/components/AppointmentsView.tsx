import React, { useEffect, useState } from 'react';
import { Plus, Search, CalendarClock, XCircle, CheckCircle2 } from 'lucide-react';
import type {
  Appointment,
  Department,
  Doctor,
  Patient,
  ReminderSchedule,
  SafeUser,
} from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import {
  PageHeader,
  StatusText,
  Modal,
  ConfirmDialog,
  EmptyState,
  LoadingRows,
  NoticeStrip,
} from './ui.tsx';

type EnrichedAppointment = Appointment & {
  patientName: string;
  patientCode: string;
  doctorName: string;
  departmentName: string;
};

const TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
];

export function AppointmentsView({
  user,
  onNotify,
}: {
  user: SafeUser;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const canEdit = user.role === 'Administrator' || user.role === 'Receptionist';
  const [appointments, setAppointments] = useState<EnrichedAppointment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [bookOpen, setBookOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<EnrichedAppointment | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EnrichedAppointment | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    patientId: '',
    departmentId: '',
    doctorId: '',
    appointmentDate: today,
    appointmentTime: '10:00',
    reason: '',
    reminderSchedule: '24h Before' as ReminderSchedule,
  });

  const [rescheduleForm, setRescheduleForm] = useState({
    appointmentDate: today,
    appointmentTime: '10:30',
    doctorId: '',
  });

  async function loadAll() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const [apts, depts, docs, pats] = await Promise.all([
        apiRequest<EnrichedAppointment[]>(`/api/appointments?${qs.toString()}`),
        apiRequest<Department[]>('/api/departments'),
        apiRequest<Doctor[]>('/api/doctors'),
        apiRequest<Patient[]>('/api/patients?status=active'),
      ]);
      setAppointments(apts);
      setDepartments(depts);
      setDoctors(docs);
      setPatients(pats);
      if (!form.departmentId && depts[0]) {
        const firstDoc = docs.find((d) => d.departmentId === depts[0].id);
        setForm((prev) => ({
          ...prev,
          patientId: prev.patientId || pats[0]?.id || '',
          departmentId: depts[0].id,
          doctorId: firstDoc?.id || docs[0]?.id || '',
        }));
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load appointments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [statusFilter]);

  const filteredDoctors = doctors.filter((d) => d.departmentId === form.departmentId);

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      await apiRequest('/api/appointments', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onNotify('success', 'Appointment scheduled with slot conflict verification.');
      setBookOpen(false);
      setForm((prev) => ({ ...prev, reason: '' }));
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to book appointment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setFormError('');
    setBusy(true);
    try {
      await apiRequest(`/api/appointments/${rescheduleTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...rescheduleForm,
          status: 'Scheduled',
        }),
      });
      onNotify('success', `Rescheduled ${rescheduleTarget.appointmentCode}.`);
      setRescheduleTarget(null);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Conflict detected.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusUpdate(apt: EnrichedAppointment, status: Appointment['status']) {
    setBusy(true);
    try {
      await apiRequest(`/api/appointments/${apt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify('success', `${apt.appointmentCode} marked ${status}.`);
      setCancelTarget(null);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appointment Management"
        description="Schedule, reschedule, and track outpatient visits. Duplicate bookings for the same doctor and time slot are blocked automatically."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setBookOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Book Appointment
            </button>
          )
        }
      />

      {/* Clinician Roster Strip featuring generated portraits */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {doctors.slice(0, 3).map((doc) => {
          const dept = departments.find((d) => d.id === doc.departmentId);
          return (
            <div
              key={doc.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3.5"
            >
              {doc.avatarUrl ? (
                <img
                  src={doc.avatarUrl}
                  alt={doc.fullName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-[#E8F5F4] text-[#0D7C7B] font-semibold text-sm flex items-center justify-center shrink-0">
                  {doc.fullName
                    .replace('Dr. ', '')
                    .split(' ')
                    .map((n) => n[0])
                    .join('')}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{doc.fullName}</p>
                <p className="text-xs text-slate-500 truncate">
                  {dept?.name || doc.specialty} · {doc.slotDurationMin}m slots
                </p>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {doc.availabilityDays.join(', ')}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadAll();
          }}
          className="relative flex-1 max-w-md"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient, doctor, or code..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C9E]/20 focus:border-[#0F5C9E]"
          />
        </form>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {['all', 'Scheduled', 'Pending', 'Completed', 'Cancelled'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingRows />
      ) : appointments.length === 0 ? (
        <EmptyState
          title="No appointments found"
          description="Adjust your search filter or book a new clinic appointment."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Code</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Department & Doctor</th>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.map((apt) => (
                  <tr key={apt.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {apt.appointmentCode}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{apt.patientName}</p>
                      <p className="text-xs text-slate-500">{apt.reason}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-sm text-slate-900">{apt.doctorName}</p>
                      <p className="text-xs text-slate-500">{apt.departmentName}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {apt.appointmentDate} · {apt.appointmentTime}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={apt.status} />
                    </td>
                    <td className="py-3 px-5">
                      {canEdit && apt.status !== 'Cancelled' ? (
                        <div className="flex items-center justify-end gap-1">
                          {apt.status !== 'Completed' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleStatusUpdate(apt, 'Completed')}
                                title="Mark completed"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-[#1E7E5A] hover:bg-slate-100"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setFormError('');
                                  setRescheduleTarget(apt);
                                  setRescheduleForm({
                                    appointmentDate: apt.appointmentDate,
                                    appointmentTime: apt.appointmentTime,
                                    doctorId: apt.doctorId,
                                  });
                                }}
                                title="Reschedule"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F5C9E] hover:bg-slate-100"
                              >
                                <CalendarClock className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setCancelTarget(apt)}
                            title="Cancel appointment"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#B91C1C] hover:bg-slate-100"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 float-right">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Book Modal */}
      <Modal
        open={bookOpen}
        onClose={() => setBookOpen(false)}
        title="Book Appointment"
        subtitle="Conflicts for the same doctor, date, and time are prevented automatically."
      >
        {formError && (
          <div className="mb-4">
            <NoticeStrip tone="error">{formError}</NoticeStrip>
          </div>
        )}
        <form onSubmit={handleBook} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Patient</label>
            <select
              required
              value={form.patientId}
              onChange={(e) => setForm({ ...form, patientId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patientCode} — {p.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <select
                required
                value={form.departmentId}
                onChange={(e) => {
                  const deptId = e.target.value;
                  const nextDoc = doctors.find((d) => d.departmentId === deptId);
                  setForm({
                    ...form,
                    departmentId: deptId,
                    doctorId: nextDoc?.id || '',
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Doctor</label>
              <select
                required
                value={form.doctorId}
                onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
              >
                {filteredDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                required
                value={form.appointmentDate}
                onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Time Slot</label>
              <select
                required
                value={form.appointmentTime}
                onChange={(e) => setForm({ ...form, appointmentTime: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
              >
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Administrative Visit Reason
            </label>
            <input
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g., Follow-up scheduling consultation"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reminder Schedule</label>
            <select
              value={form.reminderSchedule}
              onChange={(e) =>
                setForm({ ...form, reminderSchedule: e.target.value as ReminderSchedule })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
            >
              <option value="24h Before">24h Before</option>
              <option value="48h Before">48h Before</option>
              <option value="2h Before">2h Before</option>
            </select>
          </div>
          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setBookOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375] disabled:opacity-60"
            >
              {busy ? 'Checking Slot...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title={`Reschedule · ${rescheduleTarget?.appointmentCode ?? ''}`}
        subtitle={rescheduleTarget ? `${rescheduleTarget.patientName}` : ''}
      >
        {formError && (
          <div className="mb-4">
            <NoticeStrip tone="error">{formError}</NoticeStrip>
          </div>
        )}
        <form onSubmit={handleReschedule} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Doctor</label>
            <select
              value={rescheduleForm.doctorId}
              onChange={(e) => setRescheduleForm({ ...rescheduleForm, doctorId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New Date</label>
              <input
                type="date"
                required
                value={rescheduleForm.appointmentDate}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, appointmentDate: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New Time</label>
              <select
                value={rescheduleForm.appointmentTime}
                onChange={(e) =>
                  setRescheduleForm({ ...rescheduleForm, appointmentTime: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375]"
            >
              {busy ? 'Saving...' : 'Update Slot'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Appointment"
        message={`Cancel ${cancelTarget?.appointmentCode} for ${cancelTarget?.patientName} on ${cancelTarget?.appointmentDate} at ${cancelTarget?.appointmentTime}? The time slot will be released immediately.`}
        confirmLabel="Cancel Appointment"
        destructive
        busy={busy}
        onConfirm={() => {
          if (cancelTarget) void handleStatusUpdate(cancelTarget, 'Cancelled');
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
