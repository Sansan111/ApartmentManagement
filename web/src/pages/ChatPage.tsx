import { FormEvent, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

interface Thread {
  id: string; tenant_name: string; tenant_email: string;
  last_message_at: string | null; admin_unread_count: number;
}
interface Message {
  id: string; sender_role: string; sender_name: string;
  content: string | null; image_url: string | null; created_at: string;
}

export function ChatPage() {
  const { user } = useAuth();
  const { threadId } = useParams<{ threadId?: string }>();
  const navigate = useNavigate();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const evtRef = useRef<EventSource | null>(null);

  useEffect(() => {
    api<Thread[]>('/chat/threads').then((ts) => {
      setThreads(ts);
      if (!threadId && ts.length > 0) navigate(`/chat/${ts[0].id}`, { replace: true });
    });
  }, []);

  useEffect(() => {
    if (!threadId) return;
    api<Message[]>(`/chat/threads/${threadId}/messages`).then(setMessages);

    const es = new EventSource(`/chat/threads/${threadId}/events`);
    es.onmessage = (e) => {
      const msg: Message = JSON.parse(e.data);
      setMessages((prev) => {
        if (prev.find((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    };
    evtRef.current = es;
    return () => { es.close(); evtRef.current = null; };
  }, [threadId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || !threadId) return;
    setSending(true);
    try {
      const msg = await api<Message>(`/chat/threads/${threadId}/messages`, {
        method: 'POST', body: JSON.stringify({ content: text }),
      });
      setMessages((p) => [...p, msg]);
      setText('');
    } finally { setSending(false); }
  }

  const activeThread = threads.find((t) => t.id === threadId);

  return (
    <div className="flex h-full">
      {/* Thread list */}
      <div className="w-64 border-r border-gray-200 bg-white flex flex-col">
        <div className="px-4 py-4 border-b border-gray-200">
          <h2 className="font-semibold text-gray-900">Chat</h2>
        </div>
        <div className="flex-1 overflow-y-auto">
          {threads.length === 0 && <p className="p-4 text-sm text-gray-400">No conversations yet.</p>}
          {threads.map((t) => (
            <Link
              key={t.id}
              to={`/chat/${t.id}`}
              className={`block px-4 py-3 border-b border-gray-100 hover:bg-gray-50 ${t.id === threadId ? 'bg-indigo-50' : ''}`}
            >
              <div className="flex justify-between">
                <p className="text-sm font-medium text-gray-900">{t.tenant_name}</p>
                {t.admin_unread_count > 0 && (
                  <span className="bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">{t.admin_unread_count}</span>
                )}
              </div>
              <p className="text-xs text-gray-400 truncate">{t.tenant_email}</p>
            </Link>
          ))}
        </div>
      </div>

      {/* Message pane */}
      <div className="flex-1 flex flex-col">
        {!threadId ? (
          <div className="flex-1 flex items-center justify-center text-gray-400">Select a conversation</div>
        ) : (
          <>
            <div className="px-5 py-4 border-b border-gray-200 bg-white">
              <h3 className="font-semibold text-gray-900">{activeThread?.tenant_name ?? '…'}</h3>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {messages.map((m) => {
                const isMe = (user?.role !== 'tenant' && m.sender_role !== 'tenant') ||
                             (user?.role === 'tenant' && m.sender_role === 'tenant');
                return (
                  <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-xs rounded-2xl px-4 py-2 text-sm ${isMe ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200 text-gray-900'}`}>
                      {!isMe && <p className="text-xs opacity-60 mb-0.5">{m.sender_name}</p>}
                      {m.content && <p>{m.content}</p>}
                      {m.image_url && <img src={m.image_url} alt="Chat attachment" className="rounded-lg max-w-full mt-1" />}
                      <p className={`text-xs mt-1 ${isMe ? 'text-indigo-200' : 'text-gray-400'}`}>
                        {new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={send} className="px-5 py-3 border-t border-gray-200 bg-white flex gap-3">
              <input
                className="input flex-1"
                placeholder="Type a message…"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <button type="submit" disabled={sending || !text.trim()} className="btn-primary">Send</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
