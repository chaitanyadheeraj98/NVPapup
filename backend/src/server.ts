import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import winston from 'winston';
import mongoose from 'mongoose';
import http from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import connectDatabase from './config/database';
import apiRoutes from './routes/index';
import ChatMessage from './models/ChatMessage';
import path from 'path';
import fs from 'fs';
import jwt from 'jsonwebtoken';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Setup winston logger
const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(winston.format.timestamp(), winston.format.simple()),
  transports: [new winston.transports.Console()]
});

// Create HTTP server and Socket.IO server
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.NODE_ENV === 'production' 
      ? [process.env.FRONTEND_URL || 'http://localhost:5173']
      : '*', // Accept all origins in development
    credentials: true,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type", "Access-Control-Allow-Origin"]
  },
  allowEIO3: true, // Allow Engine.IO v3 compatibility
  pingTimeout: 60000, // Longer ping timeout for stability
  pingInterval: 25000, // More frequent ping to detect disconnections earlier
  connectTimeout: 45000, // Longer connection timeout for slow connections
  maxHttpBufferSize: 1e8, // 100MB - for larger messages
  transports: ['websocket', 'polling'], // Prefer WebSocket but fallback to polling
  connectionStateRecovery: {
    // the backup duration of the sessions and the packets
    maxDisconnectionDuration: 2 * 60 * 1000,
    // whether to skip middlewares upon successful recovery
    skipMiddlewares: true,
  }
});

// Connect to MongoDB
connectDatabase().catch(err => {
  logger.error('Database connection failed:', err);
  process.exit(1);
});

// Security middleware
app.use(helmet());

// CORS
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    exposedHeaders: ['Authorization']
  })
);

// Logging
app.use(
  morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', {
    stream: {
      write: (message: string) => logger.info(message.trim())
    }
  })
);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Avatars/static handling:
// - prefer serving from backend ./public/avatars if files are present
// - if file missing and FRONTEND_URL is set, redirect to frontend-hosted avatar URL as a fallback
const avatarsDir = path.join(__dirname, '..', 'public', 'avatars');
// ensure directory exists (no-op if already present)
try {
  fs.mkdirSync(avatarsDir, { recursive: true });
} catch (err) {
  logger.warn('Could not ensure avatars directory exists:', err);
}
// Serve static files (will return 404 if file not present)
app.use('/avatars', express.static(avatarsDir, { maxAge: '1d' }));

// Fallback route: redirect to frontend's avatars if backend file not found
app.get('/avatars/:file(*)', (req, res, next) => {
  const requested = req.params.file || '';
  const filePath = path.join(avatarsDir, requested);
  if (fs.existsSync(filePath)) {
    // static middleware would have handled this, but double-check and send
    return res.sendFile(filePath);
  }
  const frontend = (process.env.FRONTEND_URL || '').replace(/\/$/, '');
  if (frontend) {
    const redirectUrl = `${frontend}/avatars/${requested.replace(/^\/+/, '')}`;
    logger.debug(`Avatar not found on backend; redirecting to frontend avatar: ${redirectUrl}`);
    return res.redirect(302, redirectUrl);
  }
  // no frontend configured -> let next middleware return 404 from static or generic 404
  return next();
});

