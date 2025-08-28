// src/pages/DashboardPage.tsx
import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import axios from 'axios';
import MoodModal from '../components/MoodModal';
import MatchProgressBar from '../components/MatchProgressBar';
import CreditsOverlay from '../components/CreditsOverlay';
import VoiceDock from '../components/VoiceDock';
import { API_BASE_URL } from '../config';

interface ConversationMessage {
  role: string;
  content: string;
}

interface SummarizeResult {
  headline: string;
  summary: string;
  tags: string[];
}

interface JournalStats {
  totalEntries: number;
  dayStreak: number;
  totalWords: number;
  avgMood?: number;       // legacy field
  moodPercent?: number;   // new field
}

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [chatInput, setChatInput] = useState('');
  const [conversation, setConversation] = useState<ConversationMessage[]>(
    [{ role: 'assistant', content: 'Hi! I am your AI journaling assistant. Let’s get started.' }]
  );
  const [loading, setLoading] = useState(false);

  // Modal state
  const [moodModalOpen, setMoodModalOpen] = useState(false);
  const [pendingSummary, setPendingSummary] = useState<string | null>(null);
  const [pendingHeadline, setPendingHeadline] = useState<string | null>(null);
  const [pendingTags, setPendingTags] = useState<string[]>([]);

  const [showCreditsOverlay, setShowCreditsOverlay] = useState(false);
  const [earnedCredits, setEarnedCredits] = useState<number>(0);
  const [earnedQuality, setEarnedQuality] = useState<number | null>(null);

  // Journal stats state
  const [stats, setStats] = useState<JournalStats>({
    totalEntries: 0,
    dayStreak: 0,
    totalWords: 0,
    avgMood: 0,
  });

  const handleLogout = useCallback(() => navigate('/login'), [navigate]);

  const sendChatToAI = async (conversation: ConversationMessage[]) => {
    const token = localStorage.getItem('papup_token');
    const res = await axios.post(
      `${API_BASE_URL}/api/ai/chat`,
      { conversation },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return res.data.aiMessage;
  };

  const summarizeConversation = async (conversation: ConversationMessage[]) => {
    const token = localStorage.getItem('papup_token');
    const res = await axios.post(
      `${API_BASE_URL}/api/ai/summarize`,
      { conversation },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return res.data as SummarizeResult;
  };

  // Save journal entry with selected mood (update to return backend data)
  const saveJournalEntry = async (headline: string, summary: string, mood: string, tags: string[]) => {
    const token = localStorage.getItem('papup_token');
    const res = await axios.post(
      `${API_BASE_URL}/api/journal`,
      {
        title: headline,
        content: summary,
        mood,
        tags,
        privacy: 'private'
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return res.data?.data;
  };

  // Handler for sending chat input
  const handleSend = useCallback(async () => {
    const sanitizedInput = chatInput.trim().replace(/\s+/g, ' ');
    if (!sanitizedInput) return;
    const updatedConversation = [
      ...conversation,
      { role: 'user', content: sanitizedInput }
    ];
    setConversation(updatedConversation);
    setChatInput('');
    setLoading(true);
    try {
      const aiMessage = await sendChatToAI(updatedConversation);
      setConversation([
        ...updatedConversation,
        { role: 'assistant', content: aiMessage }
      ]);
    } finally {
      setLoading(false);
    }
  }, [chatInput, conversation]);

  // VoiceDock -> send spoken text to AI, speak reply
  const sendSpokenToAI = useCallback(async (text: string) => {
    const sanitized = text.trim().replace(/\s+/g, ' ');
    if (!sanitized) return '';
    const updated = [...conversation, { role: 'user', content: sanitized }];
    setConversation(updated);
    setLoading(true);
    try {
      const aiMessage = await sendChatToAI(updated);
      setConversation([...updated, { role: 'assistant', content: aiMessage }]);
      return aiMessage;
    } finally {
      setLoading(false);
    }
  }, [conversation]);

  // When Papup is clicked, summarize and open mood modal
  const handlePapup = useCallback(async () => {
    setLoading(true);
    try {
      const result = await summarizeConversation(conversation);
      setPendingHeadline(result.headline);
      setPendingSummary(result.summary);
      setPendingTags(result.tags);
      setMoodModalOpen(true);
    } finally {
      setLoading(false);
    }
  }, [conversation]);

  // Fetch journal stats from backend
  const fetchStats = useCallback(async () => {
    try {
      const token = localStorage.getItem('papup_token');
      const res = await axios.get(`${API_BASE_URL}/api/journal/stats`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.success && res.data?.data) {
        setStats(res.data.data);
      }
    } catch {
      // Optionally handle error
    }
  }, []);

  // Handler for confirming mood selection and saving entry (updated)
  const handleMoodConfirm = useCallback(async (mood: string) => {
    if (!pendingSummary || !pendingHeadline) return;
    setLoading(true);
    try {
      const result = await saveJournalEntry(pendingHeadline, pendingSummary, mood, pendingTags);

      // notify other listeners/tabs to refresh journals/stats
      try {
        const bc = new BroadcastChannel('papup-journal');
        bc.postMessage('updated');
        bc.close();
      } catch {
        // Intentionally left blank: no action needed on BroadcastChannel error
      }
      window.dispatchEvent(new Event('journalUpdated'));
      localStorage.setItem('papup_journal_update', Date.now().toString());

      window.dispatchEvent(new Event('progress:refresh'));
      setEarnedCredits(result?.creditsToAdd ?? 0);
      setEarnedQuality(typeof result?.qualityScore === 'number' ? result.qualityScore : null);
      setShowCreditsOverlay(true);
      setMoodModalOpen(false);
      setPendingSummary(null);
      setPendingHeadline(null);
      // Refresh stats after new entry
      fetchStats();
    } finally {
      setLoading(false);
    }
  }, [pendingSummary, pendingHeadline, pendingTags, fetchStats]);

  const chatInputRef = useCallback((node: HTMLTextAreaElement | null) => {
    if (node) {
      // No-op, just for scrolling
    }
  }, []);

  const scrollToInput = () => {
    const input = document.getElementById('dashboard-chat-input');
    if (input) {
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
      (input as HTMLTextAreaElement).focus();
    }
  };

  useEffect(() => {
    fetchStats();
    // Listen for refresh events (e.g., after journal creation)
    const refreshHandler = () => fetchStats();
    window.addEventListener('progress:refresh', refreshHandler);
    return () => window.removeEventListener('progress:refresh', refreshHandler);
  }, [fetchStats]);

  return (
    <>
      <DashboardLayout onLogout={handleLogout}>
        {/* Credits Overlay */}
        <CreditsOverlay
          open={showCreditsOverlay}
          onClose={() => setShowCreditsOverlay(false)}
          credits={earnedCredits}
          qualityScore={earnedQuality}
        />
        <MoodModal
          open={moodModalOpen}
          onClose={() => { setMoodModalOpen(false); setPendingSummary(null); }}
          onSelect={handleMoodConfirm}
          summary={pendingSummary || ''}
        />
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 flex flex-col p-8 space-y-8 overflow-y-auto">
            <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-12 max-w-lg w-full mx-auto text-center transform hover:scale-105 transition-all duration-300">
              {/* AI Bot Avatar */}
              <div className="mb-8">
                <div className="w-32 h-32 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full mx-auto flex items-center justify-center shadow-xl border-4 border-white/30 relative overflow-hidden">
                  <div className="absolute inset-0 rounded-full bg-gradient-to-br from-blue-400/30 to-purple-500/30 animate-pulse z-0" />
                  <img
                    src="/papbunny.svg"
                    alt="Papbunny AI Bot"
                    className="w-28 h-28 object-contain rounded-full relative z-10"
                  />
                </div>
                <div className="mt-4 flex items-center justify-center space-x-2">
                  <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse" />
                  <span className="text-sm font-medium text-slate-600">Ria Online</span>
                </div>
              </div>
              <div className="mb-6">
                <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-3">
                  Ria Journal Companion
                </h2>
                <MatchProgressBar />
              </div>
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="bg-white/50 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                  <div className="text-lg font-bold text-blue-600">{stats.totalEntries}</div>
                  <div className="text-xs text-slate-500">Entries</div>
                </div>
                <div className="bg-white/50 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                  <div className="text-lg font-bold text-purple-600">{stats.dayStreak}</div>
                  <div className="text-xs text-slate-500">Days</div>
                </div>
                <div className="bg-white/50 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                  <div className="text-lg font-bold text-emerald-600">
                    {(stats.moodPercent ?? stats.avgMood ?? '--')}
                    {typeof (stats.moodPercent ?? stats.avgMood) === 'number' ? '%' : ''}
                  </div>
                  <div className="text-xs text-slate-500">Mood</div>
                </div>
              </div>
              <div className="flex space-x-3">
                <button className="flex-1 bg-white/50 backdrop-blur-sm border border-white/30 text-slate-700 hover:bg-white/70 font-medium py-2 px-4 rounded-xl transition-all duration-200" onClick={scrollToInput}>
                  Start Writing
                </button>
                <button className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium py-2 px-4 rounded-xl transition-all duration-200 transform hover:scale-105" onClick={() => navigate('/journals')}>
                  View History
                </button>
              </div>
            </div>
            {/* Conversation display */}
            <div className="mb-6 max-w-2xl mx-auto w-full">
              {conversation.map((msg, idx) => {
                const safeContent = msg.content.trim().replace(/\s+/g, ' ');
                return (
                  <div
                    key={idx}
                    className={`my-2 p-3 rounded-xl ${
                      msg.role === 'user'
                        ? 'bg-blue-100 text-right ml-24'
                        : 'bg-purple-100 text-left mr-24'
                    }`}
                  >
                    <b>{msg.role === 'user' ? 'You' : 'Ria'}:</b> {safeContent}
                  </div>
                );
              })}
              {loading && <div className="text-center text-slate-500">Loading...</div>}
            </div>
          </div>
          {/* Chat Input Area - pinned to bottom, can grow */}
          <div className="bg-white/80 backdrop-blur-lg border-t border-white/20 p-6 rounded-t-2xl shadow-lg shrink-0">
            <div className="max-w-4xl mx-auto">
              {/* Voice Dock */}
              <div className="mb-4">
                <VoiceDock onSend={sendSpokenToAI} />
              </div>

              {/* Input Header */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  <span className="text-sm font-medium text-slate-600">Ready to chat</span>
                </div>
                <div className="flex items-center space-x-2 text-xs text-slate-500">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  <span>AI-powered responses</span>
                </div>
              </div>

              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
                    <span className="text-white text-sm font-bold">@</span>
                  </div>
                  <span className="text-sm font-medium text-slate-600">Ask AI</span>
                </div>
                <div className="flex-1 flex space-x-3">
                  <div className="flex-1 relative">
                    <textarea
                      id="dashboard-chat-input"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder="What's on your mind today? Share your thoughts..."
                      aria-label="Chat input"
                      className="w-full px-6 py-4 bg-white/70 backdrop-blur-sm border border-white/30 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200 shadow-lg placeholder-slate-400 resize-none"
                      ref={chatInputRef as React.RefCallback<HTMLTextAreaElement>}
                      rows={1}
                      style={{ minHeight: '48px', maxHeight: '160px', overflowY: 'auto' }}
                    />
                    <div className="absolute right-4 top-1/2 transform -translate-y-1/2 text-xs text-slate-400">
                      {/* Optional: add icons or hints here */}
                    </div>
                  </div>
                  <button
                    onClick={handleSend}
                    disabled={!chatInput.trim()}
                    className="px-8 py-4 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:from-slate-300 disabled:to-slate-400 text-white font-semibold rounded-2xl transition-all duration-200 transform hover:scale-105 disabled:scale-100 shadow-lg disabled:cursor-not-allowed"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                    </svg>
                  </button>
                  <button
                    onClick={handlePapup}
                    className="px-8 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-yellow-500 hover:via-yellow-600 hover:to-yellow-700 text-white font-semibold rounded-2xl transition-all duration-200 transform hover:scale-105 shadow-lg"
                  >
                    <div className="flex items-center space-x-2">
                      <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                      </svg>
                      <span>Papup</span>
                    </div>
                  </button>
                </div>
              </div>
              {/* Quick Suggestions */}
              <div className="mt-4 flex items-center space-x-2">
                <span className="text-xs text-slate-500">Try:</span>
                <div className="flex space-x-2">
                  {['How am I feeling today?', 'What did I learn?', 'My goals for tomorrow'].map((suggestion, index) => (
                    <button
                      key={index}
                      onClick={() => setChatInput(suggestion)}
                      className="px-3 py-1 bg-white/50 backdrop-blur-sm border border-white/30 text-xs text-slate-600 hover:bg-white/70 rounded-full transition-all duration-200"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </DashboardLayout>
    </>
  );
};

export default DashboardPage;
