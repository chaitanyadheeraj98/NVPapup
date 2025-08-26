import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { API_BASE_URL } from '../config';

interface PapUser {
  id: string;
  name: string;
  avatar?: string;
  bio?: string;
  interests: string[];
  mutualInterests?: string[];
  recentMoods: ('happy' | 'sad' | 'neutral' | 'excited' | 'anxious')[];
  journalCount: number;
  matchPercentage: number;
  isOnline: boolean;
  location?: string;
  joinedDate?: string;
}

const FILTER_OPTIONS = [
  { key: 'all', label: 'All' },
  { key: 'high-match', label: 'High Match' },
  { key: 'online', label: 'Online' },
  { key: 'new', label: 'New' }
] as const;

type FilterKey = typeof FILTER_OPTIONS[number]['key'];
const MAX_RENDER = 40;

const PapsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<FilterKey>('all');
  const [papSuggestions, setPapSuggestions] = useState<PapUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetched, setFetched] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);

  // NEW: modal state for confirmation instead of alert popup
  const [modalOpen, setModalOpen] = useState(false);
  const [modalPapName, setModalPapName] = useState<string | null>(null);

  const handleLogout = () => navigate('/login');
  const handleConnectWithPap = (papId: string) => navigate(`/chat/${papId}`);

  // when modal is open, prevent background scroll
  useEffect(() => {
    if (modalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [modalOpen]);

  // allow Esc to close modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalOpen) setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  const handleGetPaps = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('papup_token');
      const { data } = await axios.get(`${API_BASE_URL}/api/matchmaking?limit=50`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });

      const matches: PapUser[] = Array.isArray(data?.matches)
        ? data.matches
        : Array.isArray(data?.data?.paps)
        ? data.data.paps
        : Array.isArray(data)
        ? data
        : [];

      setPapSuggestions(matches);
      setFetched(true);
    } catch (e) {
      console.error('Failed to fetch matches:', e);
      setPapSuggestions([]);
      setFetched(true);
    } finally {
      setLoading(false);
    }
  };

  const handleAddPap = async (pap: PapUser) => {
    if (addingId) return;
    setAddingId(pap.id);
    try {
      const token = localStorage.getItem('papup_token');
      await axios.post(
        `${API_BASE_URL}/api/papslist`,
        {
          contactUserId: pap.id,
          name: pap.name,
          avatar: pap.avatar,
          bio: pap.bio,
          interests: pap.interests,
          mutualInterests: pap.mutualInterests ?? [],
          recentMoods: pap.recentMoods,
          journalCount: pap.journalCount,
          matchPercentage: pap.matchPercentage,
          isOnline: pap.isOnline,
          location: pap.location,
          joinedDate: pap.joinedDate,
        },
        { headers: token ? { Authorization: `Bearer ${token}` } : undefined }
      );

      // REPLACED alert with modal
      setModalPapName(pap.name);
      setModalOpen(true);
    } catch (err) {
      console.error('Failed to add pap', err);
      alert('Failed to add Pap.');
    } finally {
      setAddingId(null);
    }
  };

  const getMoodEmoji = (mood: string) => {
    const moodMap: Record<string, string> = {
      happy: '😊',
      sad: '😢',
      neutral: '😐',
      excited: '🤩',
      anxious: '😰'
    };
    return moodMap[mood] || '😐';
  };

  const getMatchColor = (percentage: number) => {
    if (percentage >= 90) return 'from-emerald-400 to-emerald-600';
    if (percentage >= 80) return 'from-blue-400 to-blue-600';
    if (percentage >= 70) return 'from-yellow-400 to-yellow-600';
    return 'from-gray-400 to-gray-600';
  };

  const defaultAvatarSrc = `${API_BASE_URL.replace(/\/$/, '')}/avatars/default.svg`;

  const filteredPaps = papSuggestions.filter(pap => {
    const term = searchTerm.trim().replace(/\s+/g, ' ').toLowerCase();
    const matchesSearch =
      pap.name.toLowerCase().includes(term) ||
      (pap.bio || '').toLowerCase().includes(term) ||
      pap.interests.some(i => i.toLowerCase().includes(term)) ||
      (pap.mutualInterests || []).some(i => i.toLowerCase().includes(term));

    switch (selectedFilter) {
      case 'high-match':
        return matchesSearch && pap.matchPercentage >= 85;
      case 'online':
        return matchesSearch && pap.isOnline;
      case 'new':
        return matchesSearch && pap.joinedDate && new Date(pap.joinedDate) > new Date('2024-05-01');
      default:
        return matchesSearch;
    }
  });

  const visiblePaps = filteredPaps.slice(0, MAX_RENDER);

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col p-8 space-y-6 overflow-y-auto">
          {/* Header + stats */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  Find Your Paps
                </h1>
                <p className="text-slate-600 mt-2">
                  Connect with like-minded journalers who share your mindset and interests
                </p>
              </div>
              <div className="text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-600 rounded-full flex items-center justify-center mx-auto mb-2">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <div className="text-sm text-slate-500">Community</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-6">
              <div className="text-center">
                <div className="text-3xl font-bold text-slate-800">{papSuggestions.length}</div>
                <div className="text-sm text-slate-500">Suggested Paps</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-slate-800">{papSuggestions.filter(p => p.isOnline).length}</div>
                <div className="text-sm text-slate-500">Online Now</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-slate-800">
                  {papSuggestions.length > 0
                    ? Math.round(
                        papSuggestions.reduce((acc, p) => acc + (p.matchPercentage || 0), 0) /
                          papSuggestions.length
                      )
                    : 0}
                  %
                </div>
                <div className="text-sm text-slate-500">Avg Match</div>
              </div>
            </div>
          </div>

          {/* Filters + Get Paps CTA */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-6">
            <div className="flex flex-col lg:flex-row gap-4 items-center justify-between">
              {/* Search */}
              <div className="flex-1 w-full">
                <div className="relative">
                  <label htmlFor="searchPaps" className="sr-only">Search paps</label>
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    id="searchPaps"
                    name="searchPaps"
                    type="text"
                    placeholder="Search paps by name, interests..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    aria-label="Search paps"
                    className="w-full pl-10 pr-4 py-3 bg-white/70 backdrop-blur-sm border border-white/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200"
                  />
                </div>
              </div>

              {/* Filter chips + CTA */}
              <div className="flex gap-2">
                {FILTER_OPTIONS.map(filter => (
                  <button
                    key={filter.key}
                    onClick={() => setSelectedFilter(filter.key)}
                    className={`px-4 py-2 rounded-xl font-medium transition-all duration-200 ${
                      selectedFilter === filter.key
                        ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg'
                        : 'bg-white/70 text-slate-600 hover:bg-white/90'
                    }`}
                  >
                    {filter.label}
                  </button>
                ))}

                <button
                  onClick={handleGetPaps}
                  disabled={loading}
                  className="px-4 py-2 rounded-xl font-medium bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-md hover:from-emerald-600 hover:to-emerald-700 transition-all duration-200 disabled:opacity-60"
                  aria-label="Get Paps"
                >
                  {loading ? 'Getting…' : 'Get Paps'}
                </button>
              </div>
            </div>
          </div>

          {/* Paps Grid */}
          <div className="grid md:grid-cols-2 gap-6">
            {!fetched && !loading && (
              <div className="col-span-2 text-center text-slate-600 bg-white/70 border border-white/30 p-8 rounded-2xl">
                Click <b>Get Paps</b> to fetch your matches.
              </div>
            )}

            {loading ? (
              <div className="col-span-2 text-center text-lg text-slate-500 py-12">Loading...</div>
            ) : visiblePaps.length > 0 ? (
              visiblePaps.map((pap) => {
                const safeName = (pap.name || '').trim().replace(/\s+/g, ' ');
                const safeBio = (pap.bio || '').trim().replace(/\s+/g, ' ');
                const safeLocation = (pap.location || '').toString().trim().replace(/\s+/g, ' ');
                const safeMutualInterests = (pap.mutualInterests || []).map((i: string) => i.trim().replace(/\s+/g, ' '));
                const matchPct = typeof pap.matchPercentage === 'number' ? pap.matchPercentage : 0;
                const joined = pap.joinedDate ? new Date(pap.joinedDate) : null;

                return (
                  <div
                    key={pap.id}
                    className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-6 hover:shadow-3xl hover:scale-105 transition-all duration-300 group"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center space-x-4">
                        <div className="relative">
                          <div className="w-16 h-16 rounded-full overflow-hidden bg-gradient-to-br from-blue-500 to-purple-600">
                            {pap.avatar && typeof pap.avatar === 'string' ? (
                              <img
                                src={pap.avatar}
                                alt={safeName}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                width={64}
                                height={64}
                                onError={(e) => {
                                  const img = e.currentTarget as HTMLImageElement;
                                  const alreadyFailed = img.dataset.failed === '1';
                                  if (alreadyFailed) return;
                                  img.dataset.failed = '1';
                                  img.src = defaultAvatarSrc;
                                }}
                              />
                            ) : (
                              <span className="text-2xl">{pap.avatar || '🦄'}</span>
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
                            {(pap.recentMoods || []).slice(0, 3).map((mood: string, index: number) => (
                              <span key={index} className="text-sm">{getMoodEmoji(mood)}</span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className={`inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r ${getMatchColor(matchPct)} text-white text-sm font-bold`}>
                          {matchPct}% match
                        </div>
                      </div>
                    </div>

                    <p className="text-slate-600 mb-4 line-clamp-2">{safeBio}</p>

                    <div className="mb-4">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Mutual Interests</p>
                      <div className="flex flex-wrap gap-2">
                        {safeMutualInterests.map((interest, index) => (
                          <span key={index} className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 text-blue-700 text-xs font-medium rounded-full">
                            {interest}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-sm text-slate-500 mb-4">
                      <span>{pap.journalCount ?? 0} journal entries</span>
                      <span>Joined {joined ? joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '—'}</span>
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={() => handleConnectWithPap(pap.id)}
                        className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-xl transition-all duration-200 transform hover:scale-105"
                        aria-label={`Connect with ${safeName}`}
                      >
                        Connect
                      </button>
                      <button
                        onClick={() => handleAddPap(pap)}
                        disabled={addingId === pap.id}
                        className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-xl transition disabled:opacity-60"
                        aria-label={`Add ${safeName} to your Paps List`}
                      >
                        {addingId === pap.id ? 'Adding…' : 'Add Pap'}
                      </button>
                    </div>
                  </div>
                );
              })
            ) : fetched ? (
              <div className="col-span-2 bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-12 text-center">
                <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full mx-auto mb-6 flex items-center justify-center">
                  <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-slate-800 mb-3">No paps found</h3>
                <p className="text-slate-600 mb-6">Try adjusting your search or filters.</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* CONFIRMATION MODAL - dims background and offers actions */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pap-added-title"
          className="fixed inset-0 z-50 flex items-center justify-center"
        >
          {/* overlay */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />

          {/* modal content */}
          <div className="relative bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6 z-10">
            <h2 id="pap-added-title" className="text-xl font-bold text-slate-900 dark:text-white mb-2">
              🎉 Added to your Paps List
            </h2>
            <p className="text-slate-600 dark:text-slate-300 mb-4">
              {modalPapName ? `${modalPapName} has been added to your Paps List.` : 'Pap added to your list.'}
            </p>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  setModalOpen(false);
                }}
                className="px-4 py-2 bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                onClick={() => {
                  setModalOpen(false);
                  navigate('/paps-list');
                }}
                className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-lg shadow"
              >
                View Paps List
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default PapsPage;
