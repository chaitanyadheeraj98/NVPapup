import { Router } from 'express';
import {
  getJournals,
  createJournal,
  getJournal,
  updateJournal,
  deleteJournal,
  getJournalStats,
} from '../controllers/journalController';
import { authenticateToken } from '../middleware/auth'; // keep your middleware name if it's correct

const router = Router();

// Journal submission route
router.post('/', authenticateToken, createJournal);

// Put specific routes BEFORE param routes
router.get('/stats', authenticateToken, getJournalStats);
router.get('/', authenticateToken, getJournals);

// Constrain :id to a Mongo ObjectId so "stats" never matches it
router.get('/:id([0-9a-fA-F]{24})', authenticateToken, getJournal);
router.put('/:id([0-9a-fA-F]{24})', authenticateToken, updateJournal);
router.delete('/:id([0-9a-fA-F]{24})', authenticateToken, deleteJournal);

export default router;