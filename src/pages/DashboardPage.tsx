import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import axios from 'axios';

// Mood options for selection
const MOOD_OPTIONS = [
  { value: 'happy', label: 'Happy', emoji: '😊' },
  { value: 'sad', label: 'Sad', emoji: '😢' },
  { value: 'neutral', label: 'Neutral', emoji: '😐' },
  { value: 'excited', label: 'Excited', emoji: '🤩' },
  { value: 'anxious', label: 'Anxious', emoji: '😰' },
];

interface ConversationMessage {
  role: string;
  content: string;
}

// Modal component for mood selection
const MoodModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSelect: (mood: string) => void;
  summary: string;
}> = ({ open, onClose, onSelect, summary }) => {
  const [selectedMood, setSelectedMood] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full text-center relative">
        <button
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 text-xl"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>
        <h3 className="text-2xl font-bold mb-4 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
          Select Your Mood
        </h3>
        <p className="mb-6 text-slate-600">How did this journal entry make you feel?</p>
        <div className="flex justify-center space-x-4 mb-6">
          {MOOD_OPTIONS.map((mood) => (
            <button
              key={mood.value}
              className={`flex flex-col items-center px-4 py-2 rounded-xl border transition-all duration-200
                ${selectedMood === mood.value
                  ? 'bg-blue-100 border-blue-400 scale-105'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              onClick={() => setSelectedMood(mood.value)}
            >
              <span className="text-3xl mb-1">{mood.emoji}</span>
              <span className="text-sm font-medium">{mood.label}</span>
            </button>
          ))}
        </div>
        <button
          className={`w-full py-3 rounded-xl font-semibold transition-all duration-200
            ${selectedMood
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700'
              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          disabled={!selectedMood}
          onClick={() => selectedMood && onSelect(selectedMood)}
        >
          Confirm Mood & Save
        </button>
        <div className="mt-6 text-left text-xs text-slate-400 bg-slate-50 rounded-xl p-3">
          <b>Summary:</b> {summary}
        </div>
      </div>
    </div>
  );
};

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

  const handleLogout = () => navigate('/login');

  const sendChatToAI = async (conversation: ConversationMessage[]) => {
    const token = localStorage.getItem('papup_token');
    const res = await axios.post(
      'http://localhost:5001/api/ai/chat',
      { conversation },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return res.data.aiMessage;
  };

  const summarizeConversation = async (conversation: ConversationMessage[]) => {
    const token = localStorage.getItem('papup_token');
    const res = await axios.post(
      'http://localhost:5001/api/ai/summarize',
      { conversation },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return res.data.summary;
  };

  // Save journal entry with selected mood
  const saveJournalEntry = async (summary: string, mood: string) => {
    const token = localStorage.getItem('papup_token');
    await axios.post(
      'http://localhost:5001/api/journal',
      {
        title: 'AI Journal Entry',
        content: summary,
        mood,
        tags: ['ai', 'summary'],
        isPrivate: true
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );
  };

  const handleSend = async () => {
    if (!chatInput.trim()) return;
    const updatedConversation = [
      ...conversation,
      { role: 'user', content: chatInput }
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
  };

  // When Papup is clicked, summarize and open mood modal
  const handlePapup = async () => {
    setLoading(true);
    try {
      const summary = await summarizeConversation(conversation);
      setPendingSummary(summary);
      setMoodModalOpen(true); // Open modal for mood selection
    } finally {
      setLoading(false);
    }
  };

  // Handler for confirming mood selection and saving entry
  const handleMoodConfirm = async (mood: string) => {
    if (!pendingSummary) return;
    setLoading(true);
    try {
      await saveJournalEntry(pendingSummary, mood);
      alert('Journal entry saved!');
      setMoodModalOpen(false);
      setPendingSummary(null);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };

  return (
    <DashboardLayout onLogout={handleLogout}>
      {/* Mood selection modal */}
      <MoodModal
        open={moodModalOpen}
        onClose={() => { setMoodModalOpen(false); setPendingSummary(null); }}
        onSelect={handleMoodConfirm}
        summary={pendingSummary || ''}
      />

      {/* This container stretches and allows content to scroll down */}
      <div className="flex-1 min-h-0 flex flex-col">
        {/* Scrollable content area: starts at top, grows downward */}
        <div className="flex-1 min-h-0 flex flex-col p-8 space-y-8 overflow-y-auto">
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-12 max-w-lg w-full mx-auto text-center transform hover:scale-105 transition-all duration-300">
            {/* AI Bot Avatar */}
            <div className="mb-8">
              <div className="w-32 h-32 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full mx-auto flex items-center justify-center shadow-xl border-4 border-white/30 relative">
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-blue-400/30 to-purple-500/30 animate-pulse" />
                <span className="text-5xl relative z-10">🤖</span>
              </div>
              <div className="mt-4 flex items-center justify-center space-x-2">
                <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse" />
                <span className="text-sm font-medium text-slate-600">AI Assistant Online</span>
              </div>
            </div>
            <div className="mb-6">
              <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-3">
                AI Journal Companion
              </h2>
              <p className="text-slate-600 leading-relaxed">
                Your personal AI journaling assistant is ready to help you reflect, write, and discover new insights about yourself.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-white/50 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <div className="text-lg font-bold text-blue-600">12</div>
                <div className="text-xs text-slate-500">Entries</div>
              </div>
              <div className="bg-white/50 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <div className="text-lg font-bold text-purple-600">7</div>
                <div className="text-xs text-slate-500">Days</div>
              </div>
              <div className="bg-white/50 backdrop-blur-sm rounded-xl p-3 border border-white/20">
                <div className="text-lg font-bold text-emerald-600">85%</div>
                <div className="text-xs text-slate-500">Mood</div>
              </div>
            </div>
            <div className="flex space-x-3">
              <button className="flex-1 bg-white/50 backdrop-blur-sm border border-white/30 text-slate-700 hover:bg-white/70 font-medium py-2 px-4 rounded-xl transition-all duration-200" onClick={() => navigate('/journals')}>
                Start Writing
              </button>
              <button className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium py-2 px-4 rounded-xl transition-all duration-200 transform hover:scale-105" onClick={() => navigate('/journals')}>
                View History
              </button>
            </div>
          </div>
          {/* Conversation display */}
          <div className="mb-6 max-w-2xl mx-auto w-full">
            {conversation.map((msg, idx) => (
              <div
                key={idx}
                className={`my-2 p-3 rounded-xl ${
                  msg.role === 'user'
                    ? 'bg-blue-100 text-right ml-24'
                    : 'bg-purple-100 text-left mr-24'
                }`}
              >
                <b>{msg.role === 'user' ? 'You' : 'Riya'}:</b> {msg.content}
              </div>
            ))}
            {loading && <div className="text-center text-slate-500">Loading...</div>}
          </div>
        </div>

        {/* Chat Input Area - pinned to bottom, doesn't grow */}
        <div className="bg-white/80 backdrop-blur-lg border-t border-white/20 p-6 rounded-t-2xl shadow-lg shrink-0">
          <div className="max-w-4xl mx-auto">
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
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="What's on your mind today? Share your thoughts..."
                    className="w-full px-6 py-4 bg-white/70 backdrop-blur-sm border border-white/30 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200 shadow-lg placeholder-slate-400"
                  />
                  <div className="absolute right-4 top-1/2 transform -translate-y-1/2 text-xs text-slate-400">
                    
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
                  className="px-8 py-4 bg-white/70 backdrop-blur-sm border border-white/30 text-slate-700 hover:bg-white/90 hover:border-slate-300 font-semibold rounded-2xl transition-all duration-200 transform hover:scale-105 shadow-lg"
                >
                  <div className="flex items-center space-x-2">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                {["How am I feeling today?", "What did I learn?", "My goals for tomorrow"].map((suggestion, index) => (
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
  );
};

export default DashboardPage;
