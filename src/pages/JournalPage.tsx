import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import axios from 'axios';
import { API_BASE_URL } from '../config';

interface JournalEntry {
  _id: string;
  title: string;
  content: string;
  date: string;
  mood: 'happy' | 'sad' | 'neutral' | 'excited' | 'anxious';
  tags: string[];
}

interface JournalStats {
  totalEntries: number;
  dayStreak: number;
  totalWords: number;
  avgMood: number;
}

const JournalPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMood, setSelectedMood] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date' | 'mood' | 'title'>('date');
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Synced stats state
  const [stats, setStats] = useState<JournalStats>({
    totalEntries: 0,
    dayStreak: 0,
    totalWords: 0,
    avgMood: 0,
  });

  useEffect(() => {
    const fetchJournalsAndStats = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('papup_token');
        const response = await axios.get(
          `${API_BASE_URL}/api/journal?page=1&limit=100`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} }
        );
        const entries = response.data.data?.journals || [];
        setJournalEntries(entries);

        const statsRes = await axios.get(`${API_BASE_URL}/api/journal/stats`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (statsRes.data?.success && statsRes.data?.data) {
          setStats(statsRes.data.data);
        }
      } catch (error) {
        console.error(error);
        alert('Failed to fetch journals or stats.');
      } finally {
        setLoading(false);
      }
    };

    fetchJournalsAndStats();
    const bcAvailable = typeof BroadcastChannel !== 'undefined';
    const channel = bcAvailable ? new BroadcastChannel('papup-journal') : null;

    const refresh = () => fetchJournalsAndStats();

    // same-channel event
    window.addEventListener('journalUpdated', refresh);

    // cross-tab localStorage
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'papup_journal_update') refresh();
    };
    window.addEventListener('storage', handleStorage);

    // visibility change
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (channel) channel.addEventListener('message', refresh);

    return () => {
      window.removeEventListener('journalUpdated', refresh);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (channel) channel.close();
    };
  }, []);

  const handleLogout = () => navigate('/login');
  const handleNewEntry = () => navigate('/dashboard');
  const handleEntryClick = (entryId: string) => navigate(`/journal/${entryId}`);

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

  const getMoodColor = (mood: string) => {
    const colorMap = {
      happy: 'from-yellow-400 to-orange-500',
      sad: 'from-blue-400 to-blue-600',
      neutral: 'from-gray-400 to-gray-600',
      excited: 'from-purple-400 to-pink-500',
      anxious: 'from-red-400 to-red-600'
    };
    return colorMap[mood as keyof typeof colorMap] || 'from-gray-400 to-gray-600';
  };

  const filteredEntries = journalEntries.filter(entry => {
    const sanitizedSearch = searchTerm.trim().toLowerCase();
    const matchesSearch = entry.title.toLowerCase().includes(sanitizedSearch) ||
      entry.content.toLowerCase().includes(sanitizedSearch) ||
      entry.tags.some(tag => tag.toLowerCase().includes(sanitizedSearch));
    const matchesMood = selectedMood === 'all' || entry.mood === selectedMood;
    return matchesSearch && matchesMood;
  });

  const sortedEntries = [...filteredEntries].sort((a, b) => {
    switch (sortBy) {
      case 'date':
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      case 'title':
        return a.title.localeCompare(b.title);
      case 'mood':
        return a.mood.localeCompare(b.mood);
      default:
        return 0;
    }
  });

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col p-8 space-y-6 overflow-y-auto">
          {/* Header Section */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  Your Journals
                </h1>
                <p className="text-slate-600 mt-2">Explore your journey through your personal reflections</p>
              </div>
              <button
                onClick={handleNewEntry}
                className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-xl transition-all duration-200 transform hover:scale-105 flex items-center space-x-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                <span>New Entry</span>
              </button>
            </div>

            {/* Synced Stats */}
            <div className="grid grid-cols-3 gap-6">
              <div className="text-center">
                <div className="text-3xl font-bold text-slate-800">{stats.totalEntries}</div>
                <div className="text-sm text-slate-500">Total Entries</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-slate-800">{stats.dayStreak}</div>
                <div className="text-sm text-slate-500">Day Streak</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-slate-800">{stats.totalWords.toLocaleString()}</div>
                <div className="text-sm text-slate-500">Total Words</div>
              </div>
            </div>
          </div>

          {/* Filters Section */}
          <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-6">
            <div className="flex flex-col lg:flex-row gap-4">
              {/* Search */}
              <div className="flex-1">
                <div className="relative">
                  <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    id="journalSearch"
                    name="search"
                    type="text"
                    placeholder="Search journals..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-white/70 backdrop-blur-sm border border-white/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200"
                  />
                </div>
              </div>

              {/* Mood Filter */}
              <div>
                <select
                  value={selectedMood}
                  onChange={(e) => setSelectedMood(e.target.value)}
                  className="px-4 py-3 bg-white/70 backdrop-blur-sm border border-white/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200"
                >
                  <option value="all">All Moods</option>
                  <option value="happy">😊 Happy</option>
                  <option value="sad">😢 Sad</option>
                  <option value="neutral">😐 Neutral</option>
                  <option value="excited">🤩 Excited</option>
                  <option value="anxious">😰 Anxious</option>
                </select>
              </div>

              {/* Sort */}
              <div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'date' | 'mood' | 'title')}
                  className="px-4 py-3 bg-white/70 backdrop-blur-sm border border-white/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200"
                >
                  <option value="date">Sort by Date</option>
                  <option value="title">Sort by Title</option>
                  <option value="mood">Sort by Mood</option>
                </select>
              </div>
            </div>
          </div>

          {/* Journal Entries */}
          <div className="grid gap-6">
            {loading ? (
              <div className="text-center text-lg">Loading...</div>
            ) : sortedEntries.length > 0 ? (
              sortedEntries.map((entry) => (
                <div
                  key={entry._id}
                  onClick={() => handleEntryClick(entry._id)}
                  className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-6 cursor-pointer hover:shadow-3xl hover:scale-105 transition-all duration-300 group"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <h3 className="text-xl font-bold text-slate-800 group-hover:text-blue-600 transition-colors mb-2">
                        {entry.title}
                      </h3>
                      <div className="flex items-center space-x-4 text-sm text-slate-500">
                        <span>{new Date(entry.date).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        })}</span>
                        <div className="flex items-center space-x-1">
                          <span className="text-lg">{getMoodEmoji(entry.mood)}</span>
                          <span className="capitalize">{entry.mood}</span>
                        </div>
                      </div>
                    </div>
                    <div className={`w-4 h-4 rounded-full bg-gradient-to-r ${getMoodColor(entry.mood)}`} />
                  </div>

                  <p className="text-slate-600 mb-4 line-clamp-3">
                    {entry.content}
                  </p>

                  <div className="flex items-center justify-between">
                    <div className="flex flex-wrap gap-2">
                      {entry.tags.map((tag, index) => (
                        <span
                          key={index}
                          className="px-3 py-1 bg-blue-100 text-blue-600 text-xs font-medium rounded-full"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <svg className="w-5 h-5 text-slate-400 group-hover:text-blue-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
              ))
            ) : (
              <div className="bg-gradient-to-br from-white/90 to-slate-50/90 backdrop-blur-lg rounded-3xl shadow-2xl border border-white/30 p-12 text-center">
                <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full mx-auto mb-6 flex items-center justify-center">
                  <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-slate-800 mb-3">No journals found</h3>
                <p className="text-slate-600 mb-6">Try adjusting your search terms or create your first journal entry.</p>
                <button
                  onClick={handleNewEntry}
                  className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-xl transition-all duration-200 transform hover:scale-105"
                >
                  Create Your First Entry
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default JournalPage;