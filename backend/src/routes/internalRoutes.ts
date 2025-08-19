import { Router } from 'express';
import { recomputeScorecard } from '../controllers/scoreCardController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Ensure these routes are behind authentication and admin checks
router.post('/scorecard/recompute', authenticateToken, recomputeScorecard);

export default router;