// Comprehensive health check endpoint for diagnostics
app.get('/api/health', async (req, res) => {
  // Check database connection
  let dbStatus = 'Unknown';
  let dbDetails = {};
  try {
    const db = mongoose.connection.db;
    if (db) {
      await db.admin().ping();
      dbStatus = 'Connected to MongoDB';
      
      // Get more detailed stats in development mode
      if (process.env.NODE_ENV !== 'production') {
        try {
          const stats = await db.stats();
          dbDetails = {
            collections: stats.collections,
            objects: stats.objects,
            storageSize: stats.storageSize,
            avgObjSize: stats.avgObjSize
          };
        } catch {
          // Stats error handling without using the error variable
          dbDetails = { error: 'Failed to get DB stats' };
        }
      }
    } else {
      dbStatus = 'Not connected to MongoDB';
      logger.warn('Health check DB ping failed: mongoose.connection.db is undefined');
    }
  } catch (err) {
    dbStatus = 'Not connected to MongoDB';
    logger.warn('Health check DB ping failed:', err);
  }
  
  // Get socket.io stats
  const socketStats = {
    connections: io.engine.clientsCount,
    rooms: Object.keys(io.sockets.adapter.rooms).length,
    activeSockets: Array.from(io.sockets.sockets.keys()),
    totalHandshakes: io.engine.clientsCount,
    pingInterval: io._opts.pingInterval,
    pingTimeout: io._opts.pingTimeout
  };
  
  // Server information
  const serverInfo = {
    startTime: new Date(Date.now() - process.uptime() * 1000).toISOString(),
    uptime: process.uptime(),
    memoryUsage: process.memoryUsage(),
    nodeVersion: process.version,
    platform: process.platform
  };
  
  // Environment variables (excluding secrets)
  const safeEnvVars = {
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT,
    FRONTEND_URL: process.env.FRONTEND_URL,
    JWT_ISSUER: process.env.JWT_ISSUER,
    JWT_AUDIENCE: process.env.JWT_AUDIENCE,
    // Don't include JWT_SECRET or other sensitive values
  };
  
  // Send comprehensive response
  res.json({
    message: 'PAPUP Backend is running!',
    status: 'OK',
    timestamp: new Date().toISOString(),
    database: {
      status: dbStatus,
      ...dbDetails
    },
    environment: process.env.NODE_ENV || 'development',
    socket: socketStats,
    server: serverInfo,
    env: safeEnvVars
  });
});

