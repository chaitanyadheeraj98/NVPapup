import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import { getWallet, earnCredits, spendCredits } from '../controllers/walletController';

const router = Router();

router.get('/', authenticateToken, getWallet);
router.post('/earn', authenticateToken, earnCredits);
router.post('/spend', authenticateToken, spendCredits);

export default router;