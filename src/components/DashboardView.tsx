import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ArrowRight, CalendarCheck, FileCheck2, ShieldAlert } from 'lucide-react';
import type { DashboardSummary, PageId, SafeUser } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { PageHeader, StatusText, NoticeStrip } from './ui.tsx';

interface DashboardViewProps {
  user: SafeUser;
  onNavigate: (page: PageId) => void;
}

export function DashboardView({ user, onNavigate }: DashboardViewProps) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardSummary>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Administrative Dashboard"
          description="Live overview of clinic scheduling, insurance reviews, billing, and human approvals."
        />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Administrative Dashboard"
          description="Live overview of clinic operations."
        />
        <NoticeStrip tone="error">{error || 'Dashboard data unavailable.'}</NoticeStrip>
      </div>
    );
  }

  const m = data.metrics;
  const kpis = [
    {
      label: 'Total Patients',
      value: m.totalPatients,
      sub: `${m.activePatients} active records`,
      page: 'patients' as PageId,
    },
    {
      label: "Today's Appointments",
      value: m.todaysAppointments,
      sub: 'Scheduled across clinics',
      page: 'appointments' as PageId,
    },
    {
      label: 'Pending Appointments',
      value: m.pendingAppointments,
      sub: 'Awaiting check-in confirm',
      page: 'appointments' as PageId,
    },
    {
      label: 'Completed Appointments',
      value: m.completedAppointments,
      sub: 'Recorded visits',
      page: 'appointments' as PageId,
    },
    {
      label: 'Cancelled Appointments',
      value: m.cancelledAppointments,
      sub: 'Released time slots',
      page: 'appointments' as PageId,
    },
    {
      label: 'Pending Insurance',
      value: m.pendingInsurance,
      sub: 'Awaiting verification',
      page: 'insurance' as PageId,
    },
    {
      label: 'Pending Billing',
      value: m.pendingBilling,
      sub: `$${m.outstandingBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} due`,
      page: 'billing' as PageId,
    },
    {
      label: 'Pending Approvals',
      value: m.pendingApprovals,
      sub: `${m.pendingDocuments} documents to review`,
      page: 'approvals' as PageId,
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome, ${user.name.split(' ')[0]}`}
        description="Operational snapshot for hospital administration. All records are synthetic demonstration data."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="px-4 py-2 text-sm font-medium text-[#0F5C9E] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Open Assistant
            </button>
            {(user.role === 'Administrator' || user.role === 'Receptionist') && (
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375] transition-colors whitespace-nowrap"
              >
                Book Appointment
              </button>
            )}
          </>
        }
      />

      {/* 8 KPI Metrics Strip (4x2 single-elevation flat grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.page)}
            className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-[#0F5C9E]/40 transition-colors group"
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {item.value}
            </p>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">{item.sub}</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F5C9E] transition-colors" />
            </div>
          </button>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                7-Day Appointment Activity
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Scheduled, completed, and cancelled visits centered on today
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0F5C9E]" /> Scheduled
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0D7C7B]" /> Completed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]" /> Cancelled
              </span>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.appointmentsByDay}
                margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="scheduled" name="Scheduled / Pending" fill="#0F5C9E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#0D7C7B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cancelled" name="Cancelled" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900">Department Volume</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Total appointments across outpatient departments
          </p>
          <div className="flex-1 min-h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.departmentActivity}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="department"
                  width={108}
                  tick={{ fill: '#334155', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="appointments" name="Appointments" fill="#1E7E5A" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Upcoming Appointments + Billing / Governance Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-[#0F5C9E]" />
              <h2 className="text-base font-semibold text-slate-900">Upcoming Schedule</h2>
            </div>
            {(user.role === 'Administrator' || user.role === 'Receptionist') && (
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="text-xs font-medium text-[#0F5C9E] hover:underline whitespace-nowrap"
              >
                View all
              </button>
            )}
          </div>
          {data.upcomingAppointments.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              {user.role === 'Administrator' || user.role === 'Receptionist'
                ? 'No upcoming appointments scheduled.'
                : 'Individual appointment details are restricted to Receptionist and Administrator roles.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.upcomingAppointments.map((apt) => (
                <div
                  key={apt.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {apt.patientName}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {apt.doctorName} · {apt.departmentName}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono text-slate-700 tabular-nums">
                      {apt.appointmentDate} {apt.appointmentTime}
                    </p>
                    <div className="mt-0.5 flex justify-end">
                      <StatusText status={apt.status} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#0D7C7B]" />
              <h2 className="text-base font-semibold text-slate-900">
                Administrative Activity & Billing
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="text-xs font-medium text-[#0F5C9E] hover:underline whitespace-nowrap"
            >
              Review approvals
            </button>
          </div>
          <div className="p-6 space-y-5 flex-1">
            <div className="grid grid-cols-3 gap-4 pb-5 border-b border-slate-100">
              {data.billingBreakdown.map((item) => (
                <div key={item.status}>
                  <p className="text-xs text-slate-500">{item.status}</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                    ${item.amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {item.count} invoice{item.count === 1 ? '' : 's'}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-500">Recent Audit Entries</p>
              {data.recentAudit.slice(0, 4).map((log) => (
                <div key={log.id} className="text-xs flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="font-medium text-slate-800">{log.actorName}</span>{' '}
                    <span className="text-slate-600">{log.details}</span>
                  </div>
                  <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                    {new Date(log.createdAt).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Administrative scope guardrail note */}
      <div className="flex items-start gap-2.5 text-xs text-slate-500 pt-1">
        <ShieldAlert className="w-4 h-4 text-[#0D7C7B] shrink-0 mt-0.5" />
        <p>
          Scope reminder: MediAdmin AI assists strictly with hospital administrative workflows. It does
          not perform clinical diagnosis, prescribe medication, or approve insurance claims automatically.
        </p>
      </div>
    </div>
  );
}
