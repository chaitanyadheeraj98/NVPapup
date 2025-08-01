import User from '../models/User';
import { Request, Response } from 'express';

export const getMatches = async (req: Request, res: Response) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized: user not found in request' });
    }
    const currentUserId = req.user.id;
    const currentUser = await User.findById(currentUserId);
    if (!currentUser) {
      return res.status(404).json({ error: 'Current user not found' });
    }

    const users = await User.find({ _id: { $ne: currentUserId } });

    // Example: match by shared interests
    const currentUserInterests = Array.isArray(currentUser.interests) ? currentUser.interests : [];
    const matches = users.map(user => {
      const userInterests = Array.isArray(user.interests) ? user.interests : [];
      const mutualInterests = userInterests.filter(i => currentUserInterests.includes(i));
      const matchPercentage = currentUserInterests.length
        ? Math.round((mutualInterests.length / currentUserInterests.length) * 100)
        : 0;
      return {
        id: user._id,
        name: user.name,
        avatar: user.avatar,
        bio: user.bio,
        matchPercentage,
        mutualInterests,
      };
    });

    res.json({ matches });
  } catch (error) {
    console.error('Get matches error:', error);
    res.status(500).json({ error: 'Server error fetching matches' });
  }
};