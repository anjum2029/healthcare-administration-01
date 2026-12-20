import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2, Bot, User, ArrowRight, ShieldCheck } from 'lucide-react';
import type { AgentName, ChatMessage, PageId, SafeUser } from '../../shared/types.ts';
import { apiRequest } from '../lib/api.ts';
import { PageHeader, NoticeStrip } from './ui.tsx';

const AGENTS: Array<{ name: AgentName; scope: string }> = [
  { name: 'Administrative Coordinator Agent', scope: 'Intent detection & routing' },
  { name: 'Patient Registration Agent', scope: 'Intake field guidance' },
  { name: 'Appointment Scheduling Agent', scope: 'Slots & visit schedules' },
  { name: 'Appointment Reminder Agent', scope: 'Upcoming reminder status' },
  { name: 'Insurance Management Agent', scope: 'Pending policy lookups' },
  { name: 'Billing Assistance Agent', scope: 'Invoices & balances' },
  { name: 'Document Processing Agent', scope: 'Summaries & review queue' },
];

const QUICK_PROMPTS = [
  "Show today's appointments.",
  'Find pending insurance documents.',
  'Show unpaid billing records.',
  'Register a new patient.',
  'How can I reschedule an appointment?',
  'Summarize pending administrative documents.',
];

export function AssistantView({
  user,
  aiMode: initialAiMode,
  onNavigate,
  onNotify,
}: {
  user: SafeUser;
  aiMode: 'live' | 'demo';
  onNavigate: (page: PageId) => void;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [aiMode, setAiMode] = useState<'live' | 'demo'>(initialAiMode);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeAgent, setActiveAgent] = useState<AgentName>('Administrative Coordinator Agent');
  const endRef = useRef<HTMLDivElement>(null);

  async function loadHistory() {
    setLoading(true);
    try {
      const res = await apiRequest<{ aiMode: 'live' | 'demo'; messages: ChatMessage[] }>(
        '/api/chat/history',
      );
      setAiMode(res.aiMode);
      setMessages(res.messages);
      const lastAssistant = [...res.messages].reverse().find((m) => m.agentName);
      if (lastAssistant?.agentName) setActiveAgent(lastAssistant.agentName);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load conversation.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setInput('');
    try {
      const res = await apiRequest<{
        userMessage: ChatMessage;
        assistantMessage: ChatMessage;
        aiMode: 'live' | 'demo';
      }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed }),
      });
      setAiMode(res.aiMode);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      if (res.assistantMessage.agentName) {
        setActiveAgent(res.assistantMessage.agentName);
      }
      if (res.assistantMessage.createdApprovalId) {
        onNotify('info', 'Approval request queued for staff verification.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  async function clearHistory() {
    try {
      await apiRequest('/api/chat/history', { method: 'DELETE' });
      setMessages([]);
      setActiveAgent('Administrative Coordinator Agent');
      onNotify('success', 'Conversation history cleared.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not clear history.');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="MediAdmin Assistant"
        description="Natural-language administrative assistant routing requests across seven specialized agents with strict human-in-the-loop safeguards."
        actions={
          messages.length > 0 && (
            <button
              type="button"
              onClick={() => void clearHistory()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Chat
            </button>
          )
        }
      />

      <NoticeStrip tone={aiMode === 'live' ? 'info' : 'warning'}>
        {aiMode === 'live'
          ? 'Live Gemini AI service connected via server-side integration. Responses stay strictly within administrative scope and never issue medical diagnoses or automatic approvals.'
          : 'Demo Mode active: GEMINI_API_KEY is not configured, so predefined coordinator routing is answering using your authorized workspace records. Add GEMINI_API_KEY in Settings > Secrets to enable live Gemini responses.'}
      </NoticeStrip>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-stretch">
        {/* Left: Logical Agent Roster */}
        <aside className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 h-fit">
          <div>
            <h2 className="text-xs font-semibold text-slate-500">Agent Workflow Roster</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Authorized for: {user.role}
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {AGENTS.map((agent) => {
              const isActive = activeAgent === agent.name;
              return (
                <div key={agent.name} className="py-2.5 first:pt-1 last:pb-0">
                  <p
                    className={`text-xs font-medium ${
                      isActive ? 'text-[#0F5C9E]' : 'text-slate-800'
                    }`}
                  >
                    {agent.name.replace(' Agent', '')}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{agent.scope}</p>
                </div>
              );
            })}
          </div>
          <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0D7C7B] shrink-0 mt-0.5" />
            <span>No clinical diagnosis, prescriptions, or automatic claim approvals.</span>
          </div>
        </aside>

        {/* Right: Chat Panel */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[540px] max-h-[680px]">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {loading ? (
              <div className="text-sm text-slate-500 py-8 text-center">Loading conversation...</div>
            ) : messages.length === 0 ? (
              <div className="py-8 max-w-xl mx-auto text-center space-y-5">
                <div className="w-11 h-11 rounded-xl bg-[#EBF4FB] text-[#0F5C9E] flex items-center justify-center mx-auto">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    How can I assist with clinic administration?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Ask a question in plain English. I will detect intent, select the right agent,
                    retrieve authorized data, and suggest your next administrative step.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendMessage(q)}
                      className="px-3.5 py-2.5 text-xs text-slate-700 bg-slate-50 hover:bg-[#EBF4FB] hover:text-[#0F5C9E] border border-slate-200 rounded-lg transition-colors text-left"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="w-7 h-7 rounded-lg bg-[#EBF4FB] text-[#0F5C9E] flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}
                  <div
                    className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0F5C9E] text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    {msg.role === 'assistant' && msg.agentName && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mb-1.5">
                        <span className="font-semibold text-[#0D7C7B]">{msg.agentName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.aiMode === 'live' ? 'Live Gemini' : 'Demo Mode'}</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                    {msg.createdApprovalId && (
                      <button
                        type="button"
                        onClick={() => onNavigate('approvals')}
                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0A4375] bg-[#EBF4FB] hover:bg-[#D8EAF8] rounded-md"
                      >
                        Review queued approval
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {msg.suggestedSteps && msg.suggestedSteps.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200/80 space-y-1">
                        <p className="text-[11px] font-medium text-slate-500">Suggested next steps</p>
                        {msg.suggestedSteps.map((step) => (
                          <p key={step} className="text-xs text-slate-600">
                            • {step}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))
            )}
            {sending && (
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <div className="w-7 h-7 rounded-lg bg-[#EBF4FB] text-[#0F5C9E] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <span>Routing request through Administrative Coordinator...</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-4 border-t border-slate-200 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Ask about appointments, patients, insurance, billing, or documents..."
              className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0F5C9E]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#0F5C9E] hover:bg-[#0A4375] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
