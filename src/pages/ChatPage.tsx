import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { API_BASE_URL } from '../config';

const SOCKET_URL = API_BASE_URL; // Use the same base for socket

const ChatPage: React.FC = () => {
  const { papId } = useParams<{ papId: string }>();
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<{ sender: string; text: string; timestamp?: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  // Fetch chat history from backend when page loads or papId changes
  useEffect(() => {
    const fetchMessages = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('papup_token');
        const res = await axios.get(`${API_BASE_URL}/api/chat/${papId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setMessages(res.data.messages || []);
      } catch {
        // Optionally handle error
      } finally {
        setLoading(false);
      }
    };
    if (papId) fetchMessages();
  }, [papId]);

  // Setup socket.io connection and listeners
  useEffect(() => {
    const userId = localStorage.getItem('user_id') || 'me'; // Replace with your actual user id logic
    if (!papId) return;

    const chatKey = [userId, papId].sort().join('-');
    const socket = io(SOCKET_URL, {
      auth: {
        token: localStorage.getItem('papup_token')
      }
    });
    socketRef.current = socket;

    socket.emit('joinChat', chatKey);

    socket.on('newMessage', (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    return () => {
      socket.disconnect();
    };
  }, [papId]);

  // Send message to backend and emit via socket
  const handleSend = async () => {
    const sanitizedMessage = message.trim().replace(/\s+/g, ' ');
    if (!sanitizedMessage) return;
    const userId = localStorage.getItem('user_id') || 'me'; // Replace with your actual user id logic
    const chatKey = [userId, papId].sort().join('-');

    // Emit message via socket for real-time update
    socketRef.current?.emit('sendMessage', { chatKey, sender: userId, text: sanitizedMessage });

    // Optionally, also POST to backend for persistence (if not handled by socket event)
    try {
      const token = localStorage.getItem('papup_token');
      await axios.post(
        `${API_BASE_URL}/api/chat/${papId}`,
        { text: sanitizedMessage },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch {
      // Optionally handle error
    }

    setMessage('');
  };

  return (
    <DashboardLayout onLogout={() => { /* TODO: implement logout logic */ }}>
      <div className="flex flex-col h-screen bg-gradient-to-br from-slate-100 to-blue-50">
        {/* Header */}
        <div className="flex items-center justify-between p-4 bg-gradient-to-r from-blue-700 to-purple-700 text-white shadow-lg">
          <button
            onClick={() => navigate(-1)}
            className="text-lg font-bold hover:underline hover:text-purple-200 transition"
          >
            &larr; Back
          </button>
          <div className="font-bold text-xl tracking-wide">Chat with <span className="text-purple-200">{papId}</span></div>
          <div />
        </div>
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
          {loading ? (
            <div className="text-center text-slate-500">Loading...</div>
          ) : messages.length === 0 ? (
            <div className="text-center text-slate-400 italic">No messages yet. Start the conversation!</div>
          ) : (
            messages.map((msg, idx) => {
              const isMe = msg.sender === (localStorage.getItem('user_id') || 'me');
              const sanitizedText = (msg.text || '').trim().replace(/\s+/g, ' ');
              return (
                <div
                  key={idx}
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-lg px-4 py-3 rounded-2xl shadow-md ${
                      isMe
                        ? 'bg-blue-600 text-white ml-auto'
                        : 'bg-white text-slate-800 mr-auto border border-slate-200'
                    }`}
                  >
                    <div className="text-base">{sanitizedText}</div>
                    {msg.timestamp && (
                      <div className="text-xs text-slate-300 mt-1 text-right">
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
        {/* Input */}
        <div className="p-4 bg-white border-t flex items-center space-x-2 shadow-lg">
          <input
            type="text"
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder="Type your message..."
            className="flex-1 px-4 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-400 transition"
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            id="chat-input"
            name="chat-input"
            autoComplete="off"
          />
          <button
            onClick={handleSend}
            className="px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold shadow hover:scale-105 transition"
          >
            Send
          </button>
        </div>
      </div>
      {/* Custom scrollbar styling */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #a5b4fc;
          border-radius: 4px;
        }
      `}</style>
    </DashboardLayout>
  );
};

export default ChatPage;