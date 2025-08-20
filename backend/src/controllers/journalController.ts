import { Request, Response } from 'express';
import mongoose from 'mongoose';
import axios from 'axios';
import Journal from '../models/Journal';
import User from '../models/User';
import { extractPapcorns } from '../utils/papcornExtractor';
import { scoreJournalWithGemini } from '../utils/aiScoring';
import { deriveFromJournalAndUpsert } from './scoreCardController';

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

// Helper to check for valid MongoDB ObjectId
function isValidObjectId(id: string | undefined): boolean {
  return !!id && mongoose.Types.ObjectId.isValid(id);
}

// Heuristic fallback scoring
function scoreJournalQuality(content: string): number {
  let score = 0;
  if (content.length > 200) score += 1;
  if (content.length > 500) score += 1;
  if (/\b(reflect|learn|feel|goal|challenge)\b/i.test(content)) score += 1;
  return score;
}

// Get all journal entries for user
export const getJournals = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (!mongoose.Types.ObjectId.isValid(String(userId))) {
      return res.status(400).json({ success: false, message: 'Invalid user ID', userId });
    }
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
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit))
        }
      }
    });
  } catch (error) {
    console.error('Get journals error:', error);
    return res.status(500).json({ success: false, message: 'Server error fetching journals' });
  }
};

// Create new journal entry
export const createJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { title, content, mood, tags, isPrivate } = req.body;
    const userId = req.user?._id || req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'Title and content are required' });
    }
    const ownerId = new mongoose.Types.ObjectId(userId);

    // 1. Try to get AI tags from summarize endpoint (best-effort)
    let aiTags: string[] = [];
    try {
      const aiRes = await axios.post(
        `${process.env.API_BASE_URL || 'http://localhost:5001'}/api/ai/summarize`,
        { conversation: [{ role: 'user', content }] },
        { timeout: 15_000 }
      );
      aiTags = Array.isArray(aiRes.data?.tags) ? aiRes.data.tags : [];
    } catch (err) {
      console.warn('AI tag extraction failed (createJournal) - continuing with fallback tags', err);
      aiTags = [];
    }

    // 2. Build papcorns: prefer AI, fallback to normalized frontend tags
    let papcorns = extractPapcorns(content, aiTags);
    if (papcorns.length === 0 && Array.isArray(tags) && tags.length > 0) {
      papcorns = extractPapcorns('', tags);
    }

    // 3. Save journal
    const journal = new Journal({
      userId: ownerId,
      title,
      content,
      mood,
      tags: Array.isArray(tags) ? tags : [],
      isPrivate: isPrivate !== undefined ? isPrivate : true
    });
    await journal.save();

    // 4. Quality scoring (Gemini preferred, fallback heuristic)
    let qualityScore = 0;
    let qualityReasons: string[] = [];
    let qualityFlags: string[] = [];
    let scoredBy: 'gemini' | 'heuristic' = 'heuristic';
    try {
      const r = await scoreJournalWithGemini(content);
      qualityScore = r.score;
      qualityReasons = r.reasons || [];
      qualityFlags = r.flags || [];
      scoredBy = 'gemini';
    } catch (e) {
      console.warn('Gemini scoring failed, using heuristic:', e);
      qualityScore = scoreJournalQuality(content);
      scoredBy = 'heuristic';
    }

    // 5. Wallet/credits update
    let creditsToAdd = 0;
    if (qualityScore >= 3) creditsToAdd = 1;
    if (qualityScore >= 6) creditsToAdd = 2;
    if (qualityScore >= 9) creditsToAdd = 3;
    if (qualityFlags.includes('too_short') || qualityFlags.includes('spammy')) {
      creditsToAdd = Math.min(creditsToAdd, 1);
    }

    if (creditsToAdd > 0) {
      await User.findByIdAndUpdate(ownerId, {
        $inc: { journalCount: 1, journalCredits: creditsToAdd, credits: creditsToAdd }
      });
    await User.findByIdAndUpdate(ownerId, {
      $push: {
        walletTransactions: {
          type: 'earn',
          amount: creditsToAdd,
          source: 'journal'
        }
      }
    });
    } else {
      await User.findByIdAndUpdate(ownerId, { $inc: { journalCount: 1 } });
    }

    // 6. Persist interests/papcorns:
    // - Always $addToSet interests from papcorns (or frontend tags fallback)
    // - Only $set papcorns when papcorns (AI-derived or fallback normalized tags) are non-empty
    const interestsToAdd = papcorns.length > 0 ? papcorns : Array.isArray(tags) ? tags : [];
    const updateOps: MongoUpdateOperations = {
      $addToSet: { interests: { $each: interestsToAdd } }
    };
    if (papcorns.length > 0) updateOps.$set = { papcorns };
    await User.findByIdAndUpdate(ownerId, updateOps);

    // 7. Fire-and-forget: update scorecard/embeddings
    try {
      const journalId = journal._id instanceof mongoose.Types.ObjectId ? journal._id.toString() : String(journal._id);
      deriveFromJournalAndUpsert(ownerId.toString(), journalId).catch(err => console.error('Background scorecard update failed:', err));
    } catch (scorecardError) {
      console.error('Failed to initiate scorecard update:', scorecardError);
    }

    return res.status(201).json({
      success: true,
      message: `Journal entry created successfully${creditsToAdd ? ` (+${creditsToAdd} credit${creditsToAdd > 1 ? 's' : ''})` : ''}`,
      data: { journal, papcorns, qualityScore, qualityReasons, qualityFlags, creditsToAdd, scoredBy }
    });
  } catch (error) {
    console.error('Create journal error:', error);
    return res.status(500).json({ success: false, message: 'Server error creating journal entry' });
  }
};