// Enhanced Socket test endpoint with full diagnostics
app.get('/api/socket-test', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Socket.IO Test</title>
        <script src="https://cdn.socket.io/4.4.1/socket.io.min.js"></script>
        <style>
          body {
            font-family: Arial, sans-serif;
            margin: 0;
            padding: 20px;
            line-height: 1.6;
          }
          .container {
            max-width: 800px;
            margin: 0 auto;
          }
          .panel {
            background: #f5f5f5;
            border: 1px solid #ddd;
            border-radius: 4px;
            padding: 15px;
            margin-bottom: 20px;
          }
          h1, h2 {
            color: #333;
          }
          .controls {
            margin-bottom: 20px;
          }
          input[type="text"] {
            padding: 8px;
            width: 300px;
            border: 1px solid #ccc;
            border-radius: 4px;
          }
          button {
            padding: 8px 12px;
            background: #4CAF50;
            color: white;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            margin-right: 5px;
          }
          button:hover {
            background: #45a049;
          }
          .status {
            font-weight: bold;
            margin-top: 10px;
          }
          .success {
            color: green;
          }
          .error {
            color: red;
          }
          .warn {
            color: orange;
          }
          .log-entry {
            margin: 5px 0;
            padding: 5px;
            background: #f9f9f9;
            border-left: 3px solid #ccc;
          }
          #chatTest {
            display: none;
            margin-top: 20px;
          }
          #messagesList {
            height: 200px;
            overflow-y: auto;
            border: 1px solid #ddd;
            padding: 10px;
            background: white;
          }
        </style>
        <script>
          let socket = null;
          const logs = [];
          
          function addLog(level, message) {
            const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
            logs.push({ level, message, timestamp });
            const logList = document.getElementById('logs');
            const entry = document.createElement('div');
            entry.className = 'log-entry';
            entry.innerHTML = \`<span style="color: #666;">\${timestamp}</span> <span class="\${level}">\${level.toUpperCase()}</span>: \${message}\`;
            logList.appendChild(entry);
            logList.scrollTop = logList.scrollHeight;
          }

          function connect() {
            const token = document.getElementById('token').value;
            
            if (socket && socket.connected) {
              addLog('info', 'Disconnecting existing socket...');
              socket.disconnect();
              socket = null;
              document.getElementById('status').innerHTML = 'Socket: Disconnected';
              document.getElementById('status').className = 'status';
            }
            
            // Test all connection options
            addLog('info', 'Creating socket connection...');
            
            const transportOptions = [
              ['websocket', 'polling'],  // Try websocket first, fallback to polling
              ['polling', 'websocket'],  // Try polling first, fallback to websocket
              ['websocket'],             // Only websocket
              ['polling']                // Only polling
            ];
            
            const currentTransport = transportOptions[0];
            
            document.getElementById('status').innerHTML = 'Socket: Connecting...';
            document.getElementById('status').className = 'status warn';
            
            addLog('info', \`Using transport order: \${currentTransport.join(', ')}\`);
            
            // Create socket with selected transport order
            socket = io(window.location.origin, {
              auth: { token },
              query: { token },
              extraHeaders: {
                Authorization: 'Bearer ' + token
              },
              transports: currentTransport,
              forceNew: true,
              reconnectionAttempts: 3,
              timeout: 10000
            });
            
            socket.on('connect', () => {
              addLog('success', \`Connected with ID: \${socket.id}\`);
              document.getElementById('status').innerHTML = 'Socket: Connected! ID: ' + socket.id;
              document.getElementById('status').className = 'status success';
              document.getElementById('chatTest').style.display = 'block';
              
              // Get connection details
              addLog('info', \`Current transport: \${socket.io.engine.transport.name}\`);
              
              // Join a chat room
              const userId = document.getElementById('userId').textContent;
              if (userId) {
                const papId = document.getElementById('papId').value || '123456789012';
                const chatKey = [userId, papId].sort().join('-');
                
                addLog('info', \`Joining chat room: \${chatKey}\`);
                socket.emit('joinChat', chatKey);
              }
            });
            
            socket.on('connect_error', (err) => {
              addLog('error', \`Connection error: \${err.message}\`);
              document.getElementById('status').innerHTML = 'Error: ' + err.message;
              document.getElementById('status').className = 'status error';
            });
            
            socket.on('disconnect', (reason) => {
              addLog('warn', \`Disconnected: \${reason}\`);
              document.getElementById('status').innerHTML = 'Socket: Disconnected - ' + reason;
              document.getElementById('status').className = 'status warn';
              document.getElementById('chatTest').style.display = 'none';
            });
            
            socket.on('error', (err) => {
              addLog('error', \`Socket error: \${typeof err === 'object' ? JSON.stringify(err) : err}\`);
            });
            
            socket.on('newMessage', (msg) => {
              addLog('info', \`Received message: \${JSON.stringify(msg)}\`);
              addMessageToList(msg);
            });
            
            socket.io.on('reconnect_attempt', (attempt) => {
              addLog('warn', \`Reconnect attempt #\${attempt}\`);
            });
            
            socket.io.on('reconnect', (attempt) => {
              addLog('success', \`Reconnected after \${attempt} attempts\`);
            });
          }
          
          function testToken() {
            const token = document.getElementById('token').value;
            
            addLog('info', 'Testing token validity...');
            document.getElementById('token-status').innerHTML = 'Token: Testing...';
            document.getElementById('token-status').className = 'status warn';
            
            fetch('/api/test-token', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
              }
            })
            .then(response => response.json())
            .then(data => {
              if (data.valid) {
                addLog('success', \`Token valid for user: \${data.userId}\`);
                document.getElementById('userId').textContent = data.userId;
                
                document.getElementById('token-status').innerHTML = 
                  'Token: ✓ Valid<br>User ID: ' + data.userId;
                document.getElementById('token-status').className = 'status success';
              } else {
                addLog('error', \`Token invalid: \${data.message}\`);
                document.getElementById('token-status').innerHTML = 
                  'Token: ✗ Invalid<br>' + data.message;
                document.getElementById('token-status').className = 'status error';
              }
            })
            .catch(error => {
              addLog('error', \`Token test error: \${error}\`);
              document.getElementById('token-status').innerHTML = 'Error testing token: ' + error;
              document.getElementById('token-status').className = 'status error';
            });
          }
          
          function sendMessage() {
            if (!socket || !socket.connected) {
              addLog('error', 'Cannot send message: Socket not connected');
              return;
            }
            
            const messageText = document.getElementById('messageInput').value.trim();
            if (!messageText) return;
            
            const userId = document.getElementById('userId').textContent;
            const papId = document.getElementById('papId').value || '123456789012';
            const chatKey = [userId, papId].sort().join('-');
            
            addLog('info', \`Sending message to \${chatKey}: "\${messageText}"\`);
            
            // Add optimistic message
            const optimistic = {
              sender: userId,
              text: messageText,
              timestamp: new Date().toISOString(),
              status: 'sending'
            };
            addMessageToList(optimistic);
            
            // Clear input
            document.getElementById('messageInput').value = '';
            
            // Send with acknowledgment
            socket.emit('sendMessage', 
              { 
                chatKey, 
                text: messageText,
                clientTempId: Date.now().toString()
              },
              (response) => {
                if (response.error) {
                  addLog('error', \`Message send failed: \${response.error}\`);
                } else {
                  addLog('success', \`Message sent successfully, ID: \${response.messageId}\`);
                }
              }
            );
          }
          
          function addMessageToList(message) {
            const list = document.getElementById('messagesList');
            const item = document.createElement('div');
            
            const isMe = message.sender === document.getElementById('userId').textContent;
            
            item.style.textAlign = isMe ? 'right' : 'left';
            item.style.margin = '8px 0';
            item.style.paddingLeft = isMe ? '20%' : '0';
            item.style.paddingRight = !isMe ? '20%' : '0';
            
            const bubble = document.createElement('div');
            bubble.style.display = 'inline-block';
            bubble.style.padding = '8px 12px';
            bubble.style.borderRadius = '16px';
            bubble.style.maxWidth = '80%';
            bubble.style.wordBreak = 'break-word';
            
            if (isMe) {
              bubble.style.backgroundColor = '#0084ff';
              bubble.style.color = 'white';
              bubble.style.borderBottomRightRadius = '4px';
            } else {
              bubble.style.backgroundColor = '#e4e6eb';
              bubble.style.color = 'black';
              bubble.style.borderBottomLeftRadius = '4px';
            }
            
            bubble.textContent = message.text;
            
            const timeDisplay = document.createElement('div');
            timeDisplay.style.fontSize = '10px';
            timeDisplay.style.marginTop = '4px';
            timeDisplay.style.color = '#999';
            
            let timeText = '';
            if (message.timestamp) {
              const date = new Date(message.timestamp);
              timeText = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            }
            
            if (message.status === 'sending') {
              timeText += ' • Sending...';
            } else if (message.status === 'failed') {
              timeText += ' • Failed to send';
              timeDisplay.style.color = 'red';
            }
            
            timeDisplay.textContent = timeText;
            
            item.appendChild(bubble);
            item.appendChild(timeDisplay);
            list.appendChild(item);
            
            list.scrollTop = list.scrollHeight;
          }
          
          function testREST() {
            const token = document.getElementById('token').value;
            const papId = document.getElementById('papId').value || '123456789012';
            const messageText = document.getElementById('messageInput').value.trim();
            
            if (!messageText) {
              addLog('error', 'Cannot send: Message text is empty');
              return;
            }
            
            if (!token) {
              addLog('error', 'Cannot send: No token provided');
              return;
            }
            
            addLog('info', \`Sending message via REST API to papId: \${papId}\`);
            
            fetch(\`/api/chat/\${papId}\`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
              },
              body: JSON.stringify({ text: messageText })
            })
            .then(response => {
              if (!response.ok) {
                throw new Error(\`HTTP error! Status: \${response.status}\`);
              }
              return response.json();
            })
            .then(data => {
              addLog('success', \`REST API send successful: \${JSON.stringify(data)}\`);
              document.getElementById('messageInput').value = '';
            })
            .catch(error => {
              addLog('error', \`REST API send failed: \${error}\`);
            });
          }
          
          function fetchHistory() {
            const token = document.getElementById('token').value;
            const papId = document.getElementById('papId').value || '123456789012';
            
            if (!token) {
              addLog('error', 'Cannot fetch: No token provided');
              return;
            }
            
            addLog('info', \`Fetching chat history for papId: \${papId}\`);
            
            fetch(\`/api/chat/\${papId}\`, {
              method: 'GET',
              headers: {
                'Authorization': 'Bearer ' + token
              }
            })
            .then(response => {
              if (!response.ok) {
                throw new Error(\`HTTP error! Status: \${response.status}\`);
              }
              return response.json();
            })
            .then(data => {
              addLog('success', \`Fetched \${data.messages?.length || 0} messages\`);
              
              // Clear message list
              document.getElementById('messagesList').innerHTML = '';
              
              // Add fetched messages
              if (data.messages && data.messages.length > 0) {
                data.messages.forEach(msg => {
                  addMessageToList({
                    sender: String(msg.sender),
                    text: msg.text,
                    timestamp: msg.timestamp || msg.createdAt,
                    status: 'sent'
                  });
                });
              } else {
                addLog('info', 'No messages found in history');
              }
            })
            .catch(error => {
              addLog('error', \`History fetch failed: \${error}\`);
            });
          }
        </script>
      </head>
      <body>
        <div class="container">
          <h1>PAPUP Socket.IO Connection Tester</h1>
          
          <div class="panel">
            <h2>1. Configure and Test</h2>
            <div class="controls">
              <input type="text" id="token" placeholder="Enter your JWT token" style="width: 60%;"/>
              <button onclick="testToken()">Test Token</button>
              <button onclick="connect()">Connect Socket</button>
            </div>
            <div id="token-status" class="status">Token: Not tested</div>
            <div id="status" class="status">Socket: Not connected</div>
            <input type="hidden" id="userId" value="" />
          </div>
          
          <div id="chatTest" class="panel">
            <h2>2. Test Chat Functions</h2>
            <div class="controls">
              <input type="text" id="papId" placeholder="Pap ID (defaults to test ID)" style="width: 200px;"/>
              <button onclick="fetchHistory()">Fetch History</button>
            </div>
            
            <div id="messagesList"></div>
            
            <div class="controls" style="margin-top: 10px;">
              <input type="text" id="messageInput" placeholder="Type a message..." style="width: 60%;" 
                onkeydown="if(event.key==='Enter') sendMessage()"/>
              <button onclick="sendMessage()">Send via Socket</button>
              <button onclick="testREST()">Send via REST</button>
            </div>
          </div>
          
          <div class="panel">
            <h2>Log Output</h2>
            <div id="logs" style="height: 300px; overflow-y: auto; border: 1px solid #ddd; padding: 10px;"></div>
          </div>
        </div>
      </body>
    </html>
  `);
});

