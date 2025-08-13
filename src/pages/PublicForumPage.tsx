import React, { useEffect, useState } from 'react';
import DashboardLayout from '../components/DashboardLayout';

// Use the same API_BASE_URL as in DashboardLayout
const API_BASE_URL = (import.meta as ImportMeta).env.VITE_API_BASE_URL || 'http://localhost:5001';

interface Poll {
  id: string;
  question: string;
  options: string[];
  votes: number[];
  expiresAt: string;
}

const PublicForumPage: React.FC = () => {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [votedMap, setVotedMap] = useState<Record<string, boolean>>({}); // pollId -> voted?

  // Fetch polls on mount
  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/public-poll?page=1&limit=20&status=active`);
        const data = await res.json();
        // FIX: Use the correct key from backend response
        setPolls(Array.isArray(data?.polls) ? data.polls : []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  // Voting handler
  const handleVote = async (pollId: string, optionIndex: number) => {
    const token = localStorage.getItem('papup_token');
    if (!token) {
      window.location.href = `/login?next=/public-forum`;
      return;
    }
    const res = await fetch(`${API_BASE_URL}/api/public-poll/${pollId}/vote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ optionIndex }),
    });
    if (res.ok) {
      const { poll } = await res.json();
      setPolls(prev => prev.map(p => (p.id === poll.id ? poll : p)));
      setVotedMap(prev => ({ ...prev, [pollId]: true }));
    } else {
      const err = await res.json().catch(() => ({}));
      alert(err.error || 'Failed to vote.');
    }
  };

  return (
    <DashboardLayout onLogout={() => {}}>
      {loading ? (
        <div className="text-center mt-10">Loading polls...</div>
      ) : polls.length === 0 ? (
        <div className="text-center mt-10">No public polls found.</div>
      ) : (
        <div className="max-w-2xl mx-auto mt-8 space-y-6">
          {polls.map(poll => (
            <div key={poll.id} className="bg-white rounded-2xl shadow-xl p-8">
              <h2 className="text-2xl font-bold mb-2">Public Poll</h2>
              <div className="text-lg font-semibold mb-4">{poll.question}</div>
              <ul>
                {poll.options.map((opt, idx) => (
                  <li key={idx} className="mb-2">
                    <button
                      className="w-full text-left px-4 py-2 bg-slate-100 rounded-lg hover:bg-blue-100 transition"
                      onClick={() => handleVote(poll.id, idx)}
                      disabled={votedMap[poll.id]}
                    >
                      {opt} {typeof poll.votes[idx] === 'number' ? `(${poll.votes[idx]})` : ''}
                    </button>
                  </li>
                ))}
              </ul>
              {votedMap[poll.id] && <div className="text-green-600 mt-2">You voted!</div>}
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
};

export default PublicForumPage;