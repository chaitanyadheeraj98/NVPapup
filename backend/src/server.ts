import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import winston from 'winston';
import mongoose from 'mongoose';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import connectDatabase from './config/database';
import apiRoutes from './routes/index';
import ChatMessage from './models/ChatMessage';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Setup winston logger
const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.simple()
  ),
  transports: [
    new winston.transports.Console()
  ]
});

// Create HTTP server and Socket.IO server
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  }
});

// Connect to MongoDB
connectDatabase().catch(err => {
  logger.error('Database connection failed:', err);
  process.exit(1);
});

// Security middleware
app.use(helmet());

// --- CORS CONFIGURATION (updated) ---
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  exposedHeaders: ['Authorization']
}));

// Logging
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', {
  stream: {
    write: (message: string) => logger.info(message.trim())
  }
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check endpoint with real-time DB status
app.get('/api/health', async (req, res) => {
  let dbStatus = 'Unknown';
  try {
    const db = mongoose.connection.db;
    if (db) {
      await db.admin().ping();
      dbStatus = 'Connected to MongoDB';
    } else {
      dbStatus = 'Not connected to MongoDB';
      logger.warn('Health check DB ping failed: mongoose.connection.db is undefined');
    }
  } catch (err) {
    dbStatus = 'Not connected to MongoDB';
    logger.warn('Health check DB ping failed:', err);
  }
  res.json({
    message: 'PAPUP Backend is running!',
    status: 'OK',
    timestamp: new Date().toISOString(),
    database: dbStatus,
    environment: process.env.NODE_ENV || 'development'
  });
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

// --- Socket.IO Chat Events ---
io.on('connection', (socket) => {
  logger.info(`Socket connected: ${socket.id}`);

  // --- User joins their private room for notifications ---
  socket.on('joinRoom', (userId) => {
    socket.join(userId);
    logger.info(`User ${userId} joined room: ${userId}`);
  });

  // --- Existing chat events ---
  socket.on('joinChat', (chatKey) => {
    socket.join(chatKey);
    logger.info(`Socket ${socket.id} joined chat: ${chatKey}`);
  });

  socket.on('sendMessage', async (data) => {
    try {
      const { chatKey, sender, text } = data;
      const message = new ChatMessage({ chatKey, sender, text });
      await message.save();
      io.to(chatKey).emit('newMessage', message);
    } catch (err) {
      logger.error('Socket sendMessage error:', err);
    }
  });

  socket.on('disconnect', () => {
    logger.info(`Socket disconnected: ${socket.id}`);
  });
});

// Start server with Socket.IO
server.listen(PORT, () => {
  logger.info(`🚀 Server running on http://localhost:${PORT}`);
  logger.info(`📱 Frontend expected at: ${process.env.FRONTEND_URL}`);
  logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
});

export { io }; 
export default app;
