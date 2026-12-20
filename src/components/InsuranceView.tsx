import React, { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type {
  InsuranceRecord,
  InsuranceStatus,
  Patient,
  SafeUser,
} from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import {
  PageHeader,
  StatusText,
  Modal,
  LoadingRows,
  EmptyState,
  NoticeStrip,
} from './ui.tsx';

type EnrichedInsurance = InsuranceRecord & { patientName: string; patientCode: string };

export function InsuranceView({
  user,
  onNotify,
}: {
  user: SafeUser;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const canVerify = user.role === 'Administrator' || user.role === 'Insurance Staff';
  const canAdd = canVerify || user.role === 'Receptionist';
  const [records, setRecords] = useState<EnrichedInsurance[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    patientId: '',
    providerName: '',
    policyNumber: '',
    groupNumber: '',
    planType: 'PPO Gold',
    coverageLimit: '50000',
    expiryDate: '2027-06-30',
    notes: '',
  });

  async function load() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const [recs, pats] = await Promise.all([
        apiRequest<EnrichedInsurance[]>(`/api/insurance?${qs.toString()}`),
        apiRequest<Patient[]>('/api/patients?status=active'),
      ]);
      setRecords(recs);
      setPatients(pats);
      if (!form.patientId && pats[0]) {
        setForm((prev) => ({ ...prev, patientId: pats[0].id }));
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load insurance records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [statusFilter]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      await apiRequest('/api/insurance', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          coverageLimit: Number(form.coverageLimit),
        }),
      });
      onNotify('success', `Insurance policy ${form.policyNumber} saved as Pending.`);
      setModalOpen(false);
      setForm((prev) => ({
        ...prev,
        providerName: '',
        policyNumber: '',
        groupNumber: '',
        notes: '',
      }));
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save insurance record.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(rec: EnrichedInsurance, status: InsuranceStatus) {
    try {
      await apiRequest(`/api/insurance/${rec.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify('success', `${rec.policyNumber} updated to ${status}.`);
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update status.');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insurance Management"
        description="Track patient policy details, expiry dates, and authorized staff verification status. AI never approves insurance claims automatically."
        actions={
          canAdd && (
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Insurance
            </button>
          )
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
          className="relative flex-1 max-w-md"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search provider, policy #, or patient..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
          />
        </form>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {['all', 'Pending', 'Under Review', 'Verified', 'Rejected'].map((tab) => (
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
      ) : records.length === 0 ? (
        <EmptyState
          title="No insurance records found"
          description="Add a fictional policy record or clear your current filter."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Patient</th>
                  <th className="py-3 px-4">Provider & Plan</th>
                  <th className="py-3 px-4">Policy / Group</th>
                  <th className="py-3 px-4 text-right">Limit</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900">{rec.patientName}</p>
                      <p className="font-mono text-xs text-slate-500">{rec.patientCode}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-900">{rec.providerName}</p>
                      <p className="text-xs text-slate-500">{rec.planType}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      <div>{rec.policyNumber}</div>
                      <div className="text-slate-400">{rec.groupNumber}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      ${rec.coverageLimit.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {rec.expiryDate}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={rec.status} />
                    </td>
                    <td className="py-3 px-5 text-right">
                      {canVerify ? (
                        <select
                          aria-label={`Verification status for ${rec.policyNumber}`}
                          value={rec.status}
                          onChange={(e) =>
                            void handleStatusChange(rec, e.target.value as InsuranceStatus)
                          }
                          className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:border-[#0F5C9E]"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Under Review">Under Review</option>
                          <option value="Verified">Verified</option>
                          <option value="Rejected">Rejected</option>
                        </select>
                      ) : (
                        <span className="text-xs text-slate-400">Read-only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Insurance Record"
        subtitle="New records always begin in Pending status pending authorized staff verification."
      >
        {formError && (
          <div className="mb-4">
            <NoticeStrip tone="error">{formError}</NoticeStrip>
          </div>
        )}
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Patient</label>
            <select
              required
              value={form.patientId}
              onChange={(e) => setForm({ ...form, patientId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Provider Name</label>
              <input
                required
                value={form.providerName}
                onChange={(e) => setForm({ ...form, providerName: e.target.value })}
                placeholder="e.g., BlueCross Horizon"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plan Type</label>
              <input
                required
                value={form.planType}
                onChange={(e) => setForm({ ...form, planType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Policy Number</label>
              <input
                required
                value={form.policyNumber}
                onChange={(e) => setForm({ ...form, policyNumber: e.target.value })}
                placeholder="POL-00000-00"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Group Number</label>
              <input
                required
                value={form.groupNumber}
                onChange={(e) => setForm({ ...form, groupNumber: e.target.value })}
                placeholder="GRP-0000"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Coverage Limit ($)
              </label>
              <input
                type="number"
                required
                min={100}
                value={form.coverageLimit}
                onChange={(e) => setForm({ ...form, coverageLimit: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                required
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375]"
            >
              {busy ? 'Saving...' : 'Save Insurance Record'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
