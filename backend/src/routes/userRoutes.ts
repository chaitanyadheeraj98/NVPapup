import { Router } from 'express';
import { getUserProfile, updateUserProfile } from '../controllers/userController';
import { deleteUserAccount } from '../controllers/deleteUserController';
import { getScorecard } from '../controllers/scoreCardController';
import { authenticateToken } from '../middleware/auth';
import User from '../models/User';
import logger from '../utils/logger';

const router = Router();

// Get user profile
router.get('/profile', authenticateToken, getUserProfile);

// Update user profile

// Delete user profile and all related data
router.delete('/profile', authenticateToken, deleteUserAccount);

router.put('/profile', authenticateToken, updateUserProfile);

router.get('/scorecard', authenticateToken, getScorecard);

// Get match progress for the authenticated user
interface AuthenticatedUser {
  id?: string;
  _id?: string;
  // add other properties if needed
}

router.get('/match-progress', authenticateToken, async (req, res) => {
  try {
    // Normalize user id: accept either 'id' or '_id'
    const authUser = req.user as AuthenticatedUser;
    const userId = authUser?.id || authUser?._id;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized: User not authenticated' });
    }

    // Fetch user and select progress fields
    const dbUser = await User.findById(userId).select('journalCredits creditsToMatch matchProgress');
    if (!dbUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Prevent caching
    res.set('Cache-Control', 'no-store');

    // Respond with progress data
    res.json({
      journalCredits: dbUser.journalCredits,
      creditsToMatch: dbUser.creditsToMatch,
      matchProgress: dbUser.matchProgress
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;