// In backend/src/routes/aiRoutes.ts
import express from 'express';
import { chatWithAI, summarizeConversation } from '../controllers/aiController';
import { authenticateToken } from '../middleware/auth';

const router = express.Router();

router.post('/chat', authenticateToken, chatWithAI);
router.post('/summarize', authenticateToken, summarizeConversation);
router.get('/test', (req, res) => res.json({ message: 'AI route working!' }));

export default router;