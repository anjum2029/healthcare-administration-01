import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { AuditLog, SafeUser, UserRole } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { PageHeader, StatusText, LoadingRows, EmptyState } from './ui.tsx';

export function AuditLogsView({
  onNotify,
}: {
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const data = await apiRequest<AuditLog[]>('/api/audit-logs');
        setLogs(data);
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : 'Unable to load audit logs.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.actorName.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      l.entityType.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Chronological traceability record of sign-ins, record updates, document reviews, AI requests, and human approvals."
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by actor, action, or details..."
          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F5C9E]"
        />
      </div>

      {loading ? (
        <LoadingRows />
      ) : filtered.length === 0 ? (
        <EmptyState title="No audit entries found" description="Try another search filter." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-xs font-medium text-slate-900">{l.actorName}</p>
                      <p className="text-[11px] text-slate-500">{l.actorRole}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#0F5C9E] whitespace-nowrap">
                      {l.action}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{l.details}</td>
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

export function UsersView({
  currentUser,
  onNotify,
}: {
  currentUser: SafeUser;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await apiRequest<SafeUser[]>('/api/users');
      setUsers(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load staff accounts.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function updateUser(u: SafeUser, patch: { role?: UserRole; isActive?: boolean }) {
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onNotify('success', `Updated access settings for ${u.name}.`);
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Access & Roles"
        description="Administrator console for assigning role-based access permissions across Reception, Billing, Insurance, and Administration."
      />

      {loading ? (
        <LoadingRows count={3} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Staff Member</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Assigned Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{u.department}</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Role for ${u.name}`}
                        value={u.role}
                        onChange={(e) =>
                          void updateUser(u, { role: e.target.value as UserRole })
                        }
                        className="text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5"
                      >
                        <option value="Administrator">Administrator</option>
                        <option value="Receptionist">Receptionist</option>
                        <option value="Billing Staff">Billing Staff</option>
                        <option value="Insurance Staff">Insurance Staff</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={u.isActive ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="py-3 px-5 text-right">
                      {u.id === currentUser.id ? (
                        <span className="text-xs text-slate-400">Current session</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void updateUser(u, { isActive: !u.isActive })}
                          className={`text-xs font-medium px-3 py-1.5 rounded-md ${
                            u.isActive
                              ? 'text-[#B91C1C] bg-red-50 hover:bg-red-100'
                              : 'text-[#1E7E5A] bg-[#EAF6F0] hover:bg-emerald-100'
                          }`}
                        >
                          {u.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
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
