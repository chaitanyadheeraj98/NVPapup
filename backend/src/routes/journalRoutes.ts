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

// All other journal routes require authentication
router.use(authenticateToken);

// Journal CRUD operations
router.get('/', getJournals);           // GET /api/journal
router.post('/', createJournal);        // POST /api/journal
router.get('/:id', getJournal);         // GET /api/journal/:id
router.put('/:id', updateJournal);      // PUT /api/journal/:id
router.delete('/:id', deleteJournal);   // DELETE /api/journal/:id

export default router;