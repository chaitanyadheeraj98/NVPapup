import { Request, Response } from 'express';
import mongoose from 'mongoose';
import axios from 'axios';
import Journal from '../models/Journal';
import User from '../models/User';
import { extractPapcorns } from '../utils/papcornExtractor';
import { scoreJournalWithGemini } from '../utils/aiScoring';
import { deriveFromJournalAndUpsert } from './scoreCardController';
import logger from '../utils/logger';

interface MongoUpdateOperations {
  $addToSet: {
    interests: {
      $each: string[];
    };
  };
  $set?: {
    papcorns: string[];
  };
}

function isValidObjectId(id: string | undefined): boolean {
  return !!id && mongoose.Types.ObjectId.isValid(id);
}

function scoreJournalQuality(content: string): number {
  let score = 0;
  if (content.length > 200) score += 1;
  if (content.length > 500) score += 1;
  if (/\b(reflect|learn|feel|goal|challenge)\b/i.test(content)) score += 1;
  return score;
}

export const getJournals = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (!mongoose.Types.ObjectId.isValid(String(userId))) return res.status(400).json({ success: false, message: 'Invalid user ID' });

    const ownerId = new mongoose.Types.ObjectId(userId);
    const { page = 1, limit = 10, tag, mood } = req.query;

    const filter: Record<string, unknown> = { userId: ownerId };
    if (tag) filter.tags = { $in: [tag] };
    if (mood) filter.mood = mood;

    const journals = await Journal.find(filter)
      .sort({ date: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .select('-__v');

    const total = await Journal.countDocuments(filter);

    return res.json({
      success: true,
      data: {
        journals,
        pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / Number(limit)) }
      }
    });
  } catch (error) {
  logger.error('Get journals error:', error);
    return res.status(500).json({ success: false, message: 'Server error fetching journals' });
  }
};

export const createJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { title, content, mood, tags } = req.body;

    // Normalize privacy input: prefer explicit boolean isPrivate, accept legacy `privacy: 'private'|'public'`
    const isPrivate =
      typeof req.body.isPrivate === 'boolean'
        ? req.body.isPrivate
        : (typeof req.body.privacy === 'string'
            ? req.body.privacy.toLowerCase() === 'private'
            : true); // default to private

    const userId = req.user?._id || req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (!title || !content) return res.status(400).json({ success: false, message: 'Title and content are required' });

    const ownerId = new mongoose.Types.ObjectId(userId);

    let aiTags: string[] = [];
    try {
      const aiRes = await axios.post(
        `${process.env.API_BASE_URL || 'http://localhost:5001'}/api/ai/summarize`,
        { conversation: [{ role: 'user', content }] },
        { timeout: 15_000 }
      );
      aiTags = Array.isArray(aiRes.data?.tags) ? aiRes.data.tags : [];
    } catch (err) {
      logger.warn(
        'AI tag extraction failed (createJournal) - continuing',
        (err && typeof err === 'object' && 'message' in err) ? (err as Error).message : err
      );
      aiTags = [];
    }

    let papcorns = extractPapcorns(content, aiTags);
    if (papcorns.length === 0 && Array.isArray(tags) && tags.length > 0) {
      papcorns = extractPapcorns('', tags);
    }

    const journal = new Journal({
      userId: ownerId,
      title,
      content,
      mood,
      tags: Array.isArray(tags) ? tags : [],
      isPrivate: isPrivate
    });
    await journal.save();

    let qualityScore = 0;
    let qualityReasons: string[] = [];
    let qualityFlags: string[] = [];
    let scoredBy: 'gemini' | 'heuristic' = 'heuristic';

    try {
      const r = await scoreJournalWithGemini(content);
      qualityScore = r.score;
      qualityReasons = r.reasons || [];
      qualityFlags = r.flags || [];

      // If references are missing or embedding failed, treat as heuristic
      if (qualityFlags.includes('no_reference_embeddings') || qualityFlags.includes('embedding_failed')) {
        scoredBy = 'heuristic';
      } else {
        scoredBy = 'gemini';
      }
    } catch (e) {
      logger.warn('Gemini scoring failed, falling back to heuristic:', (e instanceof Error) ? e.message : e);
      // Use the improved heuristic if scoring service unavailable
      qualityScore = scoreJournalQuality(content);
      qualityReasons = ['Fallback heuristic scoring'];
      qualityFlags = [];
      scoredBy = 'heuristic';
    }

    // credits logic unchanged but now uses the new qualityScore
    let creditsToAdd = 0;
    if (qualityScore >= 3) creditsToAdd = 1;
    if (qualityScore >= 6) creditsToAdd = 2;
    if (qualityScore >= 9) creditsToAdd = 3;
    if (qualityFlags.includes('too_short') || qualityFlags.includes('spammy')) creditsToAdd = Math.min(creditsToAdd, 1);

    if (creditsToAdd > 0) {
      await User.findByIdAndUpdate(ownerId, { $inc: { journalCount: 1, journalCredits: creditsToAdd, credits: creditsToAdd } });
      await User.findByIdAndUpdate(ownerId, { $push: { walletTransactions: { type: 'earn', amount: creditsToAdd, source: 'journal' } } });
    } else {
      await User.findByIdAndUpdate(ownerId, { $inc: { journalCount: 1 } });
    }

    const interestsToAdd = papcorns.length > 0 ? papcorns : Array.isArray(tags) ? tags : [];
    const updateOps: MongoUpdateOperations = { $addToSet: { interests: { $each: interestsToAdd } } };
    if (papcorns.length > 0) updateOps.$set = { papcorns };
    await User.findByIdAndUpdate(ownerId, updateOps);

    // Fire-and-forget scorecard update
    try {
      const journalId = journal._id instanceof mongoose.Types.ObjectId ? journal._id.toString() : String(journal._id);
      deriveFromJournalAndUpsert(ownerId.toString(), journalId)
        .catch(err => logger.error('Background scorecard update failed:', err));
    } catch (scorecardError) {
      logger.error('Failed to initiate scorecard update:', scorecardError);
    }

    return res.status(201).json({
      success: true,
      message: `Journal entry created successfully${creditsToAdd ? ` (+${creditsToAdd} credit${creditsToAdd > 1 ? 's' : ''})` : ''}`,
      data: { journal, papcorns, qualityScore, qualityReasons, qualityFlags, creditsToAdd, scoredBy }
    });
  } catch (error) {
  logger.error('Create journal error:', error);
    return res.status(500).json({ success: false, message: 'Server error creating journal entry' });
  }
};

