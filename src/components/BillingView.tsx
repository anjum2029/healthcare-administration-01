import React, { useEffect, useState } from 'react';
import { Plus, Search, ReceiptText } from 'lucide-react';
import type { BillingRecord, Patient, SafeUser } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import {
  PageHeader,
  StatusText,
  Modal,
  LoadingRows,
  EmptyState,
  NoticeStrip,
} from './ui.tsx';

type EnrichedBill = BillingRecord & { patientName: string; patientCode: string };

export function BillingView({
  onNotify,
}: {
  user: SafeUser;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [records, setRecords] = useState<EnrichedBill[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [activeBill, setActiveBill] = useState<EnrichedBill | null>(null);
  const [paidInput, setPaidInput] = useState('');
  const [inquiryInput, setInquiryInput] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    patientId: '',
    serviceDescription: '',
    totalAmount: '',
    paidAmount: '0',
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    inquiryNotes: '',
  });

  async function load() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const [bills, pats] = await Promise.all([
        apiRequest<EnrichedBill[]>(`/api/billing?${qs.toString()}`),
        apiRequest<Patient[]>('/api/patients?status=active'),
      ]);
      setRecords(bills);
      setPatients(pats);
      if (!form.patientId && pats[0]) {
        setForm((prev) => ({ ...prev, patientId: pats[0].id }));
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load billing records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [statusFilter]);

  const totalOutstanding = records.reduce(
    (sum, b) => sum + Math.max(0, b.totalAmount - b.paidAmount),
    0,
  );
  const totalCollected = records.reduce((sum, b) => sum + b.paidAmount, 0);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      await apiRequest('/api/billing', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          totalAmount: Number(form.totalAmount),
          paidAmount: Number(form.paidAmount || 0),
        }),
      });
      onNotify('success', 'Invoice created successfully.');
      setCreateOpen(false);
      setForm((prev) => ({
        ...prev,
        serviceDescription: '',
        totalAmount: '',
        paidAmount: '0',
        inquiryNotes: '',
      }));
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create invoice.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdatePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBill) return;
    setFormError('');
    setBusy(true);
    try {
      await apiRequest(`/api/billing/${activeBill.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          paidAmount: Number(paidInput),
          inquiryNotes: inquiryInput,
        }),
      });
      onNotify('success', `Recorded payment update for ${activeBill.invoiceNumber}.`);
      setActiveBill(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to update invoice.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing Management"
        description="Manage invoices, record manual payment updates, track outstanding balances, and resolve billing inquiries."
        actions={
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Create Invoice
          </button>
        }
      />

      <NoticeStrip tone="info">
        Administrative ledger only: No live payment gateway is connected. Payment updates record
        offline transactions for staff tracking.
      </NoticeStrip>

      {/* Summary Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Displayed Invoices</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {records.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Recorded Payments</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#1E7E5A] tabular-nums">
            ${totalCollected.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Outstanding Balance</p>
          <p className="mt-1.5 text-2xl font-semibold text-[#B45309] tabular-nums">
            ${totalOutstanding.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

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
            placeholder="Search invoice #, patient, or service..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
          />
        </form>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {['all', 'Paid', 'Partially Paid', 'Pending'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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
          title="No billing records found"
          description="Create an invoice or clear the current filter."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Invoice #</th>
                  <th className="py-3 px-4">Patient & Service</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((b) => {
                  const balance = Math.max(0, b.totalAmount - b.paidAmount);
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {b.invoiceNumber}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{b.patientName}</p>
                        <p className="text-xs text-slate-500 truncate max-w-xs">
                          {b.serviceDescription}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        ${b.totalAmount.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#1E7E5A] tabular-nums whitespace-nowrap">
                        ${b.paidAmount.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        ${balance.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {b.dueDate}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={b.status} />
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            setActiveBill(b);
                            setPaidInput(String(b.paidAmount));
                            setInquiryInput(b.inquiryNotes || '');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5C9E] bg-[#EBF4FB] hover:bg-[#D8EAF8] rounded-md transition-colors whitespace-nowrap"
                        >
                          <ReceiptText className="w-3.5 h-3.5" />
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Billing Invoice"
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
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Service Description
            </label>
            <input
              required
              value={form.serviceDescription}
              onChange={(e) => setForm({ ...form, serviceDescription: e.target.value })}
              placeholder="e.g., Outpatient Consultation Administration Fee"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Total ($)</label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={form.totalAmount}
                onChange={(e) => setForm({ ...form, totalAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Paid Now ($)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.paidAmount}
                onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Inquiry / Billing Notes
            </label>
            <textarea
              rows={2}
              value={form.inquiryNotes}
              onChange={(e) => setForm({ ...form, inquiryNotes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375]"
            >
              {busy ? 'Creating...' : 'Create Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Invoice / Payment Update Modal */}
      <Modal
        open={Boolean(activeBill)}
        onClose={() => setActiveBill(null)}
        title={activeBill ? `Invoice ${activeBill.invoiceNumber}` : 'Invoice'}
        subtitle={activeBill ? `${activeBill.patientName} · ${activeBill.serviceDescription}` : ''}
      >
        {formError && (
          <div className="mb-4">
            <NoticeStrip tone="error">{formError}</NoticeStrip>
          </div>
        )}
        {activeBill && (
          <form onSubmit={handleUpdatePayment} className="space-y-4">
            <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-100 text-sm">
              <div>
                <p className="text-xs text-slate-500">Invoice Total</p>
                <p className="font-mono font-semibold text-slate-900 tabular-nums">
                  ${activeBill.totalAmount.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Current Status</p>
                <div className="mt-0.5">
                  <StatusText status={activeBill.status} />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cumulative Paid Amount ($)
              </label>
              <input
                type="number"
                required
                min={0}
                max={activeBill.totalAmount}
                step="0.01"
                value={paidInput}
                onChange={(e) => setPaidInput(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Inquiry / Resolution Notes
              </label>
              <textarea
                rows={3}
                value={inquiryInput}
                onChange={(e) => setInquiryInput(e.target.value)}
                placeholder="Log co-pay questions, offline payment receipt reference, or review notes..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActiveBill(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375]"
              >
                {busy ? 'Saving...' : 'Save Update'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
