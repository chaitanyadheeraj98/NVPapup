import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';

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
        const res = await axios.get(`http://localhost:5001/api/journal/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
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
    try {
      const token = localStorage.getItem('papup_token');
      await axios.put(`http://localhost:5001/api/journal/${id}`, {
        title,
        content
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      navigate(`/journal/${id}`);
    } catch {
      alert('Failed to update journal.');
    }
  };

  if (loading) return <DashboardLayout onLogout={() => { /* TODO: implement logout logic */ }}><div>Loading...</div></DashboardLayout>;

  return (
    <DashboardLayout onLogout={() => { /* TODO: implement logout logic */ }}>
      <form onSubmit={handleUpdate} className="p-8">
        <h2 className="text-2xl font-bold mb-4">Edit Journal</h2>
        <input
          type="text"
          value={title}
          onChange={e => setTitle(e.target.value)}
          className="block mb-4 p-2 border rounded w-full"
          placeholder="Title"
          required
        />
        <textarea
          value={content}
          onChange={e => setContent(e.target.value)}
          className="block mb-4 p-2 border rounded w-full"
          placeholder="Content"
          rows={8}
          required
        />
        <button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded">Update Journal</button>
      </form>
    </DashboardLayout>
  );
};

export default EditJournalPage;