// Get single journal entry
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
    console.error('Get journal error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Update journal entry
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
      mood?: string | number;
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
    
    if (!journal) {
      return res.status(404).json({ success: false, message: 'Journal entry not found' });
    }
    
    // Recompute papcorns for this user based on updated journal
    try {
      // Attempt AI tags first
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

      // Prefer AI-derived papcorns, fallback to journal.tags
      let papcorns = extractPapcorns(journal.content, aiTags);
      if (papcorns.length === 0 && Array.isArray(journal.tags) && journal.tags.length > 0) {
        papcorns = extractPapcorns('', journal.tags);
      }

      const interestsToAdd = papcorns.length > 0 ? papcorns : Array.isArray(journal.tags) ? journal.tags : [];
      const updateOps: MongoUpdateOperations = { $addToSet: { interests: { $each: interestsToAdd } } };
      if (papcorns.length > 0) updateOps.$set = { papcorns };
      await User.findByIdAndUpdate(ownerId, updateOps);
    } catch (papErr) {
      console.warn('Failed to update papcorns on journal update (non-fatal):', papErr);
    }

    // Recompute scorecard in background
    try {
      const journalId = journal._id instanceof mongoose.Types.ObjectId ? journal._id.toString() : String(journal._id);
      deriveFromJournalAndUpsert(ownerId.toString(), journalId).catch(err => console.error('Background scorecard update failed:', err));
    } catch (scoreErr) {
      console.error('Failed to initiate background scorecard update:', scoreErr);
    }

    return res.json({ success: true, message: 'Journal entry updated successfully', data: { journal } });
  } catch (error) {
    console.error('Update journal error:', error);
    return res.status(500).json({ success: false, message: 'Server error updating journal entry' });
  }
};

// Delete journal entry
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
    console.error('Delete journal error:', error);
    return res.status(500).json({ success: false, message: 'Server error deleting journal entry' });
  }
};

// Submit journal (simple increment)
export const submitJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    if (!req.user || !req.user._id) return res.status(401).json({ message: 'Unauthorized' });
    const userId = req.user._id;
    const ownerId = new mongoose.Types.ObjectId(userId);
    const user = await User.findByIdAndUpdate(ownerId, { $inc: { journalCredits: 1, journalCount: 1 } }, { new: true });
    return res.status(201).json({ message: 'Journal submitted', journalCredits: user?.journalCredits });
  } catch (error) {
    console.error('submitJournal error:', error);
    return res.status(500).json({ message: 'Failed to submit journal' });
  }
};

// Get journal statistics
export const getJournalStats = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }
    const ownerId = new mongoose.Types.ObjectId(userId);

    const journals = await Journal.find({ userId: ownerId }).select('date mood content');
    const totalEntries = journals.length;

    // Day streak calculation
    const dates = journals
      .map(j => new Date(j.date).setHours(0, 0, 0, 0))
      .sort((a, b) => b - a);
    let streak = 0;
    const current = new Date();
    current.setHours(0, 0, 0, 0);
    for (let i = 0; i < dates.length; i++) {
      if (dates[i] === current.getTime()) {
        streak++;
        current.setDate(current.getDate() - 1);
      } else if (dates[i] === current.getTime() - 86400000) {
        streak++;
        current.setDate(current.getDate() - 1);
      } else {
        break;
      }
    }

    // Total words
    const totalWords = journals.reduce(
      (acc, j) => acc + (j.content ? j.content.split(/\s+/).filter(Boolean).length : 0),
      0
    );

    // Mood percent calculation
    const MOOD_SCORES: Record<string, number> = {
      excited: 5,
      happy: 4,
      neutral: 3,
      anxious: 2,
      sad: 1
    };

    const moodScores = journals.map(j => {
      if (typeof j.mood === 'number') return j.mood;
      const key = String(j.mood || 'neutral').toLowerCase();
      return MOOD_SCORES[key] ?? 3;
    });

    let moodPercent: number | null = null;
    if (moodScores.length > 0) {
      const avgScore = moodScores.reduce((a, b) => a + b, 0) / moodScores.length;
      moodPercent = Math.round(((avgScore - 1) / 4) * 100);
    }

    const moodBreakdown = journals.reduce<Record<string, number>>((acc, j) => {
      const key = String(j.mood || 'neutral').toLowerCase();
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    return res.json({
      success: true,
      data: {
        totalEntries,
        dayStreak: streak,
        totalWords,
        avgMood: moodPercent ?? 0,
        moodPercent,
        moodBreakdown
      }
    });
  } catch (error) {
    console.error('getJournalStats error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch journal stats' });
  }
};
