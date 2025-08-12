import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { API_BASE_URL } from '../config';

interface PapUser {
  id: string;
  name: string;
  avatar: string;
  bio: string;
  interests: string[];
  recentMoods: ('happy' | 'sad' | 'neutral' | 'excited' | 'anxious')[];
  journalCount: number;
  matchPercentage: number;
  isOnline: boolean;
  location: string;
  joinedDate: string;
  mutualInterests: string[];
}

const FILTER_OPTIONS = [
  { key: 'all', label: 'All' },
  { key: 'high-match', label: 'High Match' },
  { key: 'online', label: 'Online' },
  { key: 'new', label: 'New' }
] as const;

type FilterKey = typeof FILTER_OPTIONS[number]['key'];

const PapsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<FilterKey>('all');
  const [papSuggestions, setPapSuggestions] = useState<PapUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 10; // Number of paps per page

  useEffect(() => {
    const fetchMatches = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/matchmaking`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        // Only keep users with a matchPercentage > 0
        setPapSuggestions(res.data.matches.filter((p: PapUser) => p.matchPercentage > 0));
      } catch (error) {
        console.error('Failed to fetch matches:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchMatches();
  }, []);

  const handleLogout = () => navigate('/login');

  const handleConnectWithPap = (papId: string) => {
    // Navigate to chat messenger page for this pap
    navigate(`/chat/${papId}`);
  };

  const handleViewProfile = (papId: string) => {
    navigate(`/pap/${papId}`);
  };

  const getMoodEmoji = (mood: string) => {
    const moodMap = {
      happy: '😊',
      sad: '😢',
      neutral: '😐',
      excited: '🤩',
      anxious: '😰'
    };
    return moodMap[mood as keyof typeof moodMap] || '😐';
  };

  const getMatchColor = (percentage: number) => {
    if (percentage >= 90) return 'from-emerald-400 to-emerald-600';
    if (percentage >= 80) return 'from-blue-400 to-blue-600';
    if (percentage >= 70) return 'from-yellow-400 to-yellow-600';
    return 'from-gray-400 to-gray-600';
  };

  const filteredPaps = papSuggestions.filter(pap => {
    // Sanitize searchTerm: trim and normalize whitespace
    const sanitizedSearchTerm = searchTerm.trim().replace(/\s+/g, ' ').toLowerCase();
    const matchesSearch = pap.name.toLowerCase().includes(sanitizedSearchTerm) ||
      pap.bio.toLowerCase().includes(sanitizedSearchTerm) ||
      pap.interests.some(interest => interest.toLowerCase().includes(sanitizedSearchTerm));
    
    switch (selectedFilter) {
      case 'high-match':
        return matchesSearch && pap.matchPercentage >= 85;
      case 'online':
        return matchesSearch && pap.isOnline;
      case 'new':
        return matchesSearch && new Date(pap.joinedDate) > new Date('2024-05-01');
      default:
        return matchesSearch;
    }
  });

  const paginatedPaps = filteredPaps.slice((page - 1) * pageSize, page * pageSize);

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col p-8 space-y-6 overflow-y-auto">
          {/* Header Section */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  Find Your Paps
                </h1>
                <p className="text-slate-600 mt-2">Connect with like-minded journalers who share your mindset and interests</p>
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

            {/* Stats */}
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
                    ? Math.round(papSuggestions.reduce((acc, p) => acc + p.matchPercentage, 0) / papSuggestions.length)
                    : 0
                  }%
                </div>
                <div className="text-sm text-slate-500">Avg Match</div>
              </div>
            </div>
          </div>

          {/* Filters Section */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-6">
            <div className="flex flex-col lg:flex-row gap-4">
              {/* Search */}
              <div className="flex-1">
                <div className="relative">
                  <label htmlFor="searchPaps" className="sr-only">Search paps</label>
                  <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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

              {/* Filter Buttons */}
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
              </div>
            </div>
          </div>

          {/* Paps Grid */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* Placeholder card for demo */}
            <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-6 hover:shadow-3xl hover:scale-105 transition-all duration-300 group">
              {/* Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center space-x-4">
                  <div className="relative">
                    <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-2xl border-4 border-white/30">
                      {/* Fake avatar emoji */}
                      🦄
                    </div>
                    <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-green-500 rounded-full border-2 border-white animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-800">Alex Demo</h3>
                    <p className="text-sm text-slate-500">Wonderland</p>
                    <div className="flex items-center space-x-1 mt-1">
                      <span className="text-sm">😊</span>
                      <span className="text-sm">🤩</span>
                      <span className="text-sm">😐</span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 text-white text-sm font-bold">
                    92% match
                  </div>
                </div>
              </div>
              {/* Bio */}
              <p className="text-slate-600 mb-4 line-clamp-2">
                Adventurer, dreamer, and passionate journaler. Loves hiking, coding, and discovering new coffee shops.
              </p>
              {/* Mutual Interests */}
              <div className="mb-4">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Mutual Interests</p>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 text-blue-700 text-xs font-medium rounded-full">
                    Hiking
                  </span>
                  <span className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 text-blue-700 text-xs font-medium rounded-full">
                    Coding
                  </span>
                  <span className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 text-blue-700 text-xs font-medium rounded-full">
                    Coffee
                  </span>
                </div>
              </div>
              {/* Stats */}
              <div className="flex items-center justify-between text-sm text-slate-500 mb-4">
                <span>27 journal entries</span>
                <span>Joined Jun 2024</span>
              </div>
              {/* Actions */}
              <div className="flex gap-3">
                <button
                  className="flex-1 px-4 py-2 bg-white/70 hover:bg-white/90 text-slate-700 font-medium rounded-xl transition-all duration-200 border border-white/30"
                  disabled
                  aria-label="View profile (demo)"
                >
                  View Profile
                </button>
                <button
                  onClick={() => handleConnectWithPap('demo')}
                  className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-xl transition-all duration-200 transform hover:scale-105"
                  aria-label="Connect with demo user"
                >
                  Connect
                </button>
              </div>
            </div>
            {loading ? (
              <div className="col-span-2 text-center text-lg text-slate-500 py-12">Loading...</div>
            ) : paginatedPaps.length > 0 ? (
              paginatedPaps.map((pap) => {
                // Sanitize user-generated content before rendering
                const safeName = pap.name.trim().replace(/\s+/g, ' ');
                const safeBio = pap.bio.trim().replace(/\s+/g, ' ');
                const safeLocation = pap.location.trim().replace(/\s+/g, ' ');
                const safeMutualInterests = pap.mutualInterests.map(i => i.trim().replace(/\s+/g, ' '));
                return (
                  <div
                    key={pap.id}
                    className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-6 hover:shadow-3xl hover:scale-105 transition-all duration-300 group"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center space-x-4">
                        <div className="relative">
                          <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-2xl border-4 border-white/30">
                            {pap.avatar}
                          </div>
                          {pap.isOnline && (
                            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-green-500 rounded-full border-2 border-white animate-pulse" />
                          )}
                        </div>
                        <div>
                          <h3 className="text-xl font-bold text-slate-800">{safeName}</h3>
                          <p className="text-sm text-slate-500">{safeLocation}</p>
                          <div className="flex items-center space-x-1 mt-1">
                            {pap.recentMoods.slice(0, 3).map((mood, index) => (
                              <span key={index} className="text-sm">{getMoodEmoji(mood)}</span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r ${getMatchColor(pap.matchPercentage)} text-white text-sm font-bold`}>
                          {pap.matchPercentage}% match
                        </div>
                      </div>
                    </div>

                    {/* Bio */}
                    <p className="text-slate-600 mb-4 line-clamp-2">{safeBio}</p>

                    {/* Mutual Interests */}
                    <div className="mb-4">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Mutual Interests</p>
                      <div className="flex flex-wrap gap-2">
                        {safeMutualInterests.map((interest, index) => (
                          <span
                            key={index}
                            className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 text-blue-700 text-xs font-medium rounded-full"
                          >
                            {interest}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="flex items-center justify-between text-sm text-slate-500 mb-4">
                      <span>{pap.journalCount} journal entries</span>
                      <span>Joined {new Date(pap.joinedDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-3">
                      <button
                      onClick={() => handleViewProfile(pap.id)}
                      className="flex-1 px-4 py-2 bg-white/70 hover:bg-white/90 text-slate-700 font-medium rounded-xl transition-all duration-200 border border-white/30"
                      aria-label={`View profile of ${safeName}`}
                      >
                        View Profile
                      </button>
                      <button
                      onClick={() => handleConnectWithPap(pap.id)}
                      className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-xl transition-all duration-200 transform hover:scale-105"
                      aria-label={`Connect with ${safeName}`}
                      >
                        Connect
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="col-span-2 bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-12 text-center">
                <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full mx-auto mb-6 flex items-center justify-center">
                  <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-slate-800 mb-3">No paps found</h3>
                <p className="text-slate-600 mb-6">Try adjusting your search or filters to find more journaling companions.</p>
              </div>
            )}
          </div>
          {/* Pagination Controls */}
          <div className="flex justify-center mt-4">
            <button
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
              className="px-4 py-2 bg-white/70 hover:bg-white/90 text-slate-700 font-medium rounded-xl transition-all duration-200 border border-white/30"
            >
              Previous
            </button>
            <span className="mx-2 text-slate-600">Page {page}</span>
            <button
              disabled={page * pageSize >= filteredPaps.length}
              onClick={() => setPage(page + 1)}
              className="px-4 py-2 bg-white/70 hover:bg-white/90 text-slate-700 font-medium rounded-xl transition-all duration-200 border border-white/30"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default PapsPage;