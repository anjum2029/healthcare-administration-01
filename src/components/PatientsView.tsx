import React, { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Eye, UserMinus, UserCheck } from 'lucide-react';
import type { Patient, SafeUser } from '../../shared/types.ts';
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

interface PatientsViewProps {
  user: SafeUser;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

const emptyForm = {
  fullName: '',
  dob: '1990-01-15',
  contactNumber: '',
  email: '',
  address: '',
  emergencyContact: '',
  notes: '',
};

export function PatientsView({ user, onNotify }: PatientsViewProps) {
  const canEdit = user.role === 'Administrator' || user.role === 'Receptionist';
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [viewing, setViewing] = useState<Patient | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<Patient | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const data = await apiRequest<Patient[]>(`/api/patients?${qs.toString()}`);
      setPatients(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load patients.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [statusFilter]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(p: Patient) {
    setEditing(p);
    setForm({
      fullName: p.fullName,
      dob: p.dob,
      contactNumber: p.contactNumber,
      email: p.email,
      address: p.address,
      emergencyContact: p.emergencyContact,
      notes: p.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setBusy(true);
    try {
      if (editing) {
        await apiRequest(`/api/patients/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onNotify('success', `Updated record for ${form.fullName}.`);
      } else {
        await apiRequest('/api/patients', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onNotify('success', `Registered new patient ${form.fullName}.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save patient record.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive() {
    if (!confirmToggle) return;
    setBusy(true);
    try {
      await apiRequest(`/api/patients/${confirmToggle.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !confirmToggle.isActive }),
      });
      onNotify(
        'success',
        `${confirmToggle.fullName} marked as ${confirmToggle.isActive ? 'Inactive' : 'Active'}.`,
      );
      setConfirmToggle(null);
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update patient status.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patient Management"
        description="Register, search, edit, and review fictional demonstration patient records."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Patient
            </button>
          )
        }
      />

      {/* Search & Filter Toolbar */}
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
            placeholder="Search by patient name, ID, or email..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C9E]/20 focus:border-[#0F5C9E]"
          />
        </form>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(['all', 'active', 'inactive'] as const).map((tab) => (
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
      ) : patients.length === 0 ? (
        <EmptyState
          title="No patients match your search"
          description="Try clearing your search filter or register a new fictional demonstration patient."
          action={
            canEdit && (
              <button
                type="button"
                onClick={openCreate}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375]"
              >
                Add First Patient
              </button>
            )
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Patient ID</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">DOB</th>
                  <th className="py-3 px-4">Registered</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {p.patientCode}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{p.fullName}</p>
                      <p className="text-xs text-slate-500">{p.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {p.contactNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {p.dob}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {p.registrationDate}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={p.isActive ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="py-3 px-5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(p)}
                          title="View details"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F5C9E] hover:bg-slate-100"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              title="Edit patient"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F5C9E] hover:bg-slate-100"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmToggle(p)}
                              title={p.isActive ? 'Deactivate patient' : 'Reactivate patient'}
                              className={`p-1.5 rounded-lg hover:bg-slate-100 ${
                                p.isActive
                                  ? 'text-slate-500 hover:text-[#B91C1C]'
                                  : 'text-slate-500 hover:text-[#1E7E5A]'
                              }`}
                            >
                              {p.isActive ? (
                                <UserMinus className="w-4 h-4" />
                              ) : (
                                <UserCheck className="w-4 h-4" />
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Patient · ${editing.patientCode}` : 'Register New Patient'}
        subtitle="Use fictional demonstration data only."
        maxWidth="max-w-xl"
      >
        {formError && (
          <div className="mb-4">
            <NoticeStrip tone="error">{formError}</NoticeStrip>
          </div>
        )}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                required
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Number</label>
              <input
                required
                value={form.contactNumber}
                onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                placeholder="+1 (555) 300-0000"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Contact</label>
            <input
              required
              value={form.emergencyContact}
              onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
              placeholder="Name (+1 555 000-0000)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Administrative Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Communication preferences or accessibility requests"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375] disabled:opacity-60"
            >
              {busy ? 'Saving...' : editing ? 'Save Changes' : 'Register Patient'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.fullName || 'Patient Details'}
        subtitle={viewing ? `${viewing.patientCode} · Registered ${viewing.registrationDate}` : ''}
      >
        {viewing && (
          <dl className="divide-y divide-slate-100 text-sm">
            {[
              ['Status', <StatusText key="st" status={viewing.isActive ? 'Active' : 'Inactive'} />],
              ['Date of Birth', viewing.dob],
              ['Contact Number', viewing.contactNumber],
              ['Email', viewing.email],
              ['Address', viewing.address],
              ['Emergency Contact', viewing.emergencyContact],
              ['Last Updated', new Date(viewing.updatedAt).toLocaleString()],
              ['Administrative Notes', viewing.notes || 'None recorded'],
            ].map(([label, val]) => (
              <div key={String(label)} className="py-3 grid grid-cols-3 gap-4">
                <dt className="text-xs font-medium text-slate-500">{label}</dt>
                <dd className="col-span-2 text-slate-900">{val}</dd>
              </div>
            ))}
          </dl>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        title={confirmToggle?.isActive ? 'Deactivate Patient Record' : 'Reactivate Patient Record'}
        message={
          confirmToggle?.isActive
            ? `Are you sure you want to deactivate ${confirmToggle.fullName} (${confirmToggle.patientCode})? Their historical appointments and invoices will remain preserved for audit traceability.`
            : `Restore active status for ${confirmToggle?.fullName} (${confirmToggle?.patientCode})?`
        }
        confirmLabel={confirmToggle?.isActive ? 'Deactivate' : 'Reactivate'}
        destructive={Boolean(confirmToggle?.isActive)}
        busy={busy}
        onConfirm={handleToggleActive}
        onCancel={() => setConfirmToggle(null)}
      />
    </div>
  );
}
