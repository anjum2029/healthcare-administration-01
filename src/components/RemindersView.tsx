import React, { useEffect, useState } from 'react';
import { BellRing, Check } from 'lucide-react';
import type { Appointment, ReminderSchedule, SafeUser } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { PageHeader, StatusText, NoticeStrip, LoadingRows, EmptyState } from './ui.tsx';

type EnrichedAppointment = Appointment & {
  patientName: string;
  doctorName: string;
  departmentName: string;
};

export function RemindersView({
  user,
  onNotify,
}: {
  user: SafeUser;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const canEdit = user.role === 'Administrator' || user.role === 'Receptionist';
  const [items, setItems] = useState<EnrichedAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await apiRequest<EnrichedAppointment[]>('/api/appointments');
      const today = new Date().toISOString().slice(0, 10);
      setItems(
        data
          .filter(
            (a) =>
              a.appointmentDate >= today &&
              (a.status === 'Scheduled' || a.status === 'Pending'),
          )
          .sort((a, b) =>
            `${a.appointmentDate} ${a.appointmentTime}`.localeCompare(
              `${b.appointmentDate} ${b.appointmentTime}`,
            ),
          ),
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load reminders.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function updateReminder(
    apt: EnrichedAppointment,
    patch: { reminderStatus?: Appointment['reminderStatus']; reminderSchedule?: ReminderSchedule },
  ) {
    setBusyId(apt.id);
    try {
      await apiRequest(`/api/appointments/${apt.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onNotify(
        'success',
        patch.reminderStatus === 'Marked Sent'
          ? `Reminder for ${apt.patientName} marked as sent internally.`
          : `Updated reminder schedule for ${apt.appointmentCode}.`,
      );
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appointment Reminder System"
        description="Configure reminder timing for upcoming visits and track which patient notifications staff have marked sent."
      />

      <NoticeStrip tone="info">
        Internal tracking only: No external SMS or email messaging provider is connected in this
        demonstration environment. Clicking <strong>Mark Sent</strong> records that staff have
        completed outreach—it does not transmit an external SMS or email.
      </NoticeStrip>

      {loading ? (
        <LoadingRows />
      ) : items.length === 0 ? (
        <EmptyState
          title="No upcoming reminders"
          description="Upcoming Scheduled and Pending appointments will appear here automatically."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Code</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Visit Time</th>
                  <th className="py-3 px-4">Schedule Rule</th>
                  <th className="py-3 px-4">Reminder Status</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((apt) => (
                  <tr key={apt.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-slate-600">
                      {apt.appointmentCode}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{apt.patientName}</p>
                      <p className="text-xs text-slate-500">
                        {apt.doctorName} · {apt.departmentName}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {apt.appointmentDate} · {apt.appointmentTime}
                    </td>
                    <td className="py-3 px-4">
                      {canEdit ? (
                        <select
                          aria-label={`Reminder schedule for ${apt.appointmentCode}`}
                          value={apt.reminderSchedule}
                          disabled={busyId === apt.id}
                          onChange={(e) =>
                            void updateReminder(apt, {
                              reminderSchedule: e.target.value as ReminderSchedule,
                            })
                          }
                          className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:border-[#0F5C9E]"
                        >
                          <option value="2h Before">2h Before</option>
                          <option value="24h Before">24h Before</option>
                          <option value="48h Before">48h Before</option>
                        </select>
                      ) : (
                        <span className="text-xs text-slate-600">{apt.reminderSchedule}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={apt.reminderStatus} />
                    </td>
                    <td className="py-3 px-5 text-right">
                      {canEdit && apt.reminderStatus !== 'Marked Sent' ? (
                        <button
                          type="button"
                          disabled={busyId === apt.id}
                          onClick={() =>
                            void updateReminder(apt, { reminderStatus: 'Marked Sent' })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5C9E] bg-[#EBF4FB] hover:bg-[#D8EAF8] rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          Mark Sent
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-[#1E7E5A]">
                          <Check className="w-3.5 h-3.5" />
                          Recorded
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
