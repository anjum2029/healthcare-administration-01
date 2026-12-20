import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Eye } from 'lucide-react';
import type { ApprovalRequest, SafeUser } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { PageHeader, StatusText, Modal, LoadingRows, EmptyState } from './ui.tsx';

export function ApprovalsView({
  user,
  onNotify,
}: {
  user: SafeUser;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [items, setItems] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'Pending' | 'all' | 'Approved' | 'Rejected'>('Pending');
  const [reviewing, setReviewing] = useState<ApprovalRequest | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await apiRequest<ApprovalRequest[]>('/api/approvals');
      setItems(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load approvals.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = items.filter((a) =>
    statusFilter === 'all' ? true : a.status === statusFilter,
  );

  async function decide(item: ApprovalRequest, decision: 'Approved' | 'Rejected') {
    setBusy(true);
    try {
      await apiRequest(`/api/approvals/${item.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNote }),
      });
      onNotify('success', `${decision}: ${item.title}`);
      setReviewing(null);
      setReviewNote('');
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Action not permitted.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Human Approval Queue"
        description="Supervise pending administrative actions, AI-generated suggestions, and requested record changes before they take effect."
      />

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start w-fit">
        {(['Pending', 'Approved', 'Rejected', 'all'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
              statusFilter === tab
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab === 'all' ? 'All History' : tab}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingRows />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No approval requests here"
          description="When agents or staff propose important record changes, they will appear in this queue for authorization."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const canDecide =
              item.status === 'Pending' &&
              (user.role === 'Administrator' || user.role === item.assignedRole);
            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{item.requestType}</span>
                    <span aria-hidden="true">·</span>
                    <span>Assigned: {item.assignedRole}</span>
                    <span aria-hidden="true">·</span>
                    <span>Requested by {item.requestedByName}</span>
                    <span aria-hidden="true">·</span>
                    <StatusText status={item.status} />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600">{item.description}</p>
                  <p className="text-xs text-[#0A4375] bg-[#EBF4FB] rounded-lg px-3 py-2 mt-2">
                    <span className="font-semibold">AI Suggestion: </span>
                    {item.aiSuggestion}
                  </p>
                  {item.reviewedByName && (
                    <p className="text-xs text-slate-500 pt-1">
                      Reviewed by {item.reviewedByName}
                      {item.reviewNote ? ` · "${item.reviewNote}"` : ''}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewing(item);
                      setReviewNote(item.reviewNote || '');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Review Details
                  </button>
                  {canDecide && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decide(item, 'Rejected')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B91C1C] bg-red-50 hover:bg-red-100 rounded-lg whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decide(item, 'Approved')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1E7E5A] hover:bg-[#166245] rounded-lg whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(reviewing)}
        onClose={() => setReviewing(null)}
        title={reviewing?.title || 'Approval Request Details'}
        subtitle={reviewing ? `${reviewing.requestType} · Assigned to ${reviewing.assignedRole}` : ''}
      >
        {reviewing && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">{reviewing.description}</p>
            <div className="bg-[#EBF4FB] rounded-lg p-3.5 text-xs text-[#0A4375]">
              <p className="font-semibold mb-1">Agent Suggestion</p>
              <p>{reviewing.aiSuggestion}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1.5">Requested Record Change</p>
              <pre className="text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg p-3 overflow-x-auto">
                {JSON.stringify(reviewing.requestedPayload, null, 2)}
              </pre>
            </div>

            {reviewing.status === 'Pending' &&
              (user.role === 'Administrator' || user.role === reviewing.assignedRole) && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Reviewer Note (Recorded in Audit Log)
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Optional justification for approval or rejection..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="pt-2 flex justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void decide(reviewing, 'Rejected')}
                      className="px-4 py-2 text-sm font-medium text-[#B91C1C] bg-red-50 hover:bg-red-100 rounded-lg"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void decide(reviewing, 'Approved')}
                      className="px-4 py-2 text-sm font-medium text-white bg-[#1E7E5A] hover:bg-[#166245] rounded-lg"
                    >
                      Approve
                    </button>
                  </div>
                </>
              )}
          </div>
        )}
      </Modal>
    </div>
  );
}
