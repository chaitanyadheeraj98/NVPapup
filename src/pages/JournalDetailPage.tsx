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
  privacy: 'private' | 'friends' | 'public'; // Add this line
}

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
        setPrivacy(res.data.data.journal.privacy || 'private'); // Set privacy from backend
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
    } catch {
      alert('Failed to update privacy.');
    }
  };

  if (loading) return <div>Loading...</div>;
  if (!journal) return <div>Journal not found.</div>;

  const handleLogout = () => {
    localStorage.removeItem('papup_token');
    navigate('/login');
  };

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="p-8">
        <h2 className="text-2xl font-bold mb-2">{journal.title}</h2>
        <div className="mb-2">{new Date(journal.date).toLocaleString()}</div>
        <div className="mb-2">Mood: {journal.mood}</div>
        <div className="mb-2">Tags: {journal.tags.join(', ')}</div>
        <div className="mb-2">
          {/* Privacy */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-slate-700">Privacy</h3>
              <p className="text-sm text-slate-500">Journal visibility settings</p>
            </div>
            <select
              value={privacy}
              onChange={handlePrivacyChange}
              className="px-4 py-2 bg-white/70 backdrop-blur-sm border border-white/30 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all duration-200"
            >
              <option value="private">Private</option>
              <option value="friends">Friends Only</option>
              <option value="public">Public</option>
            </select>
          </div>
        </div>
        <p className="mb-4">{journal.content}</p>
        <button onClick={handleEdit} className="mr-4 px-4 py-2 bg-blue-500 text-white rounded">Edit</button>
        <button onClick={handleDelete} className="px-4 py-2 bg-red-500 text-white rounded">Delete</button>
      </div>
    </DashboardLayout>
  );
};

export default JournalDetailPage;