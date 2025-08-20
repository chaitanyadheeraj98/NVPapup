import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { API_BASE_URL } from '../config';

// Minimal stable client-side uid (avoids uuid dependency)
const makeLocalId = () => `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

interface ApiMessage {
  _id: string;
  sender: string | number;
  text: string;
  timestamp?: string;
  createdAt?: string;
  clientTempId?: string;
}

interface ChatMessage {
  _id?: string;
  localId?: string; // temporary client id
  sender: string;
  text: string;
  timestamp?: string;
  status?: 'sending' | 'failed' | 'sent';
}

// Enhanced token retrieval with debug logging
const getStoredToken = (): string | null => {
  // Try multiple possible token storage locations
  const token = localStorage.getItem('papup_token') || 
               localStorage.getItem('token') || 
               null;
  
  // Debug output to help diagnose auth issues
  console.log('[ChatPage] Token retrieval attempt', {
    hasToken: Boolean(token),
    papupToken: Boolean(localStorage.getItem('papup_token')),
    token: Boolean(localStorage.getItem('token')),
    userId: localStorage.getItem('user_id'),
    allKeys: Object.keys(localStorage)
  });
  
  // If we found no token but have a user_id, force logout to get a fresh token
  if (!token && localStorage.getItem('user_id')) {
    console.warn('[ChatPage] Found user_id but no token - consider logging in again');
  }
  
  return token;
}

const ChatPage = () => {
  const { papId } = useParams<{ papId: string }>();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  // new: ref to the scrollable chat container to control scrolling precisely
  const containerRef = useRef<HTMLDivElement | null>(null);
  // new: ref to the input so we can restore focus and avoid focus-driven page jumps
  const inputRef = useRef<HTMLInputElement | null>(null);

  // For socket connection strategy tracking
  const strategyIndexRef = useRef<number>(0);
  const connectionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // scroll to bottom helper — synchronously set scrollTop of container to avoid viewport jumps
  const scrollToBottom = (smooth = false) => {
    // schedule on next frame to ensure DOM updates applied
    window.requestAnimationFrame(() => {
      try {
        const c = containerRef.current;
        if (c) {
          if (smooth) {
            // smooth may cause layout/viewport adjustments; use sparingly
            c.scrollTo({ top: c.scrollHeight, behavior: 'smooth' });
          } else {
            // immediate jump avoids browser moving other scrollable parents
            c.scrollTop = c.scrollHeight;
          }
        } else {
          // fallback to bottomRef if container not available
          bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' });
        }
      } catch { /* ignore */ }
    });
  };

  // load current user id (server-authoritative when possible) with token validation
  useEffect(() => {
    let mounted = true;
    
    // Helper function to validate token and get user ID
    const validateTokenAndGetUserId = async (): Promise<string | null> => {
      const token = getStoredToken();
      if (!token) {
        console.warn('[Chat] No token found in storage');
        return null;
      }
      
      // First validate the token
      try {
        console.log('[Chat] Testing token validity via API');
        const tokenResponse = await axios.post(
          `${API_BASE_URL}/api/test-token`, 
          {}, // Empty body
          { 
            headers: { Authorization: `Bearer ${token}` },
            timeout: 5000
          }
        );
        
        if (tokenResponse.data?.valid) {
          console.log('[Chat] Token is valid, userId:', tokenResponse.data.userId);
          return String(tokenResponse.data.userId);
        } else {
          console.warn('[Chat] Token validation failed:', tokenResponse.data?.message);
          return null;
        }
      } catch (tokenErr) {
        console.error('[Chat] Token validation request failed:', tokenErr);
        
        // If token validation endpoint fails, try profile endpoint as fallback
        try {
          console.log('[Chat] Trying profile endpoint as fallback');
          const profileResponse = await axios.get(
            `${API_BASE_URL}/api/user/profile`,
            { 
              headers: { Authorization: `Bearer ${token}` },
              timeout: 5000
            }
          );
          
          const id = profileResponse.data?.data?.user?._id || 
                    profileResponse.data?.data?._id || 
                    profileResponse.data?.user?._id;
                    
          if (id) {
            console.log('[Chat] Got user ID from profile:', id);
            return String(id);
          }
        } catch (profileErr) {
          console.warn('[Chat] Profile endpoint failed:', profileErr);
        }
        
        // Last resort: decode the token locally
        try {
          console.log('[Chat] Attempting local token decode');
          const payload = JSON.parse(atob(token.split('.')[1]));
          const idFromToken = payload?.id || payload?._id || payload?.userId || payload?.sub;
          
          if (idFromToken) {
            console.log('[Chat] Extracted user ID from token payload:', idFromToken);
            return String(idFromToken);
          }
        } catch (decodeErr) {
          console.error('[Chat] Token decode failed:', decodeErr);
        }
      }
      
      // If all else fails, try local storage
      const localId = localStorage.getItem('user_id');
      if (localId && localId !== 'me') {
        console.log('[Chat] Using user_id from localStorage:', localId);
        return localId;
      }
      
      return null;
    };
    
    // Main function to get and set user ID
    (async () => {
      try {
        const userId = await validateTokenAndGetUserId();
        
        if (mounted && userId) {
          setCurrentUserId(userId);
        } else if (mounted) {
          console.error('[Chat] Failed to determine user ID, chat functionality will be limited');
          // If we're logged in but can't get the ID, redirect to login
          if (localStorage.getItem('papup_token') || localStorage.getItem('token')) {
            alert('Your session may have expired. Please log in again.');
            navigate('/login');
          }
        }
      } catch (err) {
        console.error('[Chat] Error during user ID validation:', err);
      }
    })();
    
    return () => { mounted = false; };
  }, [navigate]);

  // fetch existing chat history
  useEffect(() => {
    if (!papId) return;
    (async () => {
      try {
        const token = getStoredToken();
        const res = await axios.get(`${API_BASE_URL}/api/chat/${papId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const fetched: ChatMessage[] = (res.data?.messages || []).map((m: ApiMessage) => ({
          _id: m._id,
          sender: String(m.sender),
          text: m.text,
          timestamp: m.timestamp || m.createdAt || new Date().toISOString(),
          status: 'sent',
        }));
        setMessages(fetched);
        // immediate scroll (no smooth) after loading history to avoid layout jumps
        scrollToBottom(false);
      } catch {
        // ignore; chat may be empty or endpoint unavailable
      }
    })();
  }, [papId]);

  // Enhanced socket connection + listeners with multi-transport strategy
  useEffect(() => {
    if (!papId || !currentUserId) {
      console.log('[Chat] Waiting for papId and currentUserId before establishing socket connection', { 
        hasPapId: Boolean(papId), 
        hasUserId: Boolean(currentUserId)
      });
      return;
    }

    const token = getStoredToken();
    if (!token) {
      console.warn('[Chat] No auth token found; socket will not connect.');
      setSocketConnected(false);
      return;
    }

    console.log('[Chat] Attempting socket connection with user ID:', currentUserId);
    
    // Connection strategies to try, in order
    const strategies = [
      {
        name: 'WebSocket first + REST validation',
        validate: true,
        transports: ['websocket', 'polling']
      },
      {
        name: 'Polling first',
        validate: false,  // Skip validation to save time if first strategy failed
        transports: ['polling', 'websocket']
      },
      {
        name: 'WebSocket only',
        validate: false,
        transports: ['websocket']
      },
      {
        name: 'Polling only',
        validate: false,
        transports: ['polling']
      }
    ];
    
    // Reset strategy index when we start a new connection attempt
    strategyIndexRef.current = 0;
    
    // Function to attempt connection with a specific strategy
    const attemptConnection = async () => {
      // Clear any previous timers
      if (connectionTimerRef.current) {
        clearTimeout(connectionTimerRef.current);
        connectionTimerRef.current = null;
      }
      
      // Check if we've tried all strategies
      if (strategyIndexRef.current >= strategies.length) {
        console.error('[Chat] All connection strategies failed');
        setSocketConnected(false);
        return;
      }
      
      const strategy = strategies[strategyIndexRef.current];
      console.log(`[Chat] Trying connection strategy ${strategyIndexRef.current + 1}/${strategies.length}: ${strategy.name}`);
      
      // Optionally validate token first
      if (strategy.validate) {
        console.log('[Chat] Validating token before socket connection...');
        
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 5000);
          
          const response = await fetch(`${API_BASE_URL}/api/test-token`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            signal: controller.signal
          });
          
          clearTimeout(timeoutId);
          const data = await response.json();
          
          if (!data.valid) {
            console.error('[Chat] Invalid token, will not connect socket:', data.message);
            setSocketConnected(false);
            return;
          }
          
          console.log('[Chat] Token validation successful');
        } catch (validationErr) {
          console.warn('[Chat] Token validation request failed, will try connection anyway:', validationErr);
        }
      }
      
      // Fix any trailing slashes in the URL to avoid connection issues
      const cleanBaseUrl = API_BASE_URL.replace(/\/+$/, '');
      
      // Create socket with current strategy
      try {
        const socket = io(cleanBaseUrl, {
          auth: { token },
          query: { token },
          extraHeaders: {
            Authorization: `Bearer ${token}`
          },
          transports: strategy.transports,
          reconnectionAttempts: 3,
          reconnectionDelay: 1000,
          timeout: 15000,
          forceNew: true
        });
        
        socketRef.current = socket;
        
        // Set timeout for this connection attempt
        connectionTimerRef.current = setTimeout(() => {
          if (socket && !socket.connected) {
            console.warn(`[Chat] Strategy ${strategyIndexRef.current + 1} timed out`);
            socket.disconnect();
            strategyIndexRef.current++;
            attemptConnection(); // Try next strategy
          }
        }, 10000);
        
        // Socket event handlers
        socket.on('connect', () => {
          // Clear connection timeout
          if (connectionTimerRef.current) {
            clearTimeout(connectionTimerRef.current);
            connectionTimerRef.current = null;
          }
          
          console.log('[Chat] Socket connected successfully!', { 
            socketId: socket.id,
            strategy: strategy.name,
            transport: socket.io.engine.transport.name
          });
          
          setSocketConnected(true);
          
          // Join the chat room for this conversation
          const chatKey = [currentUserId, papId].sort().join('-');
          socket.emit('joinChat', chatKey);
          
          // Also join personal room for targeted notifications
          socket.emit('joinRoom', currentUserId);
        });

        socket.on('disconnect', (reason) => {
          console.warn('[Chat] Socket disconnected:', reason);
          setSocketConnected(false);
        });

        // server emits saved message with _id
        socket.on('newMessage', (msg: ApiMessage) => {
          console.log('[Chat] Received new message:', msg);
          
          // Normalize incoming
          const incoming: ChatMessage = {
            _id: msg._id,
            localId: msg.clientTempId, // Use server-returned client ID if available
            sender: String(msg.sender),
            text: String(msg.text || ''),
            timestamp: msg.timestamp || msg.createdAt || new Date().toISOString(),
            status: 'sent',
          };

          setMessages(prev => {
            // 1) If message with same _id exists -> ignore
            if (incoming._id && prev.some(m => m._id === incoming._id)) {
              console.log('[Chat] Ignoring duplicate message with same _id');
              return prev;
            }

            // 2) Match by clientTempId if available
            if (incoming.localId) {
              const localIndex = prev.findIndex(m => m.localId === incoming.localId);
              if (localIndex !== -1) {
                console.log('[Chat] Replacing message with matching clientTempId');
                const copy = [...prev];
                copy[localIndex] = incoming;
                return copy;
              }
            }

            // 3) Try to match an optimistic local message by sender and text
            const idx = prev.findIndex(m => 
              m.status === 'sending' && 
              m.sender === incoming.sender && 
              m.text === incoming.text);
              
            if (idx !== -1) {
              console.log('[Chat] Replacing optimistic message with confirmed one');
              const copy = [...prev];
              copy[idx] = incoming;
              return copy;
            }

            // 4) Otherwise append if not duplicate (by sender+text+timestamp)
            const dup = prev.some(m => (
              m.sender === incoming.sender && 
              m.text === incoming.text && 
              Math.abs(new Date(m.timestamp || '').getTime() - new Date(incoming.timestamp || '').getTime()) < 2000
            ));
            
            if (dup) {
              console.log('[Chat] Ignoring duplicate message by content+time proximity');
              return prev;
            }

            console.log('[Chat] Adding new message to chat');
            return [...prev, incoming];
          });

          scrollToBottom();
        });

        // Try next strategy on connection error
        socket.on('connect_error', (err) => {
          console.error('[Chat] Socket connection error:', err);
          
          if (connectionTimerRef.current) {
            clearTimeout(connectionTimerRef.current);
          }
          strategyIndexRef.current++;
          attemptConnection();
        });

        socket.on('error', (err) => {
          console.error('[Chat] Socket error:', err);
        });

        // Better connection diagnostics
        socket.io.on('reconnect_attempt', (attempt) => {
          console.log(`[Chat] Socket reconnection attempt ${attempt}`);
        });

        socket.io.on('reconnect', (attempt) => {
          console.log(`[Chat] Socket reconnected after ${attempt} attempts`);
          setSocketConnected(true);
        });

        socket.io.on('reconnect_error', (err) => {
          console.error('[Chat] Socket reconnection error:', err);
        });

        socket.io.on('reconnect_failed', () => {
          console.error('[Chat] Socket failed to reconnect after all attempts');
          setSocketConnected(false);
        });
      } catch (err) {
        console.error(`[Chat] Error creating socket with strategy ${strategy.name}:`, err);
        strategyIndexRef.current++;
        setTimeout(attemptConnection, 500); // Try next strategy after a short delay
      }
    };
    
    // Start the connection process
    attemptConnection();
    
    // Cleanup function for the entire effect
    return () => {
      if (connectionTimerRef.current) {
        clearTimeout(connectionTimerRef.current);
        connectionTimerRef.current = null;
      }
      
      if (socketRef.current) {
        console.log('[Chat] Cleaning up socket connection');
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      
      setSocketConnected(false);
    };
  }, [papId, currentUserId]); // API_BASE_URL is from import, doesn't need to be in dependency array

  // optimistic send with comprehensive error handling
  const handleSend = async () => {
    const text = messageText.trim();
    if (!text || !papId || !currentUserId) return;

    // create optimistic message and append immediately
    const localId = makeLocalId();
    const optimistic: ChatMessage = {
      localId,
      sender: currentUserId,
      text,
      timestamp: new Date().toISOString(),
      status: 'sending',
    };
    setMessages(prev => [...prev, optimistic]);
    setMessageText('');
    // keep focus in the input after we clear it so browser doesn't shift viewport to another focus target
    inputRef.current?.focus();
    // jump scroll to bottom of the chat container immediately to avoid parent scrolling
    scrollToBottom(false);

    // Standard chat key format (consistent with backend)
    const chatKey = [currentUserId, papId].sort().join('-');
    console.log('[Chat] Sending message to chat:', chatKey);

    // First attempt: Socket.IO if available
    if (socketRef.current && socketRef.current.connected) {
      try {
        console.log('[Chat] Attempting to send via socket...');
        
        // Wait for acknowledgement or timeout
        await new Promise<void>((resolve, reject) => {
          const timeoutId = setTimeout(() => {
            reject(new Error('Socket send timeout'));
          }, 5000);
          
          // Define the shape of the Socket.IO acknowledgment
          interface MessageAcknowledgement {
            error?: string;
            success?: boolean;
          }

          socketRef.current?.emit('sendMessage', 
            { chatKey, text, clientTempId: localId },
            (ack: MessageAcknowledgement) => {
              clearTimeout(timeoutId);
              if (ack && ack.error) {
                reject(new Error(ack.error));
              } else {
                console.log('[Chat] Socket send acknowledged');
                resolve();
              }
            }
          );
        });
        
        console.log('[Chat] Socket send successful');
        return; // Success via socket, no need to continue
      } catch (err) {
        console.warn('[Chat] Socket send failed, will try REST fallback', err);
        // Continue to REST fallback
      }
    } else {
      console.log('[Chat] Socket not connected, using REST fallback');
    }

    // REST Fallback with multiple retries
    try {
      const token = getStoredToken();
      if (!token) {
        console.error('[Chat] REST fallback failed: No auth token found');
        throw new Error('missing token');
      }
      
      // Try up to 3 times with increasing timeouts
      let lastError;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          console.log(`[Chat] Sending via REST API (attempt ${attempt}/3)...`);
          const response = await axios.post(
            `${API_BASE_URL}/api/chat/${papId}`, 
            { text }, 
            { 
              headers: { Authorization: `Bearer ${token}` },
              timeout: 5000 * attempt // Increase timeout with each attempt
            }
          );
          
          console.log('[Chat] REST send successful:', response.data);
          
          // Update message status to sent
          setMessages(prev => prev.map(m => 
            m.localId === localId 
              ? { 
                  ...m, 
                  status: 'sent', 
                  _id: response.data?.data?._id || m._id
                } 
              : m
          ));
          scrollToBottom(true);
          return; // Exit on success
        } catch (error) {
          console.warn(`[Chat] REST send attempt ${attempt} failed:`, error);
          lastError = error;
          // Wait before retry
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
      
      // If we get here, all attempts failed
      throw lastError;
    } catch (err) {
      // Handle REST fallback failure after all retries
      console.error('[Chat] All REST fallback attempts failed:', err);
      
      // Mark optimistic message as failed
      setMessages(prev => prev.map(m => 
        m.localId === localId ? { ...m, status: 'failed' } : m
      ));
      
      // User-friendly error message based on the error type
      let errorMsg = 'Failed to send message. Please try again.';
      
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 401) {
          errorMsg = 'Your session has expired. Please log in again.';
        } else if (status === 400) {
          errorMsg = 'Invalid message format. Please try again.';
        } else if (status && status >= 500) {
          errorMsg = 'Server error. Please try again later.';
        } else if (err.code === 'ECONNABORTED') {
          errorMsg = 'Connection timeout. Please check your internet connection.';
        }
      }
      
      alert(errorMsg);
    }
  };

  // render message bubble
  const renderMessageBubble = (msg: ChatMessage, idx: number) => {
    const isMe = Boolean(currentUserId) && msg.sender === currentUserId;
    const containerClasses = `flex ${isMe ? 'justify-end' : 'justify-start'} px-2`;
    const bubbleBase = 'max-w-[72%] px-4 py-3 rounded-2xl shadow-sm break-words';
    const bubbleClasses = isMe
      ? `${bubbleBase} bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-br-none`
      : `${bubbleBase} bg-white text-slate-800 border border-slate-200 rounded-bl-none`;

    return (
      <div key={msg._id ?? msg.localId ?? idx} className={containerClasses}>
        <div className={bubbleClasses}>
          <div className="text-base leading-snug">{msg.text}</div>
          <div className="flex items-center justify-end space-x-2 mt-1">
            {msg.status === 'sending' && <span className="text-xs text-slate-400">Sending…</span>}
            {msg.status === 'failed' && <span className="text-xs text-red-500">Failed</span>}
            {msg.status === 'sent' && <span className="text-xs text-slate-300">{msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>}
            {!msg.status && msg.timestamp && <span className="text-xs text-slate-300">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
          </div>
        </div>
      </div>
    );
  };

  return (
    <DashboardLayout onLogout={() => navigate('/login')}>
      <div className="flex flex-col h-screen bg-gradient-to-br from-slate-100 to-blue-50">
        <div className="flex items-center justify-between p-4 bg-gradient-to-r from-blue-700 to-purple-700 text-white shadow">
          <button onClick={() => navigate(-1)} className="text-lg font-bold">&larr; Back</button>
          <div className="font-bold text-xl">Chat</div>
          <div />
        </div>

        {/* attach containerRef to the scrollable area so we control scrollTop directly */}
        <div ref={containerRef} className="flex-1 overflow-y-auto px-6 py-4 custom-scrollbar" style={{ minHeight: 0 }}>
          {messages.length === 0 ? (
            <div className="text-center text-slate-400 mt-8">No messages yet. Say hello 👋</div>
          ) : (
            messages.map((m, i) => renderMessageBubble(m, i))
          )}
          <div ref={bottomRef} />
        </div>

        <div className="p-4 bg-white border-t flex items-center space-x-3">
          {!socketConnected && <div className="text-xs text-amber-600">Not connected — messages will use REST fallback</div>}
          <input
            ref={inputRef}
            className="flex-1 px-4 py-2 rounded-xl border border-slate-300 focus:outline-none"
            value={messageText}
            onChange={e => setMessageText(e.target.value)}
            placeholder="Type your message..."
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            autoComplete="off"
          />
          <button
            // prevent the button from taking focus on mousedown (prevents page jump)
            onMouseDown={e => e.preventDefault()}
            onClick={handleSend}
            className="px-6 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold"
            type="button"
          >
            Send
          </button>
        </div>
      </div>

      <style>{`
        .custom-scrollbar { overflow-y: auto; }
        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #a5b4fc; border-radius: 6px; }
      `}</style>
    </DashboardLayout>
  );
};

export default ChatPage;