// Token validation test endpoint
app.post('/api/test-token', (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.json({ valid: false, message: 'No Bearer token provided' });
    }
    
    const token = authHeader.split(' ')[1];
    const secret = process.env.JWT_SECRET;
    
    if (!secret) {
      return res.json({ valid: false, message: 'JWT_SECRET not configured on server' });
    }
    
    // Verify the token
    const payload = jwt.verify(token, secret) as { id?: string, _id?: string, userId?: string, sub?: string };
    const userId = payload?.id || payload?._id || payload?.userId || payload?.sub;
    
    if (!userId) {
      return res.json({ valid: false, message: 'Token does not contain a user ID' });
    }
    
    return res.json({ valid: true, userId, payload });
  } catch (err) {
    return res.json({ 
      valid: false, 
      message: err instanceof Error ? err.message : 'Unknown error',
      name: err instanceof Error ? err.name : 'Unknown error type'
    });
  }
});

// API routes
app.use('/api', apiRoutes);

// 404 handler for non-API routes
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

// Global error handler
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Global error:', err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message
  });
});

// --- Socket.IO handshake auth middleware ---
// Expects JWT in socket.handshake.auth.token (preferred) or socket.handshake.headers.authorization
interface SocketAuthPayload {
  token?: string;
}

interface SocketHeaders {
  authorization?: string;
}

