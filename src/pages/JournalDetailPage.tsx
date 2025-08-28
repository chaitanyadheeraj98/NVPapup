import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import DashboardLayout from '../components/DashboardLayout';
import { API_BASE_URL } from '../config';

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
  const [error, setError] = useState<string | null>(null);

  // Delete confirmation modal state
  const [showConfirm, setShowConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const fetchJournal = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/journal/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setJournal(res.data.data.journal);
        setPrivacy(res.data.data.journal.privacy || 'private');
      } catch {
        setError('Failed to fetch journal.');
      } finally {
        setLoading(false);
      }
    };
    fetchJournal();
  }, [id]);

  // Modal a11y: focus first action when opened & handle Escape
  useEffect(() => {
    if (showConfirm) {
      // Focus Cancel on open
      const t = setTimeout(() => cancelBtnRef.current?.focus(), 0);
      // Escape to close
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setShowConfirm(false);
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        clearTimeout(t);
        window.removeEventListener('keydown', onKeyDown);
      };
    }
  }, [showConfirm]);

  const openDeleteModal = () => setShowConfirm(true);

  const confirmDelete = async () => {
    setError(null);
    setIsDeleting(true);
    try {
      const token = localStorage.getItem('papup_token');
      await axios.delete(`${API_BASE_URL}/api/journal/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      navigate('/journals');
    } catch {
      setShowConfirm(false);
      setError('Failed to delete journal.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePrivacyChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newPrivacy = (e.target.value as string).trim() as 'private' | 'friends' | 'public';
    const prevPrivacy = privacy;
    setPrivacy(newPrivacy);
    setError(null);
    try {
      const token = localStorage.getItem('papup_token');
      await axios.put(`${API_BASE_URL}/api/journal/${id}`, { privacy: newPrivacy }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setJournal(journal => journal ? { ...journal, privacy: newPrivacy } : journal);
    } catch {
      setPrivacy(prevPrivacy); // revert on error
      setError('Failed to update privacy.');
    }
  };

  const handleEdit = () => navigate(`/journal/${id}/edit`);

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

  // Custom Markdown renderer with Gen Z highlights
  const JournalMarkdown = ({ children }: { children: string }) => (
    <div className="prose max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: (props) => <h1 className="text-pink-600" {...props} />,
          h2: (props) => <h2 className="text-pink-600" {...props} />,
          h3: (props) => <h3 className="text-pink-600" {...props} />,
          em: (props) => <em className="text-blue-600 not-italic" {...props} />,
          strong: (props) => <strong className="text-indigo-700" {...props} />,
          blockquote: (props) => (
            <blockquote className="border-l-4 border-purple-400 pl-4 italic bg-purple-50 py-2" {...props} />
          ),
        }}
        children={
          children
            .replace(/==(.+?)==/g, '<mark>$1</mark>')
            .replace(/::green::(.*?)::/g, '<span class="bg-green-200 text-green-800 px-1 rounded">$1</span>')
        }
      />
    </div>
  );

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="flex-1 min-h-0 flex flex-col p-6 md:p-10 space-y-8 overflow-y-auto">
        <div className="bg-white/80 backdrop-blur-md rounded-3xl shadow-2xl border border-white/30 max-w-2xl mx-auto p-8 relative overflow-hidden">

          {/* Decorative background blobs */}
          <div className="absolute -top-8 -left-8 w-44 h-44 rounded-full bg-gradient-to-tr from-blue-400/20 to-purple-400/10 blur-2xl z-0" />
          <div className="absolute -bottom-10 -right-12 w-52 h-52 rounded-full bg-gradient-to-br from-emerald-300/30 to-indigo-400/20 blur-2xl z-0" />

          <div className="relative z-10">

            {/* Error Message */}
            {error && (
              <div className="mb-4 text-center text-red-500 bg-red-100 border border-red-2 00 rounded-lg px-4 py-2">
                {error}
              </div>
            )}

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
              <h3 className="text-lg sm:text-xl font-normal text-center bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent shadow-md">
                {(journal.title || '').trim().replace(/\s+/g, ' ')}
              </h3>
              <div className="mt-2 w-24 h-1 rounded-full bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400" />
            </div>

            {/* TAGS */}
            {journal.tags && journal.tags.length > 0 && (
              <div className="mb-6 flex flex-wrap justify-center gap-2">
                {journal.tags.map((tag, i) => (
                  <span key={i} className="px-3 py-1 bg-blue-100 text-blue-600 text-sm font-normal rounded-full">
                    #{(tag || '').trim().replace(/\s+/g, ' ')}
                  </span>
                ))}
              </div>
            )}

            {/* PRIVACY CONTROL */}
            <div className="mb-8 flex items-center justify-center">
              <div className="w-full max-w-md bg-slate-50/70 border border-slate-200 rounded-xl p-3 shadow-inner flex items-center justify-between">
                <div>
                  <label htmlFor="privacy-select" className="font-medium text-slate-700 block">
                    Privacy
                  </label>
                  <div className="text-xs text-slate-500">Who can see this journal?</div>
                </div>
                <select
                  id="privacy-select"
                  value={privacy}
                  onChange={handlePrivacyChange}
                  className="px-4 py-2 bg-white/80 backdrop-blur border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-400/20 focus:border-blue-400 transition-all duration-200"
                  aria-label="Select journal privacy"
                >
                  <option value="private">🔒 Private</option>
                  <option value="friends">👥 Friends Only</option>
                  <option value="public">🌍 Public</option>
                </select>
              </div>
            </div>

            {/* CONTENT */}
            <div className="mb-10 prose max-w-none min-h-[120px] text-center">
              <JournalMarkdown>
                {(journal.content || '').trim()}
              </JournalMarkdown>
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
                onClick={openDeleteModal}
                className="flex-1 px-6 py-3 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-xl transition-all duration-200 shadow-lg"
              >
                🗑️ Delete Entry
              </button>
            </div>

          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          {/* Overlay */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowConfirm(false)}
          />
          {/* Dialog */}
          <div className="relative z-10 w-full max-w-md mx-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-white/30 overflow-hidden">
              <div className="p-6">
                <div className="flex items-center space-x-3 mb-3">
                  <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                    <span className="text-red-600 text-xl">⚠️</span>
                  </div>
                  <h3 id="delete-modal-title" className="text-lg font-semibold text-slate-800">
                    Delete this journal?
                  </h3>
                </div>
                <p className="text-slate-600">
                  This action is permanent. You can’t undo this.
                </p>
              </div>
              <div className="bg-slate-50 px-6 py-4 flex items-center justify-end gap-3">
                <button
                  ref={cancelBtnRef}
                  onClick={() => setShowConfirm(false)}
                  disabled={isDeleting}
                  className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={isDeleting}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {isDeleting ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default JournalDetailPage;
