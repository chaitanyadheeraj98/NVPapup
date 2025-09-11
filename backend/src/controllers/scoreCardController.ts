/**
 * Scorecard Pipeline - README
 * 
 * Integration Flow:
 * 1. User writes journal content in chat interface
 * 2. Frontend calls /api/ai/summarize to get AI summary
 * 3. User saves journal via POST to /api/journal
 * 4. Backend automatically calls deriveFromJournalAndUpsert in the same request
 * 5. Scorecard is updated based on journal content signals
 * 
 * The scorecard update is completely transparent to the user - there is no UI
 * component that displays or interacts with the scorecard data. This is an
 * internal-only feature for future recommendation improvements.
 */

import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Journal from '../models/Journal';
import UserScorecard from '../models/UserScorecard';
import {
  extractSignals,
  extractSignalsAI,
  applyDeltas,
  createDefaultScorecard
} from '../services/scoreEngine';
import logger from '../utils/logger';

/**
 * Derive scorecard signals from journal content and upsert to database
 */
export async function deriveFromJournalAndUpsert(
  reqUserId: string,
  journalId: string
): Promise<void> {
  try {
    if (!reqUserId || !journalId) {
  logger.error({ message: 'Invalid params for scorecard update', reqUserId: !!reqUserId, journalId: !!journalId });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(reqUserId) || !mongoose.Types.ObjectId.isValid(journalId)) {
  logger.error({ message: 'Invalid ObjectIds for scorecard update', validUserId: mongoose.Types.ObjectId.isValid(reqUserId), validJournalId: mongoose.Types.ObjectId.isValid(journalId) });
      return;
    }

    const journal = await Journal.findById(journalId);
    if (!journal) {
  logger.error({ message: 'Journal not found for scorecard update', journalId });
      return;
    }

    // Ensure the journal belongs to the user
    const journalUserId = journal.userId?.toString?.() ?? String(journal.userId);
    if (journalUserId !== reqUserId) {
  logger.error({ message: 'User ID mismatch in scorecard update', journalUserId, reqUserId });
      return;
    }

    const journalText = journal.content || '';
  logger.info({ message: 'Extracting signals from journal', journalId, length: String(journalText.length) });

    const useAI = process.env.USE_AI_SCORE_ENGINE === 'true';
    let signals: Partial<Record<string, unknown>> = {};
    if (useAI) {
      try {
        signals = await extractSignalsAI(journalText);
      } catch (err) {
  logger.error({ message: 'AI extractor failed, falling back to rule-based', err });
        signals = extractSignals(journalText);
      }
    } else {
      signals = extractSignals(journalText);
    }

    // Query/create scorecard using ObjectId
    const userObjectId = new mongoose.Types.ObjectId(reqUserId);
    let userScorecard = await UserScorecard.findOne({ user_id: userObjectId });

    if (!userScorecard) {
  logger.info({ message: `Creating new scorecard for user`, userId: reqUserId });
      userScorecard = new UserScorecard({
        user_id: userObjectId,
        scorecard: createDefaultScorecard(),
        provenance: {
          entry_count: 0,
          last_updated_at: new Date(),
          model_version: useAI ? 'ai-v1' : 'rule-v1'
        }
      });
    }

    const lastUpdated = userScorecard.provenance?.last_updated_at ?? null;

    // Apply signals
    const updatedScorecard = applyDeltas(userScorecard.scorecard, signals, lastUpdated);

    userScorecard.scorecard = updatedScorecard;
    userScorecard.provenance.entry_count = (userScorecard.provenance.entry_count || 0) + 1;
    userScorecard.provenance.last_updated_at = new Date();
    userScorecard.provenance.model_version = useAI ? 'ai-v1' : 'rule-v1';

    await userScorecard.save();
  logger.info({ message: 'Scorecard updated for user', userId: reqUserId, entry: userScorecard.provenance.entry_count });
  } catch (error) {
  logger.error({ message: 'Error updating scorecard', err: error });
    // fire-and-forget: no throw
  }
}

/**
 * Admin-only endpoint to manually recompute a scorecard
 */
export const recomputeScorecard = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const adminId = req.user?._id || req.user?.id;
    if (!adminId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const isAdmin = await isAdminUser(String(adminId));
    if (!isAdmin) return res.status(403).json({ success: false, message: 'Forbidden' });

    const { userId, journalId } = req.body;
    if (!userId || !journalId) return res.status(400).json({ success: false, message: 'userId and journalId required' });

    await deriveFromJournalAndUpsert(userId, journalId);
    return res.json({ success: true, message: 'Scorecard recomputation triggered' });
  } catch (error) {
  logger.error({ message: 'recomputeScorecard error', err: error });
    return res.status(500).json({ success: false, message: 'Server error during recompute' });
  }
};

/**
 * Retrieve scorecard for authenticated user
 */
interface AuthenticatedUser {
  _id?: string;
  id?: string;
}
export const getScorecard = async (req: Request, res: Response) => {
  try {
    const userId = (req.user as AuthenticatedUser)?._id || (req.user as AuthenticatedUser)?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const userScorecard = await UserScorecard.findOne({ user_id: userObjectId }).select('scorecard provenance updatedAt createdAt');
    if (!userScorecard) return res.status(404).json({ success: false, message: 'Scorecard not found' });

    return res.json({ success: true, data: { scorecard: userScorecard.scorecard, provenance: userScorecard.provenance, createdAt: userScorecard.createdAt, updatedAt: userScorecard.updatedAt } });
  } catch (error) {
  logger.error({ message: 'getScorecard error', err: error });
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

async function isAdminUser(userId: string): Promise<boolean> {
  try {
    const adminUsers = process.env.ADMIN_USERS?.split(',') || [];
    return adminUsers.includes(userId);
  } catch (error) {
  logger.error({ message: 'isAdminUser error', err: error });
    return false;
  }
}