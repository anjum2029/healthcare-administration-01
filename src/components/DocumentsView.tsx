import React, { useEffect, useRef, useState } from 'react';
import { Upload, FileText, CheckCircle2, XCircle, Eye } from 'lucide-react';
import type { AdminDocument, Patient, SafeUser } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import {
  PageHeader,
  StatusText,
  Modal,
  LoadingRows,
  EmptyState,
  NoticeStrip,
} from './ui.tsx';

type EnrichedDoc = AdminDocument & { patientName?: string };

export function DocumentsView({
  user,
  aiMode,
  onNotify,
}: {
  user: SafeUser;
  aiMode: 'live' | 'demo';
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const canReview = user.role === 'Administrator' || user.role === 'Insurance Staff';
  const [docs, setDocs] = useState<EnrichedDoc[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState('');
  const [viewing, setViewing] = useState<EnrichedDoc | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    try {
      const [docList, patList] = await Promise.all([
        apiRequest<EnrichedDoc[]>('/api/documents'),
        apiRequest<Patient[]>('/api/patients'),
      ]);
      setDocs(docList);
      setPatients(patList);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (selectedPatient) formData.append('patientId', selectedPatient);
      const uploaded = await apiRequest<EnrichedDoc>('/api/documents/upload', {
        method: 'POST',
        body: formData,
      });
      onNotify(
        'success',
        `Processed ${uploaded.fileName}. Queued for human staff review.`,
      );
      setViewing(uploaded);
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleReview(doc: EnrichedDoc, status: 'Approved' | 'Rejected') {
    try {
      await apiRequest(`/api/documents/${doc.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify('success', `Marked ${doc.fileName} as ${status}.`);
      setViewing(null);
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Review update failed.');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document Processing"
        description="Upload administrative PDFs, images, or text forms for extraction, categorization, and summary. All extracted information requires manual staff approval."
      />

      <NoticeStrip tone={aiMode === 'live' ? 'info' : 'warning'}>
        {aiMode === 'live'
          ? 'Live Gemini multimodal extraction is active. AI summaries are strictly advisory—documents are always placed in Pending Review until approved by staff.'
          : 'Demo Mode active (GEMINI_API_KEY not configured): Uploaded files are validated and stored safely with basic categorization, awaiting manual staff verification.'}
      </NoticeStrip>

      {/* Upload Drop Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">
            Upload Administrative Document
          </h2>
          <p className="text-xs text-slate-500">
            Accepted formats: PDF, PNG, JPEG, or TXT · Max size 10 MB · Do not upload real patient records.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            aria-label="Link to patient (optional)"
            value={selectedPatient}
            onChange={(e) => setSelectedPatient(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
          >
            <option value="">Optional: Link patient</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.patientCode} — {p.fullName}
              </option>
            ))}
          </select>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5C9E] rounded-lg hover:bg-[#0A4375] transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Analyzing...' : 'Select & Upload'}
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingRows />
      ) : docs.length === 0 ? (
        <EmptyState
          title="No documents uploaded yet"
          description="Upload a sample PDF, image, or TXT administrative form above."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Document</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Processing</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-[#0F5C9E] shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate max-w-xs">
                            {doc.fileName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {(doc.sizeBytes / 1024).toFixed(1)} KB · Uploaded by {doc.uploadedBy}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{doc.category}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {doc.patientName || 'Unlinked'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 capitalize">
                      {doc.aiMode === 'live'
                        ? 'Live Gemini'
                        : doc.aiMode === 'demo'
                          ? 'Demo Mode'
                          : 'Manual'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={doc.processingStatus} />
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => setViewing(doc)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5C9E] bg-[#EBF4FB] hover:bg-[#D8EAF8] rounded-md transition-colors whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inspection & Human Review Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.fileName || 'Document Details'}
        subtitle={viewing ? `${viewing.category} · ${viewing.mimeType}` : ''}
        maxWidth="max-w-2xl"
      >
        {viewing && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <StatusText status={viewing.processingStatus} />
              <span className="text-xs text-slate-500">
                Analysis mode:{' '}
                <strong className="text-slate-700">
                  {viewing.aiMode === 'live'
                    ? 'Live Gemini'
                    : viewing.aiMode === 'demo'
                      ? 'Demo Mode'
                      : 'Manual Record'}
                </strong>
              </span>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Administrative Summary</h3>
              <p className="text-slate-800 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                {viewing.aiSummary}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-2">Extracted Key Fields</h3>
              <dl className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {Object.entries(viewing.keyFields || {}).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-3 gap-3 px-4 py-2.5 text-xs">
                    <dt className="font-medium text-slate-500">{k}</dt>
                    <dd className="col-span-2 font-mono text-slate-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Extracted Text</h3>
              <pre className="text-xs font-mono whitespace-pre-wrap text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3.5 max-h-48 overflow-y-auto">
                {viewing.extractedText}
              </pre>
            </div>

            {canReview && viewing.processingStatus !== 'Approved' && viewing.processingStatus !== 'Rejected' && (
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleReview(viewing, 'Rejected')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#B91C1C] bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                >
                  <XCircle className="w-4 h-4" />
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => void handleReview(viewing, 'Approved')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E7E5A] hover:bg-[#166245] rounded-lg transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve Extracted Info
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
