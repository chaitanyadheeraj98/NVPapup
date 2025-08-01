import { Router } from 'express';
import { getMatches } from '../controllers/matchmakingController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Protected route to get user matches (Paps suggestions)
router.get('/', authenticateToken, getMatches);

export default router;