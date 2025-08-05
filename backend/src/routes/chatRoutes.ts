import express from 'express';
import { authenticateToken } from '../middleware/auth';
import * as chatController from '../controllers/chatController';

const router = express.Router();

// Protect chat routes with authentication
router.get('/:papId', authenticateToken, chatController.getChat);
router.post('/:papId', authenticateToken, chatController.sendMessage);

export default router;
module.exports = router;