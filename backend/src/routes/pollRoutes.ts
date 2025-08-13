import { Router } from 'express';
import { createPoll, getLatestPoll, getPollById, votePoll, listPolls } from '../controllers/pollController';
import { authenticateToken } from '../middleware/auth'; // adjust path as needed

const router = Router();

// Public: Get latest poll
router.get('/latest', getLatestPoll);

// Public: List polls (paginated)
router.get('/', listPolls); // <-- NEW

// Public: Get poll by ID
router.get('/:id', getPollById);

// Auth: Create poll
router.post('/', authenticateToken, createPoll);

// Auth: Vote on poll (anonymous, but must be logged in)
router.post('/:id/vote', authenticateToken, votePoll);

export default router;