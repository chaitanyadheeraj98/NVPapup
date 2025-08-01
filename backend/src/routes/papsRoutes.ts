import { Router } from 'express';
import { getPaps } from '../controllers/papsController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Protected route to get all paps (PapUser suggestions)
router.get('/', authenticateToken, getPaps);

export default router;