interface JwtPayload {
  id?: string | number;
  _id?: string | number;
  userId?: string | number;
  sub?: string | number;
  [key: string]: unknown; // Allow other JWT standard fields
}

io.use((socket: Socket, next) => {
  try {
    // Extract token from multiple possible locations with detailed logging
    let token: string | null = null;
    let source = 'unknown';
    
    // Log complete handshake debug data
    logger.debug(`Socket handshake for ${socket.id}`, {
      authPresent: !!socket.handshake.auth,
      headersPresent: !!socket.handshake.headers,
      queryPresent: !!socket.handshake.query
    });
    
    // Try all sources where token might be found
    
    // 1. Try auth.token (recommended)
    if (socket.handshake.auth && typeof socket.handshake.auth === 'object') {
      if ((socket.handshake.auth as SocketAuthPayload).token) {
        token = (socket.handshake.auth as SocketAuthPayload).token ?? null;
        source = 'auth.token';
      }
    }
    
    // 2. Try query parameter (common for browser compatibility issues)
    if (!token && socket.handshake.query) {
      if (typeof socket.handshake.query.token === 'string') {
        token = socket.handshake.query.token;
        source = 'query.token';
      }
    }
    
    // 3. Try Authorization header
    if (!token && socket.handshake.headers) {
      const authHeader = (socket.handshake.headers as SocketHeaders).authorization;
      if (typeof authHeader === 'string') {
        token = authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : authHeader;
        source = 'headers.authorization';
      }
    }
    
    // DEBUG ONLY FOR DEVELOPMENT: Allow anonymous connections for debugging
    if (process.env.NODE_ENV !== 'production' && !token) {
      logger.warn(`DEVELOPMENT MODE: Allowing anonymous socket connection for ${socket.id}`);
      socket.data.userId = 'anonymous';
      socket.data.isAnonymous = true;
      return next();
    }

    if (!token) {
      logger.warn(`Socket auth failed: no token found in handshake (${socket.id})`);
      return next(new Error('Authentication token required'));
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      logger.error('JWT_SECRET not set - cannot verify socket token');
      return next(new Error('Server configuration error'));
    }

    try {
      // Verify token
      const payload = jwt.verify(token, secret) as JwtPayload;
      
      // Extract user ID from various possible fields in token payload
      const userId = payload?.id || payload?._id || payload?.userId || payload?.sub;
      
      if (!userId) {
        logger.warn(`Socket auth failed: token payload (from ${source}) missing user ID fields`);
        return next(new Error('Invalid token format'));
      }
      
      // Store user ID in socket data for handlers to use
      socket.data.userId = String(userId);
      socket.data.isAnonymous = false;
      logger.info(`Socket authenticated: ${socket.id} as user ${socket.data.userId} (token from ${source})`);
      return next();
    } catch (verifyErr) {
      logger.error(`Token verification failed (${source}):`, verifyErr);
      
      // In development, allow token decode as fallback
      if (process.env.NODE_ENV !== 'production') {
        try {
          // Try to decode without verification as a fallback (DEV ONLY)
          const parts = token.split('.');
          if (parts.length === 3) {
            const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
            const userId = payload?.id || payload?._id || payload?.userId || payload?.sub;
            if (userId) {
              logger.warn(`DEV MODE: Using unverified token for socket ${socket.id} as user ${userId}`);
              socket.data.userId = String(userId);
              socket.data.isUnverified = true;
              return next();
            }
          }
        } catch (decodeErr) {
          logger.error('Failed to decode token as fallback:', decodeErr);
        }
      }
      
      return next(new Error('Invalid authentication token'));
    }
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error(`Socket auth error: ${errorMessage}`);
    return next(new Error('Authentication process failed'));
  }
});

