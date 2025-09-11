// backend/src/routes/papslistRoutes.ts
import { Router, Request, Response } from 'express';
import PapsList from '../models/PapsList';
import { authenticateToken } from '../middleware/auth';
import { IUser } from '../models/User';
import logger from '../utils/logger';

// NOTE: auth.ts already augments Express' Request with `user?: IUser`.
// Do NOT redefine a different shape here (like `{ id: string }`), or TS will complain.

const router = Router();

router.use(authenticateToken);

/**
 * GET /api/papslist
 * Return saved paps for authenticated user
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const user = req.user as IUser | undefined;
    const userId = user?._id?.toString();
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const paps = await PapsList.find({ ownerUserId: userId }).sort({ updatedAt: -1 });
    return res.json({ data: paps });
  } catch (err) {
    logger.error('GET /api/papslist error', err);
    return res.status(500).json({ message: 'Failed to fetch paps' });
  }
});

/**
 * POST /api/papslist
 * Upsert a pap into the authenticated user's list
 * Accepts: { contactUserId, name, avatar?, bio?, interests?, mutualInterests?, recentMoods?, journalCount?, matchPercentage?, isOnline?, location?, joinedDate? }
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const user = req.user as IUser | undefined;
    const userId = user?._id?.toString();
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const {
      contactUserId,
      name,
      avatar,
      bio,
      interests,
      mutualInterests,
      recentMoods,
      journalCount,
      matchPercentage,
      isOnline,
      location,
      joinedDate,
    } = req.body ?? {};

    if (!contactUserId || !name) {
      return res.status(400).json({ message: 'contactUserId and name are required' });
    }

    const updated = await PapsList.findOneAndUpdate(
      { ownerUserId: userId, contactUserId: String(contactUserId) },
      {
        ownerUserId: userId,
        contactUserId: String(contactUserId),
        name: String(name).trim(),
        avatar: avatar ? String(avatar).trim() : undefined,
        bio: bio ? String(bio).trim() : undefined,

        // keep both; UI uses mutualInterests primarily
        interests: Array.isArray(interests) ? interests.map(String) : [],
        mutualInterests: Array.isArray(mutualInterests) ? mutualInterests.map(String) : [],

        recentMoods: Array.isArray(recentMoods) ? recentMoods.map(String) : [],
        journalCount: typeof journalCount === 'number' ? journalCount : undefined,
        matchPercentage: typeof matchPercentage === 'number' ? matchPercentage : undefined,
        isOnline: typeof isOnline === 'boolean' ? isOnline : undefined,
        location: location ? String(location).trim() : undefined,
        joinedDate: joinedDate ? String(joinedDate).trim() : undefined,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({ data: updated });
  } catch (err) {
    logger.error('POST /api/papslist error', err);
    return res.status(500).json({ message: 'Failed to add pap' });
  }
});

/**
 * DELETE /api/papslist/:contactUserId
 * Remove a pap from the authenticated user's list
 */
router.delete('/:contactUserId', async (req: Request, res: Response) => {
  try {
    const user = req.user as IUser | undefined;
    const userId = user?._id?.toString();
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const { contactUserId } = req.params;
    if (!contactUserId) {
      return res.status(400).json({ message: 'contactUserId required' });
    }

    await PapsList.findOneAndDelete({ ownerUserId: userId, contactUserId: String(contactUserId) });
    return res.json({ ok: true });
  } catch (err) {
    logger.error('DELETE /api/papslist error', err);
    return res.status(500).json({ message: 'Failed to remove pap' });
  }
});

export default router;
