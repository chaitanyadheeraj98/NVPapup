import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';

interface JournalEntry {
  _id: string;
  title: string;
  content: string;
  date: string;
  mood: string;
  tags: string[];
  privacy: 'private' | 'friends' | 'public';
}

const moodMap: Record<string, { emoji: string; color: string }> = {
  happy:    { emoji: '😊', color: 'from-yellow-300 to-yellow-500' },
  sad:      { emoji: '😢', color: 'from-blue-400 to-blue-700' },
  neutral:  { emoji: '😐', color: 'from-gray-400 to-gray-600' },
  excited:  { emoji: '🤩', color: 'from-pink-400 to-purple-600' },
  anxious:  { emoji: '😰', color: 'from-red-400 to-red-700' },
};

const JournalDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [journal, setJournal] = useState<JournalEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [privacy, setPrivacy] = useState<'private' | 'friends' | 'public'>('private');

  useEffect(() => {
    const fetchJournal = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`http://localhost:5001/api/journal/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setJournal(res.data.data.journal);
        setPrivacy(res.data.data.journal.privacy || 'private');
      } catch {
        alert('Failed to fetch journal.');
      } finally {
        setLoading(false);
      }
    };
    fetchJournal();
  }, [id]);

  const handleEdit = () => navigate(`/journal/${id}/edit`);
  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this journal?')) return;
    try {
      const token = localStorage.getItem('papup_token');
      await axios.delete(`http://localhost:5001/api/journal/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      navigate('/journals');
    } catch {
      alert('Failed to delete journal.');
    }
  };

  const handlePrivacyChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newPrivacy = e.target.value as 'private' | 'friends' | 'public';
    setPrivacy(newPrivacy);
    try {
      const token = localStorage.getItem('papup_token');
      await axios.put(`http://localhost:5001/api/journal/${id}`, { privacy: newPrivacy }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setJournal(journal => journal ? { ...journal, privacy: newPrivacy } : journal);

      // If set to public, redirect to FeedsPage after a short delay
      if (newPrivacy === 'public') {
        setTimeout(() => {
          navigate('/feeds'); // or '/feeds' if that's your route
        }, 800); // Optional: short delay for UX
      }
    } catch {
      alert('Failed to update privacy.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('papup_token');
    navigate('/login');
  };

  if (loading) {
    return (
      <DashboardLayout onLogout={handleLogout}>
        <div className="flex justify-center items-center h-full min-h-[400px]">
          <span className="text-lg text-slate-500 animate-pulse">Loading your journal...</span>
        </div>
      </DashboardLayout>
    );
  }

  if (!journal) {
    return (
      <DashboardLayout onLogout={handleLogout}>
        <div className="flex justify-center items-center h-full min-h-[400px]">
          <span className="text-lg text-red-400">Journal not found.</span>
        </div>
      </DashboardLayout>
    );
  }

  const mood = moodMap[journal.mood] || { emoji: '📝', color: 'from-gray-200 to-slate-300' };

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="flex-1 min-h-0 flex flex-col p-6 md:p-10 space-y-8 overflow-y-auto">
        <div className="bg-white/80 backdrop-blur-md rounded-3xl shadow-2xl border border-white/30 max-w-2xl mx-auto p-8 relative overflow-hidden">

          {/* Decorative background blobs */}
          <div className="absolute -top-8 -left-8 w-44 h-44 rounded-full bg-gradient-to-tr from-blue-400/20 to-purple-400/10 blur-2xl z-0" />
          <div className="absolute -bottom-10 -right-12 w-52 h-52 rounded-full bg-gradient-to-br from-emerald-300/30 to-indigo-400/20 blur-2xl z-0" />

          <div className="relative z-10">

            {/* DATE and MOOD ROW */}
            <div className="flex items-center justify-between mb-3">
              <div className="text-slate-400 text-xs">{new Date(journal.date).toLocaleString()}</div>
              <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-white text-base font-medium bg-gradient-to-r ${mood.color} shadow`}>
                {mood.emoji}
                <span className="capitalize">{journal.mood}</span>
              </div>
            </div>

            {/* BEAUTIFUL HEADLINE */}
            <div className="flex flex-col items-center w-full mb-7">
              <span className="text-3xl mb-1">📝</span>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-center bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent shadow-md">
                {journal.title}
              </h3>
              <div className="mt-2 w-24 h-1 rounded-full bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400" />
            </div>

            {/* TAGS */}
            {journal.tags && journal.tags.length > 0 && (
              <div className="mb-6 flex flex-wrap justify-center gap-2">
                {journal.tags.map((tag, i) => (
                  <span key={i} className="px-3 py-1 bg-blue-100 text-blue-600 text-xs font-medium rounded-full">#{tag}</span>
                ))}
              </div>
            )}

            {/* PRIVACY CONTROL */}
            <div className="mb-8 flex items-center justify-center">
              <div className="w-full max-w-md bg-slate-50/70 border border-slate-200 rounded-xl p-3 shadow-inner flex items-center justify-between">
                <div>
                  <div className="font-medium text-slate-700">Privacy</div>
                  <div className="text-xs text-slate-500">Who can see this journal?</div>
                </div>
                <select
                  value={privacy}
                  onChange={handlePrivacyChange}
                  className="px-4 py-2 bg-white/80 backdrop-blur border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-400/20 focus:border-blue-400 transition-all duration-200"
                >
                  <option value="private">🔒 Private</option>
                  <option value="friends">👥 Friends Only</option>
                  <option value="public">🌍 Public</option>
                </select>
              </div>
            </div>

            {/* CONTENT */}
            <div className="text-lg text-slate-700 leading-relaxed mb-10 whitespace-pre-line min-h-[120px] text-center">
              {journal.content}
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={handleEdit}
                className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-all duration-200 shadow-lg"
              >
                ✏️ Edit Entry
              </button>
              <button
                onClick={handleDelete}
                className="flex-1 px-6 py-3 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-xl transition-all duration-200 shadow-lg"
              >
                🗑️ Delete Entry
              </button>
            </div>

          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default JournalDetailPage;