// Socket.IO events
io.on('connection', socket => {
  logger.info(`Socket connected: ${socket.id} (user:${socket.data.userId ?? 'unknown'})`);

  // Allow socket to join its personal room (only if it matches authenticated user id)
  socket.on('joinRoom', (userId: string) => {
    if (String(userId) !== String(socket.data.userId)) {
      logger.warn(`Socket ${socket.id} attempted to joinRoom as ${userId} but is authenticated as ${socket.data.userId}`);
      return;
    }
    socket.join(userId);
    logger.info(`User ${userId} joined room: ${userId}`);
  });

  socket.on('joinChat', (chatKey: string) => {
    // chatKey format should be canonicalized by client (sorted ids). Server trusts authenticated user presence in room.
    if (!chatKey || typeof chatKey !== 'string') return;
    socket.join(chatKey);
    logger.info(`Socket ${socket.id} (user:${socket.data.userId}) joined chat: ${chatKey}`);
  });

  socket.on('sendMessage', async (data: { chatKey: string; sender?: string; text: string; clientTempId?: string }, callback?: (response: { error?: string; success?: boolean; messageId?: string; details?: string }) => void) => {
    try {
      // Validate input data
      if (!data || typeof data !== 'object') {
        logger.warn(`Invalid sendMessage data from socket ${socket.id}`);
        if (callback) callback({ error: 'Invalid data format' });
        return;
      }
      
      const { chatKey, text, clientTempId } = data;
      
      if (!chatKey || typeof chatKey !== 'string') {
        logger.warn(`Missing chatKey in sendMessage from socket ${socket.id}`);
        if (callback) callback({ error: 'Missing chatKey' });
        return;
      }
      
      if (!text || typeof text !== 'string' || !text.trim()) {
        logger.warn(`Empty text in sendMessage from socket ${socket.id}`);
        if (callback) callback({ error: 'Message text is required' });
        return;
      }
      
      // Check if socket is authenticated
      if (!socket.data.userId || socket.data.userId === 'anonymous') {
        logger.warn(`Unauthenticated sendMessage attempt from socket ${socket.id}`);
        socket.emit('error', { message: 'Authentication required to send messages' });
        if (callback) callback({ error: 'Authentication required' });
        return;
      }
      
      // enforce server-authoritative sender to avoid spoofing
      const sender = String(socket.data.userId);
      
      // Create and save the message
      const message = new ChatMessage({ 
        chatKey, 
        sender, 
        text: text.trim(),
        timestamp: new Date()
      });
      
      logger.info(`Saving message in chat ${chatKey} from user ${sender}`);
      const saved = await message.save();
      
      // Emit the message back to all clients in the room including the sender
      // Include clientTempId to help client match with optimistic updates
      io.to(chatKey).emit('newMessage', {
        ...saved.toObject(),
        clientTempId
      });
      
      logger.info(`Message emitted to chat ${chatKey}: ${saved._id}`);
      
      // Send acknowledgment if callback provided
      if (callback) {
        callback({ success: true, messageId: String(saved._id) });
      }
    } catch (err) {
      logger.error('Socket sendMessage error:', err);
      // Notify the sender of the error
      socket.emit('error', { message: 'Failed to save message' });
      
      // Send error acknowledgment if callback provided
      if (callback) {
        callback({ 
          error: 'Failed to save message',
          details: err instanceof Error ? err.message : String(err)
        });
      }
    }
  });

  socket.on('disconnect', () => {
    logger.info(`Socket disconnected: ${socket.id} (user:${socket.data.userId ?? 'unknown'})`);
  });
});

// Start server with Socket.IO
server.listen(PORT, () => {
  logger.info(`🚀 Server running on http://localhost:${PORT}`);
  logger.info(`📱 Frontend expected at: ${process.env.FRONTEND_URL || 'http://localhost:5173'}`);
  logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
});

export { io };
export default app;
