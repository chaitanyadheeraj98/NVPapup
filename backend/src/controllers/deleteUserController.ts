import { Request, Response } from 'express';
import User from '../models/User';
import Journal from '../models/Journal';
import ChatMessage from '../models/ChatMessage';
import logger from '../utils/logger';

// Delete user and all related data
export const deleteUserAccount = async (req: Request, res: Response) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, message: 'Unauthorized: User not authenticated' });
    }
    const userId = req.user.id;

    // Delete all journals by this user
    await Journal.deleteMany({ userId });

    // Delete all chat messages sent by this user (if sender is userId or email)
    await ChatMessage.deleteMany({ sender: userId });
    await ChatMessage.deleteMany({ sender: req.user.email }); // fallback if sender is email

    // Delete the user account
    await User.findByIdAndDelete(userId);

    res.json({ success: true, message: 'Account and all user data deleted.' });
  } catch (error) {
    logger.error('Delete account error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete account.' });
  }
};