export const getJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const userId = req.user?._id || req.user?.id;
    const { id } = req.params;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    const ownerId = new mongoose.Types.ObjectId(userId);

    const journal = await Journal.findOne({ _id: id, userId: ownerId }).select('-__v').lean();
    if (!journal) return res.status(404).json({ success: false, message: 'Journal not found' });
    return res.json({ success: true, data: { journal } });
    } catch (error) {
    logger.error('Get journal error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const updateJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { id } = req.params;
    const { title, content, mood, tags, isPrivate } = req.body;
    const userId = req.user?._id || req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    const ownerId = new mongoose.Types.ObjectId(userId);

    interface JournalUpdate {
      title?: string;
      content?: string;
      mood?: string;
      tags?: string[];
      isPrivate?: boolean;
    }

    const update: JournalUpdate = {
      ...(title && { title }),
      ...(content && { content }),
      ...(mood && { mood }),
      ...(tags && { tags: Array.isArray(tags) ? tags : [] }),
      ...(isPrivate !== undefined && { isPrivate })
    };

    const journal = await Journal.findOneAndUpdate({ _id: id, userId: ownerId }, update, { new: true, runValidators: true }).select('-__v');
    if (!journal) return res.status(404).json({ success: false, message: 'Journal entry not found' });

    try {
      let aiTags: string[] = [];
      try {
        const aiRes = await axios.post(
          `${process.env.API_BASE_URL || 'http://localhost:5001'}/api/ai/summarize`,
          { conversation: [{ role: 'user', content: journal.content }] },
          { timeout: 15_000 }
        );
        aiTags = Array.isArray(aiRes.data?.tags) ? aiRes.data.tags : [];
      } catch {
        aiTags = [];
      }

      let papcorns = extractPapcorns(journal.content, aiTags);
      if (papcorns.length === 0 && Array.isArray(journal.tags) && journal.tags.length > 0) {
        papcorns = extractPapcorns('', journal.tags);
      }

      const interestsToAdd = papcorns.length > 0 ? papcorns : Array.isArray(journal.tags) ? journal.tags : [];
      const updateOps: MongoUpdateOperations = { $addToSet: { interests: { $each: interestsToAdd } } };
      if (papcorns.length > 0) updateOps.$set = { papcorns };
      await User.findByIdAndUpdate(ownerId, updateOps);
    } catch (papErr) {
      logger.warn('Failed to update papcorns on journal update (non-fatal):', papErr);
    }

    try {
      const journalId = journal._id instanceof mongoose.Types.ObjectId ? journal._id.toString() : String(journal._id);
      deriveFromJournalAndUpsert(ownerId.toString(), journalId)
        .catch(err => logger.error('Background scorecard update failed:', err));
      } catch (scoreErr) {
        logger.error('Failed to initiate background scorecard update:', scoreErr);
    }

    return res.json({ success: true, message: 'Journal entry updated successfully', data: { journal } });
    } catch (error) {
    logger.error('Update journal error:', error);
    return res.status(500).json({ success: false, message: 'Server error updating journal entry' });
  }
};

