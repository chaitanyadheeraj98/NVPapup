import { Request, Response } from 'express';
import mongoose from 'mongoose';
import User from '../models/User';
import Journal from '../models/Journal';
import logger from '../utils/logger'

interface AuthUser {
  id?: string | mongoose.Types.ObjectId;
  _id?: string | mongoose.Types.ObjectId;
}

interface UserDocument {
  _id: mongoose.Types.ObjectId | string;
  name?: string;
  avatar?: string;
  bio?: string;
  interests?: string[];
  papcorns?: string[];
  isOnline?: boolean;
  location?: string;
  joinDate?: Date;
  lastActive?: Date | null;
  gender?: string;
}

// Helper: normalize tag arrays into clean, unique lowercase strings
function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(
    new Set(
      tags
        .map((t: unknown) => String(t || '').trim().toLowerCase())
        .map((t: string) => t.replace(/[^\p{L}\p{N}\s-]/gu, ''))
        .map((t: string) => t.replace(/\s+/g, ' ').trim())
        .filter((t: string) => t.length >= 2)
    )
  );
}

// Build a usable avatar URL pointing at frontend assets when backend doesn't host them
function buildAvatarUrl(raw: string | undefined, hostBase: string): string {
  const avatarRaw = String(raw || '').trim();
  if (!avatarRaw) return `${hostBase.replace(/\/$/, '')}/avatars/default.svg`;
  if (avatarRaw.startsWith('http') || avatarRaw.startsWith('data:')) return avatarRaw;
  const clean = avatarRaw.replace(/^\/+/, '');
  const pathPart = clean.startsWith('avatars/') ? clean : `avatars/${clean}`;
  return `${hostBase.replace(/\/$/, '')}/${pathPart}`;
}

function computeMatchPercentage(currentInterests: string[], otherInterests: string[]): number {
  const A = new Set((currentInterests || []).map(i => String(i || '').toLowerCase()));
  const B = new Set((otherInterests || []).map(i => String(i || '').toLowerCase()));
  if (A.size === 0) return 0;
  
  // Find mutual interests (intersection of sets A and B)
  const mutual = [...A].filter(interest => B.has(interest)).length;
  
  // Calculate match percentage
  return (mutual / A.size) * 100;
}

export const getPaps = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const authUser: AuthUser = req.user as AuthUser;
    const currentUserId = authUser?.id || authUser?._id;
    if (!currentUserId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    
    // load current user's interests (for matching)
    // also load gender so we can restrict matches to opposite binary gender
    const me = await User.findById(currentUserId).lean() as UserDocument | null;
    if (!me) return res.status(404).json({ success: false, message: 'Current user not found' });
    
    const userGenderRaw = typeof me.gender === 'string' ? String(me.gender).trim().toLowerCase() : '';
    if (userGenderRaw !== 'male' && userGenderRaw !== 'female') {
      // avoid matching when current user has no explicit binary gender set
      return res.json({ success: true, data: { paps: [] } });
    }
 
    const currentInterests = normalizeTags(me.interests);
    // determine desired gender (strict male <-> female)
    const desiredGender = userGenderRaw === 'male' ? 'female' : 'male';
 
    // host base for avatar URLs: prefer FRONTEND_URL if set (frontend serves avatars)
     const hostBase =
       (process.env.FRONTEND_URL || process.env.ASSET_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
 
     // fetch other users (exclude current). cap results for safety
     const limit = Math.max(10, Math.min(Number(req.query.limit) || 50, 200));
    // only include users who have an explicit binary gender and match desiredGender
    const candidateFilter = {
      _id: { $ne: new mongoose.Types.ObjectId(String(currentUserId)) },
      gender: new RegExp(`^${desiredGender}$`, 'i')
    };
    const rawUsers: UserDocument[] = await User.find(candidateFilter)
      .select('name avatar bio interests isOnline location joinDate lastActive')
      .lean();
    // build pap entries
    const papPromises = rawUsers.map(async u => {
      // recent moods: last 5 journals -> take mood values
      const journals = await Journal.find({ userId: u._id }).sort({ date: -1 }).limit(5).select('mood').lean();
      const recentMoods = (journals || []).map(j => j.mood).slice(0, 3);

      const journalCount = await Journal.countDocuments({ userId: u._id });

      const otherInterests = normalizeTags(u.interests || u.papcorns || []);
      const matchPercentage = computeMatchPercentage(currentInterests, otherInterests);

      const avatar = buildAvatarUrl(u.avatar, hostBase);

      return {
        id: String(u._id),
        name: u.name || '',
        avatar,
        bio: u.bio || '',
        interests: Array.isArray(u.interests) ? u.interests : [],
        recentMoods,
        journalCount: typeof journalCount === 'number' ? journalCount : 0,
        matchPercentage,
        isOnline: !!u.isOnline,
        location: u.location || '',
        joinedDate: u.joinDate ? new Date(u.joinDate).toISOString() : null,
        lastActive: u.lastActive || null
      };
    });

    const papUsers = await Promise.all(papPromises);

    // sort by matchPercentage desc then by lastActive desc
    papUsers.sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) return b.matchPercentage - a.matchPercentage;
      const tb = b.lastActive ? new Date(b.lastActive).getTime() : 0;
      const ta = a.lastActive ? new Date(a.lastActive).getTime() : 0;
      return tb - ta;
    });

    return res.json({ success: true, data: { paps: papUsers.slice(0, limit) } });
  } catch (err: unknown) {
    logger.error({ message: 'Get paps error', err: err instanceof Error ? err.message : String(err) });
    return res.status(500).json({ success: false, message: 'Failed to fetch paps' });
  }
};

export default getPaps;