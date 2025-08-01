import { Request, Response } from 'express';
import User from '../models/User';
import Journal from '../models/Journal';

// Helper to calculate match percentage and mutual interests
function getMatchInfo(currentUserInterests: string[], otherUserInterests: string[]) {
  const mutualInterests = currentUserInterests.filter(interest =>
    otherUserInterests.includes(interest)
  );
  const matchPercentage =
    currentUserInterests.length === 0
      ? 0
      : Math.round((mutualInterests.length / currentUserInterests.length) * 100);
  return { mutualInterests, matchPercentage };
}

export const getPaps = async (req: Request, res: Response) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, message: 'Unauthorized: User not found in request' });
    }
    const currentUserId = req.user.id;
    const currentUser = await User.findById(currentUserId).select('interests');
    if (!currentUser) {
      return res.status(404).json({ success: false, message: 'Current user not found' });
    }

    // Fetch all users except the current user
    const users = await User.find({ _id: { $ne: currentUserId } }).select(
      'name avatar bio interests isOnline location joinDate'
    );

    // For each user, get recent moods and journal count
    const papUsers = await Promise.all(
      users.map(async user => {
        // Get recent moods (last 5 journals)
        const journals = await Journal.find({ userId: user._id })
          .sort({ date: -1 })
          .limit(5)
          .select('mood');
        const recentMoods = journals.map(j => j.mood);

        // Get journal count
        const journalCount = await Journal.countDocuments({ userId: user._id });

        // Calculate mutual interests and match percentage
        const { mutualInterests, matchPercentage } = getMatchInfo(
          currentUser.interests,
          user.interests
        );

        return {
          id: user._id,
          name: user.name,
          avatar: user.avatar,
          bio: user.bio,
          interests: user.interests,
          recentMoods,
          journalCount,
          matchPercentage,
          isOnline: user.isOnline,
          location: user.location,
          joinedDate: user.joinDate,
          mutualInterests,
        };
      })
    );

    res.json({ success: true, data: { paps: papUsers } });
  } catch (error) {
    console.error('Get paps error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch paps' });
  }
};