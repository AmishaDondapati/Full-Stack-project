import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Sparkles, AlertCircle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api, { getErrorMessage } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Spinner } from '../../components/common/Spinner';

interface Message { role: 'user' | 'assistant'; content: string; }

const QUICK_QUESTIONS = [
  'Which candidates applied for the latest job?',
  'Show me shortlisted candidates',
  'How many applications are under review?',
  'Summarize recent applications',
];

export function AIAssistantPage() {
  const { user } = useAuthStore();
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: `Hi ${user?.firstName}! I'm your AI recruitment assistant. I can help you review candidates, summarize applications, and answer questions about your recruitment pipeline. What would you like to know?` }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Fetch context data for AI
  const { data: appsData } = useQuery({
    queryKey: ['ai-context-apps'],
    queryFn: async () => { const r = await api.get('/applications?limit=20'); return r.data.data; },
  });
  const { data: jobsData } = useQuery({
    queryKey: ['ai-context-jobs'],
    queryFn: async () => { const r = await api.get('/jobs?limit=20'); return r.data.data; },
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const buildContext = () => {
    const jobs = (jobsData ?? []).slice(0, 10).map((j: any) =>
      `Job: ${j.title} | Status: ${j.status} | Applications: ${j._count?.applications ?? 0}`
    ).join('\n');
    const apps = (appsData ?? []).slice(0, 15).map((a: any) =>
      `Candidate: ${a.candidate?.user?.firstName} ${a.candidate?.user?.lastName} | Job: ${a.job?.title} | Status: ${a.status} | AI Score: ${a.analysis?.matchScore ?? 'N/A'}%`
    ).join('\n');
    return `RECRUITER CONTEXT (${user?.role} at tenant ${user?.tenantId}):\n\nJOBS:\n${jobs || 'None'}\n\nAPPLICATIONS:\n${apps || 'None'}`;
  };

  const send = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || loading) return;
    setInput('');
    setMessages(m => [...m, { role: 'user', content: q }]);
    setLoading(true);

    try {
      // Call backend AI endpoint — backend enforces RBAC + tenant isolation
      const r = await api.post('/ai/chat', {
        message: q,
        context: buildContext(),
      });
      const answer = r.data.data?.reply ?? r.data.data ?? 'No response from AI.';
      setMessages(m => [...m, { role: 'assistant', content: answer }]);
    } catch (err: any) {
      const msg = getErrorMessage(err);
      if (msg.includes('AI') || msg.includes('configured') || msg.includes('key')) {
        setAiConfigured(false);
        setMessages(m => [...m, {
          role: 'assistant',
          content: '⚠️ AI API key is not configured. Please add your OpenAI API key to `backend/.env` as `AI_API_KEY=sk-...` and restart the backend.'
        }]);
      } else {
        setMessages(m => [...m, { role: 'assistant', content: `Error: ${msg}` }]);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full max-h-[calc(100vh-120px)]">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Sparkles className="text-purple-500" size={24} />
            AI Recruitment Assistant
          </h1>
          <p className="text-sm text-gray-500">Ask about your candidates, jobs, and applications</p>
        </div>
        {!aiConfigured && (
          <div className="flex items-center gap-1.5 text-sm text-amber-600 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
            <AlertCircle size={14} /> AI not configured
          </div>
        )}
      </div>

      {/* Quick questions */}
      <div className="flex flex-wrap gap-2 mb-4">
        {QUICK_QUESTIONS.map(q => (
          <button key={q} onClick={() => send(q)}
            className="px-3 py-1.5 text-xs bg-purple-50 text-purple-700 border border-purple-200 rounded-full hover:bg-purple-100 transition">
            {q}
          </button>
        ))}
      </div>

      {/* Chat messages */}
      <div className="flex-1 overflow-y-auto space-y-4 p-4 bg-gray-50 rounded-xl border border-gray-200 mb-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.role === 'assistant' && (
              <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center flex-shrink-0">
                <Bot size={16} className="text-white" />
              </div>
            )}
            <div className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm whitespace-pre-wrap ${
              m.role === 'user'
                ? 'bg-blue-600 text-white rounded-br-none'
                : 'bg-white border border-gray-200 text-gray-800 rounded-bl-none'
            }`}>
              {m.content}
            </div>
            {m.role === 'user' && (
              <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center flex-shrink-0">
                <User size={16} className="text-white" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex gap-3 justify-start">
            <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center">
              <Bot size={16} className="text-white" />
            </div>
            <div className="bg-white border border-gray-200 px-4 py-3 rounded-2xl rounded-bl-none flex items-center gap-2">
              <Spinner size="sm" /> <span className="text-sm text-gray-400">Thinking...</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="flex gap-3">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
          placeholder="Ask about your candidates, applications, or jobs..."
          className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
        />
        <button onClick={() => send()}
          disabled={!input.trim() || loading}
          className="px-4 py-2.5 bg-purple-600 text-white rounded-xl hover:bg-purple-700 disabled:opacity-50 transition">
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
