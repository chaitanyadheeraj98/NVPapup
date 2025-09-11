import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './Sidebar';
import NotificationBar from './NotificationBar';
import { io as socketIOClient, Socket } from 'socket.io-client';
import type { Notification } from '../types/Notification';

interface DashboardLayoutProps {
  children: React.ReactNode;
  onLogout: () => void;
}

// For Vite projects, use import.meta.env; for Create React App, use process.env
const API_BASE_URL = (import.meta as ImportMeta).env.VITE_API_BASE_URL || 'http://localhost:5001';

// Utility to extract userId from JWT
function extractUserIdFromToken(token: string | null): string {
  if (!token) return '';
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.userId;
  } catch {
    return '';
  }
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children, onLogout }) => {
  const [showPollModal, setShowPollModal] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('papup_token');
    const userId = extractUserIdFromToken(token);

    if (!userId) return;

    socketRef.current = socketIOClient(API_BASE_URL, {
      auth: { token },
      transports: ['websocket'],
      withCredentials: true,
    });

    socketRef.current.on('connect', () => {
      socketRef.current?.emit('joinRoom', userId);
    });

    socketRef.current.on('voteNotification', (data: { message: string; time: string; pollId: string; totalVotes?: number }) => {
      setNotifications(prev => [
        {
          id: Date.now(),
          avatar: undefined,
          message: data.message,
          time: data.time,
          totalVotes: data.totalVotes,
        },
        ...prev,
      ]);
    });

    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  const handleOptionChange = (idx: number, value: string) => {
    const newOptions = [...options];
    newOptions[idx] = value;
    setOptions(newOptions);
  };

  const addOption = () => {
    if (options.length < 6) setOptions([...options, '']);
  };

  const removeOption = (idx: number) => {
    if (options.length > 2) setOptions(options.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedOptions = options.map(opt => opt.trim()).filter(opt => opt);
    if (!question.trim() || trimmedOptions.length < 2) {
      setError('Please enter a question and at least 2 options.');
      return;
    }
    const token = localStorage.getItem('papup_token');
    const res = await fetch(`${API_BASE_URL}/api/public-poll`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ question, options: trimmedOptions }),
    });

    if (!res.ok) {
      const msg = await res.text();
      setError(msg || 'Failed to create poll.');
      return;
    }

    setShowPollModal(false);
    setQuestion('');
    setOptions(['', '']);
    window.location.href = '/public-forum';
  };

  const handleDismissNotification = (id: number) => {
    setNotifications(notifications => notifications.filter(n => n.id !== id));
  };

  return (
    <div className="flex min-h-screen">
      {/* Sidebar stays fixed */}
      <Sidebar onLogout={onLogout} />

      {/* Main content wrapper */}
      <div className="ml-64 w-full relative bg-white">
        {/* Notification Bell in top right */}
        <div className="absolute top-4 right-8 z-30">
          <NotificationBar
            notifications={notifications}
            onDismiss={handleDismissNotification}
          />
        </div>

        {/* Background Layer */}
        <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent pointer-events-none z-0" />
        <div className="absolute inset-0 opacity-30 pointer-events-none z-0">
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.15) 1px, transparent 0)`,
              backgroundSize: '20px 20px',
            }}
          />
        </div>

        {/* Foreground content */}
        <div className="relative z-10 flex flex-col min-h-screen px-6 py-6">
          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto">
            {children}
          </div>
        </div>

        {/* Floating Button */}
        <button
          className="fixed bottom-8 right-8 w-14 h-14 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-full shadow-xl hover:shadow-2xl transition-all duration-300 transform hover:scale-110 z-20"
          aria-label="Create Public Poll"
          onClick={() => setShowPollModal(true)}
        >
          <svg className="w-6 h-6 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
        </button>

        {/* Poll Modal */}
        {showPollModal && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md relative">
              <button
                className="absolute top-3 right-3 text-slate-400 hover:text-slate-700 text-2xl"
                onClick={() => setShowPollModal(false)}
                aria-label="Close"
              >
                &times;
              </button>
              <h2 className="text-xl font-bold mb-4">Create Public Poll</h2>
              <form onSubmit={handleSubmit}>
                <input
                  className="w-full border rounded-lg px-3 py-2 mb-4"
                  placeholder="Enter your question"
                  value={question}
                  onChange={e => setQuestion(e.target.value)}
                  required
                />
                {options.map((opt, idx) => (
                  <div key={idx} className="flex items-center mb-2">
                    <input
                      className="flex-1 border rounded-lg px-3 py-2"
                      placeholder={`Option ${idx + 1}`}
                      value={opt}
                      onChange={e => handleOptionChange(idx, e.target.value)}
                      required
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        className="ml-2 text-red-500 hover:text-red-700"
                        onClick={() => removeOption(idx)}
                        aria-label="Remove option"
                      >
                        &minus;
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex justify-between mb-4">
                  <button
                    type="button"
                    className="text-blue-600 hover:underline"
                    onClick={addOption}
                    disabled={options.length >= 6}
                  >
                    + Add Option
                  </button>
                  <span className="text-xs text-slate-500">{options.length} / 6 options</span>
                </div>
                {error && <div className="text-red-500 mb-2">{error}</div>}
                <button
                  type="submit"
                  className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white py-2 rounded-lg font-semibold hover:from-blue-700 hover:to-purple-700 transition-all"
                >
                  Submit Poll
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardLayout;