import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { API_BASE_URL } from '../config';

const EditJournalPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchJournal = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/journal/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setTitle(res.data.data.journal.title);
        setContent(res.data.data.journal.content);
      } catch {
        alert('Failed to fetch journal.');
      } finally {
        setLoading(false);
      }
    };

    fetchJournal();
  }, [id]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    // Sanitize title and content before sending to backend
    const sanitizedTitle = title.trim().replace(/\s+/g, ' ');
    const sanitizedContent = content.trim();
    try {
      const token = localStorage.getItem('papup_token');
      await axios.put(
        `${API_BASE_URL}/api/journal/${id}`,
        { title: sanitizedTitle, content: sanitizedContent },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      navigate(`/journal/${id}`);
    } catch {
      alert('Failed to update journal.');
    }
  };

  if (loading) {
    return (
      <DashboardLayout onLogout={() => {}}>
        <div className="flex justify-center items-center h-full min-h-[300px]">
          <span className="text-lg text-slate-500 animate-pulse">
            Loading your journal...
          </span>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout onLogout={() => {}}>
      <div className="flex-1 min-h-0 flex flex-col p-6 md:p-10 space-y-8 overflow-y-auto">
        <form
          onSubmit={handleUpdate}
          className="bg-white/80 backdrop-blur-md rounded-3xl shadow-2xl border border-white/30 max-w-3xl w-full mx-auto p-6 sm:p-10 md:p-12 relative overflow-hidden"
        >
          {/* Decorative gradients */}
          <div className="absolute -top-8 -left-8 w-44 h-44 rounded-full bg-gradient-to-tr from-blue-400/20 to-purple-400/10 blur-2xl z-0" />
          <div className="absolute -bottom-10 -right-12 w-52 h-52 rounded-full bg-gradient-to-br from-emerald-300/30 to-indigo-400/20 blur-2xl z-0" />

          <div className="relative z-10">
            {/* Headline */}
            <div className="flex flex-col items-center w-full mb-8">
              <span className="text-3xl mb-1">📝</span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-center bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent shadow-md">
                Edit Your Journal
              </h2>
              <div className="mt-2 w-24 h-1 rounded-full bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400" />
              <div className="mt-2 text-slate-400 text-sm">
                Rewrite, reflect, and make it yours.
              </div>
            </div>

            {/* Title */}
            <div className="mb-6">
              <label
                className="block mb-1 text-slate-700 font-medium"
                htmlFor="title"
              >
                Title
              </label>
              <input
                id="editJournalTitle"
                name="title"
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="block w-full px-4 py-4 rounded-xl bg-white/70 border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-blue-500 text-lg shadow transition-all duration-200"
                placeholder="Your journal title"
                required
              />
            </div>

            {/* Content */}
            <div className="mb-8">
              <label
                className="block mb-1 text-slate-700 font-medium"
                htmlFor="content"
              >
                Content
              </label>
              <textarea
                id="editJournalContent"
                name="content"
                value={content}
                onChange={e => setContent(e.target.value)}
                className="block w-full px-4 py-4 rounded-xl bg-white/70 border border-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-purple-500 text-lg shadow transition-all duration-200 min-h-[200px]"
                placeholder="Start writing your story..."
                rows={10}
                required
              />
            </div>

            {/* Update Button */}
            <div className="flex justify-center">
              <button
                type="submit"
                className="px-8 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white text-lg font-semibold rounded-xl shadow-lg transition-all duration-200 transform hover:scale-105"
              >
                Update Journal
              </button>
            </div>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
};

export default EditJournalPage;
