import { Router } from 'express';
import authRoutes from './authRoutes';
import journalRoutes from './journalRoutes';  // ← Uncomment this line
import aiRoutes from './aiRoutes';
import userRoutes from './userRoutes'; // Add this import
import papsRoutes from './papsRoutes';
import matchmakingRoutes from './matchmakingRoutes';

const router = Router();

// Health check endpoint
router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'PAPUP Backend is running!',
    timestamp: new Date().toISOString(),
    database: 'Connected to MongoDB',
    environment: process.env.NODE_ENV || 'development'
  });
});

// API Routes
router.use('/auth', authRoutes);
router.use('/journal', journalRoutes);  // ← Uncomment this line
router.use('/ai', aiRoutes);
router.use('/user', userRoutes); // Add this line to register user routes
router.use('/paps', papsRoutes);
router.use('/matchmaking', matchmakingRoutes);

// 404 handler for unmatched API routes
router.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API route ${req.originalUrl} not found`
  });
});

export default router;