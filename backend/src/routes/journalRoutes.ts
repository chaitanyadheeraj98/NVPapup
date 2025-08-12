import { Router } from 'express';
import { 
  getJournals, 
  createJournal, 
  getJournal, 
  updateJournal, 
  deleteJournal
} from '../controllers/journalController';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Journal submission route
router.post('/', authenticateToken, createJournal); // <-- This is your main journal submission route

// Journal CRUD operations
router.get('/', authenticateToken, getJournals);           // GET /api/journal
router.get('/:id', authenticateToken, getJournal);         // GET /api/journal/:id
router.put('/:id', authenticateToken, updateJournal);      // PUT /api/journal/:id
router.delete('/:id', authenticateToken, deleteJournal);   // DELETE /api/journal/:id

export default router;