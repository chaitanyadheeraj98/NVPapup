// src/pages/PapsListPage.tsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { API_BASE_URL } from '../config';

interface PapContact {
  _id: string;
  contactUserId: string;
  name: string;
  avatar?: string;
  bio?: string;
  mutualInterests?: string[];
  recentMoods?: string[];
  isOnline?: boolean;
  matchPercentage?: number;
  location?: string;
  joinedDate?: string;
  journalCount?: number;
}

const PapsListPage: React.FC = () => {
  const navigate = useNavigate();
  const [paps, setPaps] = useState<PapContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // modal state for removal confirmation
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmPapId, setConfirmPapId] = useState<string | null>(null);
  const [confirmPapName, setConfirmPapName] = useState<string | null>(null);

  const fetchPaps = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('papup_token');
      const res = await axios.get(`${API_BASE_URL}/api/papslist`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPaps(res.data?.data ?? []);
    } catch (err) {
      console.error('Failed to fetch paps list', err);
      alert('Failed to fetch Paps List.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPaps();
  }, []);

  // prevent background scroll when modal open
  useEffect(() => {
    if (confirmOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [confirmOpen]);

  // close on Esc
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && confirmOpen) setConfirmOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmOpen]);

  const openRemoveConfirm = (contactUserId: string, name?: string) => {
    setConfirmPapId(contactUserId);
    setConfirmPapName(name ?? null);
    setConfirmOpen(true);
  };

  const performRemove = async () => {
    if (!confirmPapId) return;
    setRemovingId(confirmPapId);
    try {
      const token = localStorage.getItem('papup_token');
      await axios.delete(`${API_BASE_URL}/api/papslist/${confirmPapId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPaps(prev => prev.filter(p => p.contactUserId !== confirmPapId));
      setConfirmOpen(false);
    } catch (err) {
      console.error('Failed to remove pap', err);
      alert('Failed to remove Pap.');
    } finally {
      setRemovingId(null);
      setConfirmPapId(null);
      setConfirmPapName(null);
    }
  };

  const handleLogout = () => navigate('/login');

  const getMoodEmoji = (mood: string) => {
    const map: Record<string, string> = {
      happy: '😊',
      sad: '😢',
      neutral: '😐',
      excited: '🤩',
      anxious: '😰',
    };
    return map[mood] || '😐';
  };

  const getMatchColor = (pct: number = 0) => {
    if (pct >= 90) return 'from-emerald-400 to-emerald-600';
    if (pct >= 80) return 'from-blue-400 to-blue-600';
    if (pct >= 70) return 'from-yellow-400 to-yellow-600';
    return 'from-gray-400 to-gray-600';
  };

  const defaultAvatarSrc = `${API_BASE_URL.replace(/\/$/, '')}/avatars/default.svg`;

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="flex-1 min-h-0 flex flex-col p-8 space-y-6 overflow-y-auto">
        {/* Header */}
        <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              Your Paps List
            </h1>
            <p className="text-slate-600 mt-2">Stay connected with the people you added</p>
          </div>
          <button
            onClick={() => navigate('/paps')}
            className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-xl shadow hover:from-emerald-600 hover:to-emerald-700 transition"
          >
            Browse Matches
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="text-center text-lg text-slate-500 py-12">Loading...</div>
        ) : paps.length === 0 ? (
          <div className="text-center py-12 text-slate-500 bg-white/70 border border-white/30 rounded-2xl">
            No saved paps yet. Add some from Matches.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            {paps.map(pap => {
              const safeName = pap.name?.trim() || 'Unknown';
              const safeBio = (pap.bio || '').trim();
              const safeLocation = (pap.location || '').trim();
              const matchPct = pap.matchPercentage ?? 0;
              const joined = pap.joinedDate ? new Date(pap.joinedDate) : null;
              const safeMutual = (pap.mutualInterests || []).map(s => s.trim()).filter(Boolean);

              return (
                <div
                  key={pap._id}
                  className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-6 hover:shadow-3xl hover:scale-105 transition-all duration-300"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center space-x-4">
                      <div className="relative">
                        <div className="w-16 h-16 rounded-full overflow-hidden bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white">
                          {pap.avatar ? (
                            <img
                              src={pap.avatar}
                              alt={safeName}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                // Prevent infinite onError -> src swap loops
                                if (img.dataset.failed === '1') return;
                                img.dataset.failed = '1';
                                img.onerror = null;                // stop further error handling
                                img.src = defaultAvatarSrc;        // swap to local/default avatar
                              }}
                            />
                          ) : (
                            <span className="text-2xl">🦄</span>
                          )}
                        </div>
                        {pap.isOnline && (
                          <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-green-500 rounded-full border-2 border-white animate-pulse" />
                        )}
                      </div>

                      <div className="ml-4 min-w-0">
                        <h3 className="text-xl font-bold text-slate-800 truncate">{safeName}</h3>
                        <p className="text-sm text-slate-500 truncate max-w-[220px]">{safeLocation}</p>
                        <div className="flex items-center space-x-1 mt-1">
                          {(pap.recentMoods || []).slice(0, 3).map((mood, i) => (
                            <span key={i}>{getMoodEmoji(mood)}</span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div
                        className={`inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r ${getMatchColor(
                          matchPct
                        )} text-white text-sm font-bold`}
                      >
                        {matchPct}% match
                      </div>
                    </div>
                  </div>

                  {/* Bio */}
                  {safeBio && <p className="text-slate-600 mb-4 line-clamp-2">{safeBio}</p>}

                  {/* MUTUAL Interests ONLY */}
                  {safeMutual.length > 0 && (
                    <div className="mb-4">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                        Mutual Interests
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {safeMutual.slice(0, 8).map((interest, i) => (
                          <span
                            key={`${interest}-${i}`}
                            className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 text-blue-700 text-xs font-medium rounded-full"
                          >
                            {interest}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Footer */}
                  <div className="flex items-center justify-between text-sm text-slate-500 mb-4">
                    <span>{pap.journalCount ?? 0} journal entries</span>
                    <span>
                      Joined{' '}
                      {joined
                        ? joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
                        : '—'}
                    </span>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={() => navigate(`/chat/${pap.contactUserId}`)}
                      className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-xl transition"
                    >
                      Message
                    </button>
                    <button
                      onClick={() => openRemoveConfirm(pap.contactUserId, pap.name)}
                      disabled={removingId === pap.contactUserId}
                      className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl transition disabled:opacity-60"
                    >
                      {removingId === pap.contactUserId ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setConfirmOpen(false)}
            aria-hidden="true"
          />
          <div className="relative bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6 z-10">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
              Remove from Paps List
            </h2>
            <p className="text-slate-600 dark:text-slate-300 mb-4">
              {confirmPapName
                ? `Are you sure you want to remove ${confirmPapName} from your Paps List?`
                : 'Are you sure you want to remove this Pap from your list?'}
            </p>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={performRemove}
                disabled={!!removingId}
                className="px-4 py-2 bg-red-600 text-white rounded-lg shadow disabled:opacity-60"
              >
                {removingId ? 'Removing…' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default PapsListPage;
