import { useEffect, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { customerApi } from '../../services/api';

const SUGGESTED_QUESTIONS = [
  'Will my flight arrive on time?',
  'Will I miss my connecting flight?',
  'Can I attend my meeting?',
  'Find another available flight',
  'Check my hotel reservation',
  'Arrange an airport pickup',
  'What is the additional recovery cost?',
  'Show my complete itinerary',
];

export function CustomerAssistantPage() {
  const [messages, setMessages] = useState<Array<{ id: string; role: string; message: string; createdAt: number | null }>>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = async () => {
    try {
      const hist = await customerApi.getAssistantHistory();
      setMessages(hist);
    } catch {
      // ignore empty history error
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    setSending(true);
    setError(null);
    try {
      await customerApi.askAssistant(trimmed);
      setInput('');
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach your travel assistant.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-1 text-xs font-bold text-[#762197]">
            <Sparkles className="h-3.5 w-3.5" /> Plain-Language AI Travel Assistant
          </div>
          <h1 className="text-2xl font-bold text-[#302B36]">Your Personal Travel Concierge</h1>
          <p className="text-xs text-[#6D6575]">
            Ask questions about your departure timing, connections, meetings, hotels, airport pickups, or recovery options using your real bookings.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => void ask(q)}
            className="rounded-full bg-white border border-[#FFE5D5] hover:bg-[#F4E8FC] hover:text-[#762197] px-3.5 py-1.5 text-xs font-semibold text-[#302B36] transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-5 space-y-4">
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-6 text-center text-xs text-[#6D6575]">
              Ask any question above or type your own travel request below to inspect your personalized schedule.
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl p-4 text-sm max-w-3xl ${
                  m.role === 'USER'
                    ? 'ml-auto bg-[#F4E8FC] text-[#302B36] border border-[#762197]/20'
                    : 'mr-auto bg-[#FFF9F1] text-[#302B36] border border-[#FFE5D5]'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#762197] mb-1">
                  {m.role === 'USER' ? 'You' : 'Travel Assistant'}
                </div>
                <p className="leading-relaxed">{m.message}</p>
              </div>
            ))
          )}
        </div>

        {error && <p className="text-xs font-semibold text-[#762197]">{error}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
          className="flex gap-2 pt-3 border-t border-[#FFE5D5]"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your flight arrival, hotel check-in, or alternative flights…"
            className="flex-1 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-4 py-2.5 text-sm text-[#302B36] focus:outline-none focus:border-[#762197]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFBC12] hover:bg-[#eab308] text-[#302B36] font-bold text-xs px-5 py-2.5 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? 'Checking…' : 'Ask'}
          </button>
        </form>
      </div>
    </div>
  );
}