export const deleteJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { id } = req.params;
    const userId = req.user?._id || req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    const ownerId = new mongoose.Types.ObjectId(userId);

    const journal = await Journal.findOneAndDelete({ _id: id, userId: ownerId });
    if (!journal) return res.status(404).json({ success: false, message: 'Journal entry not found' });

    await User.findByIdAndUpdate(ownerId, { $inc: { journalCount: -1 } });
    return res.json({ success: true, message: 'Journal entry deleted successfully' });
  } catch (error) {
    logger.error('Delete journal error:', error);
    return res.status(500).json({ success: false, message: 'Server error deleting journal entry' });
  }
};

export const submitJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    if (!req.user || !req.user._id) return res.status(401).json({ message: 'Unauthorized' });
    const userId = req.user._id;
    const ownerId = new mongoose.Types.ObjectId(userId);
    const user = await User.findByIdAndUpdate(ownerId, { $inc: { journalCredits: 1, journalCount: 1 } }, { new: true });
    return res.status(201).json({ message: 'Journal submitted', journalCredits: user?.journalCredits });
  } catch (error) {
    logger.error('submitJournal error:', error);
    return res.status(500).json({ message: 'Failed to submit journal' });
  }
};

export const getJournalStats = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) return res.status(400).json({ success: false, message: 'Invalid user ID' });

    const ownerId = new mongoose.Types.ObjectId(userId);
    const journals = await Journal.find({ userId: ownerId }).select('date mood content');
    const totalEntries = journals.length;

    const dates = journals.map(j => new Date(j.date).setHours(0,0,0,0)).sort((a,b) => b - a);
    let streak = 0;
    const current = new Date();
    current.setHours(0,0,0,0);
    for (let i = 0; i < dates.length; i++) {
      if (dates[i] === current.getTime()) {
        streak++; current.setDate(current.getDate() - 1);
      } else if (dates[i] === current.getTime() - 86400000) {
        streak++; current.setDate(current.getDate() - 1);
      } else {
        break;
      }
    }

    const totalWords = journals.reduce((acc, j) => acc + (j.content ? j.content.split(/\s+/).filter(Boolean).length : 0), 0);

    const MOOD_SCORES: Record<string, number> = { excited:5, happy:4, neutral:3, anxious:2, sad:1 };
    const moodScores = journals.map(j => (typeof j.mood === 'number') ? j.mood : (MOOD_SCORES[String(j.mood || 'neutral').toLowerCase()] ?? 3));
    let moodPercent: number | null = null;
    if (moodScores.length > 0) {
      const avgScore = moodScores.reduce((a,b) => a + b, 0) / moodScores.length;
      moodPercent = Math.round(((avgScore - 1) / 4) * 100);
    }

    const moodBreakdown = journals.reduce<Record<string, number>>((acc, j) => {
      const key = String(j.mood || 'neutral').toLowerCase();
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    return res.json({ success: true, data: { totalEntries, dayStreak: streak, totalWords, avgMood: moodPercent ?? 0, moodPercent, moodBreakdown } });
  } catch (error) {
    logger.error('getJournalStats error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch journal stats' });
  }
};
