import { Router, Request, Response } from 'express';
import authRoutes from './authRoutes';
import journalRoutes from './journalRoutes';
import aiRoutes from './aiRoutes';
import userRoutes from './userRoutes';
import papsRoutes from './papsRoutes';
import papslistRoutes from './papslistRoutes';
import matchmakingRoutes from './matchmakingRoutes';
import chatRoutes from './chatRoutes';
import walletRoutes from './walletRoutes';
import pollRoutes from './pollRoutes';
import internalRoutes from './internalRoutes';

const router = Router();

// Health check endpoint
router.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'OK',
    message: 'PAPUP Backend is running!',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// API Routes
router.use('/auth', authRoutes);
router.use('/journal', journalRoutes);
router.use('/ai', aiRoutes);
router.use('/user', userRoutes);
router.use('/paps', papsRoutes);           // existing matchmaking/suggestions endpoints
router.use('/papslist', papslistRoutes);   // saved contacts (Paps List) CRUD
router.use('/matchmaking', matchmakingRoutes);
router.use('/chat', chatRoutes);
router.use('/wallet', walletRoutes);
router.use('/public-poll', pollRoutes);
router.use('/internal', internalRoutes);

// 404 handler for unmatched API routes
router.use('*', (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `API route ${req.originalUrl} not found`
  });
});

export default router;