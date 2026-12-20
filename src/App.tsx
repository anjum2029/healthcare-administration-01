import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  BellRing,
  ShieldCheck,
  ReceiptText,
  FileText,
  CheckSquare,
  MessageSquareText,
  History,
  UserCog,
  LogOut,
  Bell,
  Menu,
  X,
} from 'lucide-react';
import type { AppNotification, PageId, SafeUser, UserRole } from '../shared/types.ts';
import { apiRequest, setAuthToken } from './lib/api.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { PatientsView } from './components/PatientsView.tsx';
import { AppointmentsView } from './components/AppointmentsView.tsx';
import { RemindersView } from './components/RemindersView.tsx';
import { InsuranceView } from './components/InsuranceView.tsx';
import { BillingView } from './components/BillingView.tsx';
import { DocumentsView } from './components/DocumentsView.tsx';
import { ApprovalsView } from './components/ApprovalsView.tsx';
import { AssistantView } from './components/AssistantView.tsx';
import { AuditLogsView, UsersView } from './components/AuditUsersView.tsx';
import { ToastHost, type ToastMessage } from './components/ui.tsx';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['Administrator', 'Receptionist', 'Billing Staff', 'Insurance Staff'],
  },
  {
    id: 'patients',
    label: 'Patients',
    icon: Users,
    roles: ['Administrator', 'Receptionist', 'Billing Staff', 'Insurance Staff'],
  },
  {
    id: 'appointments',
    label: 'Appointments',
    icon: CalendarDays,
    roles: ['Administrator', 'Receptionist'],
  },
  {
    id: 'reminders',
    label: 'Reminders',
    icon: BellRing,
    roles: ['Administrator', 'Receptionist'],
  },
  {
    id: 'insurance',
    label: 'Insurance',
    icon: ShieldCheck,
    roles: ['Administrator', 'Insurance Staff', 'Receptionist'],
  },
  {
    id: 'billing',
    label: 'Billing',
    icon: ReceiptText,
    roles: ['Administrator', 'Billing Staff'],
  },
  {
    id: 'documents',
    label: 'Documents',
    icon: FileText,
    roles: ['Administrator', 'Receptionist', 'Insurance Staff'],
  },
  {
    id: 'approvals',
    label: 'Approvals',
    icon: CheckSquare,
    roles: ['Administrator', 'Receptionist', 'Billing Staff', 'Insurance Staff'],
  },
  {
    id: 'assistant',
    label: 'AI Assistant',
    icon: MessageSquareText,
    roles: ['Administrator', 'Receptionist', 'Billing Staff', 'Insurance Staff'],
  },
  {
    id: 'audit',
    label: 'Audit Logs',
    icon: History,
    roles: ['Administrator'],
  },
  {
    id: 'users',
    label: 'Staff Access',
    icon: UserCog,
    roles: ['Administrator'],
  },
];

export default function App() {
  const [bootLoading, setBootLoading] = useState(true);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [aiMode, setAiMode] = useState<'live' | 'demo'>('demo');
  const [user, setUser] = useState<SafeUser | null>(null);
  const [page, setPage] = useState<PageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  async function checkAuthStatus() {
    setBootLoading(true);
    try {
      const status = await apiRequest<{ needsAdminSetup: boolean; aiMode: 'live' | 'demo' }>(
        '/api/auth/status',
      );
      setNeedsAdminSetup(status.needsAdminSetup);
      setAiMode(status.aiMode);
    } catch {
      notify('error', 'Unable to connect to the MediAdmin AI backend.');
    } finally {
      setBootLoading(false);
    }
  }

  useEffect(() => {
    void checkAuthStatus();
  }, []);

  async function loadNotifications() {
    try {
      const list = await apiRequest<AppNotification[]>('/api/notifications');
      setNotifications(list);
    } catch {
      // silent
    }
  }

  useEffect(() => {
    if (user) {
      void loadNotifications();
    }
  }, [user, page]);

  async function handleMarkRead(id: string) {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      );
    } catch {
      // silent
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore if expired
    }
    setAuthToken(null);
    setUser(null);
    setPage('dashboard');
    setNotifications([]);
    void checkAuthStatus();
  }

  if (bootLoading) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Loading MediAdmin AI...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen
          needsAdminSetup={needsAdminSetup}
          aiMode={aiMode}
          onAuthenticated={(u, mode) => {
            setUser(u);
            setAiMode(mode);
            setNeedsAdminSetup(false);
            setPage('dashboard');
            notify('success', `Signed in as ${u.name} (${u.role}).`);
          }}
        />
        <ToastHost
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const activeNav = visibleNav.find((n) => n.id === page) || visibleNav[0];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0F5C9E] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap">
            MediAdmin AI
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-0.5" aria-label="Main navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeNav.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setPage(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#EBF4FB] text-[#0F5C9E]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-3">
        <div className="flex items-center gap-2.5">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#E8F5F4] text-[#0D7C7B] text-xs font-semibold flex items-center justify-center shrink-0">
              {user.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="text-[11px] text-slate-500 truncate">{user.role}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[260px] max-w-[82vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-30 px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>MediAdmin AI</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-medium text-slate-900">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
              {user.role}
            </span>
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 text-[10px] font-semibold bg-[#0F5C9E] text-white rounded-full flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 max-w-[90vw] bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-40">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">Notifications</span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-slate-400 hover:text-slate-700"
                  >
                    Close
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">No notifications yet.</p>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <div
                        key={n.id}
                        className={`p-3.5 text-xs ${n.isRead ? 'bg-white' : 'bg-[#F3F8FD]'}`}
                      >
                        <p className="font-semibold text-slate-900">{n.title}</p>
                        <p className="text-slate-600 mt-0.5">{n.message}</p>
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(n.id)}
                            className="mt-1.5 text-[11px] font-medium text-[#0F5C9E] hover:underline"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-[1360px] w-full mx-auto">
          {activeNav.id === 'dashboard' && (
            <DashboardView user={user} onNavigate={setPage} />
          )}
          {activeNav.id === 'patients' && (
            <PatientsView user={user} onNotify={notify} />
          )}
          {activeNav.id === 'appointments' && (
            <AppointmentsView user={user} onNotify={notify} />
          )}
          {activeNav.id === 'reminders' && (
            <RemindersView user={user} onNotify={notify} />
          )}
          {activeNav.id === 'insurance' && (
            <InsuranceView user={user} onNotify={notify} />
          )}
          {activeNav.id === 'billing' && (
            <BillingView user={user} onNotify={notify} />
          )}
          {activeNav.id === 'documents' && (
            <DocumentsView user={user} aiMode={aiMode} onNotify={notify} />
          )}
          {activeNav.id === 'approvals' && (
            <ApprovalsView user={user} onNotify={notify} />
          )}
          {activeNav.id === 'assistant' && (
            <AssistantView
              user={user}
              aiMode={aiMode}
              onNavigate={setPage}
              onNotify={notify}
            />
          )}
          {activeNav.id === 'audit' && <AuditLogsView onNotify={notify} />}
          {activeNav.id === 'users' && (
            <UsersView currentUser={user} onNotify={notify} />
          )}
        </main>
      </div>

      <ToastHost
        toasts={toasts}
        onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
      />
    </div>
  );
}
