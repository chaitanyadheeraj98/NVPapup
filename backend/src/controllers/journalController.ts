import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Journal from '../models/Journal';
import User from '../models/User';
import axios from 'axios';
import { extractPapcorns } from '../utils/papcornExtractor';
import { scoreJournalWithGemini } from '../utils/aiScoring';
import { deriveFromJournalAndUpsert } from './scoreCardController';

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
    console.log('req.user:', req.user);
    const userId = req.user?._id || req.user?.id;
    console.log('userId:', userId);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    // Defensive check for valid ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID', userId });
    }
    const ownerId = new mongoose.Types.ObjectId(userId);
    const { page = 1, limit = 10, tag, mood } = req.query;

    // Build filter
    const filter: Record<string, unknown> = { userId: ownerId };
    if (tag) filter.tags = { $in: [tag] };
    if (mood) filter.mood = mood;

    const journals = await Journal.find(filter)
      .sort({ date: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .select('-__v');

    const total = await Journal.countDocuments(filter);

    res.json({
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
    res.status(500).json({
      success: false,
      message: 'Server error fetching journals'
    });
  }
};

// Create new journal entry
export const createJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { title, content, mood, tags, isPrivate } = req.body;
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    const ownerId = new mongoose.Types.ObjectId(userId);

    // Validation
    if (!title || !content) {
      return res.status(400).json({
        success: false,
        message: 'Title and content are required'
      });
    }

    // 1. Get AI tags from summarizeConversation endpoint
    let aiTags: string[] = [];
    try {
      const aiRes = await axios.post(
        `${process.env.API_BASE_URL || 'http://localhost:5000'}/api/ai/summarize`,
        { conversation: [{ role: 'user', content }] }
      );
      const data = aiRes.data as { tags?: string[] };
      aiTags = data.tags || [];
    } catch (err) {
      console.error('AI tag extraction failed:', err);
      aiTags = [];
    }

    // 2. Combine with extractPapcorns
    const papcorns = extractPapcorns(content, aiTags);

    const journal = new Journal({
      userId: ownerId,
      title,
      content,
      mood,
      tags: Array.isArray(tags) ? tags : [],
      isPrivate: isPrivate !== undefined ? isPrivate : true
    });

    await journal.save();

    // --- Quality scoring: Gemini first, fallback to heuristic ---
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
      console.error('Gemini scoring failed, using heuristic:', e);
      qualityScore = scoreJournalQuality(content);
      scoredBy = 'heuristic';
    }

    // Map score → credits
    let creditsToAdd = 0;
    if (qualityScore >= 3) creditsToAdd = 1;
    if (qualityScore >= 6) creditsToAdd = 2;
    if (qualityScore >= 9) creditsToAdd = 3;

    // Anti-abuse clamps
    if (qualityFlags.includes('too_short') || qualityFlags.includes('spammy')) {
      creditsToAdd = Math.min(creditsToAdd, 1);
    }

    // Persist the score on the journal
    await Journal.findByIdAndUpdate(journal._id, {
      $set: { qualityScore, qualityFlags, qualityReasons, scoredBy }
    });

    // --- Wallet update: increment credits and push transaction ---
    if (creditsToAdd > 0) {
      // First, increment credits and other counters
      await User.findByIdAndUpdate(ownerId, {
        $inc: { journalCount: 1, journalCredits: creditsToAdd, credits: creditsToAdd }
      });

      // Then, fetch the updated user to get the correct balance
      const updatedUser = await User.findById(ownerId);
  
      // Now push the wallet transaction with the correct balanceAfter
      await User.findByIdAndUpdate(ownerId, {
        $push: {
          walletTransactions: {
            type: 'earn',
            amount: creditsToAdd,
            source: 'journal',
            refId: journal._id instanceof mongoose.Types.ObjectId ? journal._id.toString() : journal._id,
            note: `Journal: ${title}`,
            balanceAfter: updatedUser?.credits ?? creditsToAdd,
            createdAt: new Date()
          }
        }
      });
    } else {
      // Still increment journalCount for stats
      await User.findByIdAndUpdate(ownerId, { $inc: { journalCount: 1 } });
    }

    // 3. Save papcorns to user profile/interests
    await User.findByIdAndUpdate(ownerId, {
      $addToSet: { interests: { $each: papcorns } }
    });

    // --- NEW: Update user scorecard based on journal content ---
    try {
      // Fix: Ensure journal._id is properly cast to string
      const journalId = journal._id instanceof mongoose.Types.ObjectId 
        ? journal._id.toString() 
        : String(journal._id);
      const ownerIdString = ownerId.toString();
      
      // Fire-and-forget - don't await
      deriveFromJournalAndUpsert(ownerIdString, journalId)
        .catch(err => console.error('Background scorecard update failed:', err));
    } catch (scorecardError) {
      // Ensure errors in scorecard update never affect the primary journal flow
      console.error('Failed to initiate scorecard update:', scorecardError);
    }

    res.status(201).json({
      success: true,
      message: `Journal entry created successfully${creditsToAdd ? ` (+${creditsToAdd} credit${creditsToAdd > 1 ? 's' : ''})` : ''}`,
      data: { journal, papcorns, qualityScore, qualityReasons, qualityFlags, creditsToAdd }
    });

  } catch (error) {
    console.error('Create journal error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating journal entry'
    });
  }
};

// Get single journal entry
export const getJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const userId = req.user?._id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    }
    const ownerId = new mongoose.Types.ObjectId(userId);

    const journal = await Journal.findOne({
      _id: id,
      userId: ownerId
    }).select('-__v').lean();

    if (!journal) {
      return res.status(404).json({ success: false, message: 'Journal not found' });
    }
    res.json({ success: true, data: { journal } });
  } catch (error) {
    console.error('Get journal error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Update journal entry
export const updateJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { id } = req.params;
    const { title, content, mood, tags, isPrivate } = req.body;
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    }
    const ownerId = new mongoose.Types.ObjectId(userId);

    const journal = await Journal.findOneAndUpdate(
      { _id: id, userId: ownerId },
      {
        ...(title && { title }),
        ...(content && { content }),
        ...(mood && { mood }),
        ...(tags && { tags: Array.isArray(tags) ? tags : [] }),
        ...(isPrivate !== undefined && { isPrivate })
      },
      { new: true, runValidators: true }
    ).select('-__v');

    if (!journal) {
      return res.status(404).json({
        success: false,
        message: 'Journal entry not found'
      });
    }
    await User.updatePapcornsFromJournal(ownerId.toString(), journal.content);
    res.json({
      success: true,
      message: 'Journal entry updated successfully',
      data: { journal }
    });

  } catch (error) {
    console.error('Update journal error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating journal entry'
    });
  }
};

// Delete journal entry
export const deleteJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const { id } = req.params;
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    }
    const ownerId = new mongoose.Types.ObjectId(userId);

    const journal = await Journal.findOneAndDelete({ _id: id, userId: ownerId });

    if (!journal) {
      return res.status(404).json({
        success: false,
        message: 'Journal entry not found'
      });
    }

    // Update user's journal count
    await User.findByIdAndUpdate(ownerId, {
      $inc: { journalCount: -1 }
    });

    res.json({
      success: true,
      message: 'Journal entry deleted successfully'
    });

  } catch (error) {
    console.error('Delete journal error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error deleting journal entry'
    });
  }
};

export const submitJournal = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    const userId = req.user._id;
    const ownerId = new mongoose.Types.ObjectId(userId);
    // Save the journal entry logic...

    // Increment journalCredits for the user
    const user = await User.findByIdAndUpdate(
      ownerId,
      { $inc: { journalCredits: 1, journalCount: 1 } }, // Optionally increment journalCount too
      { new: true }
    );

    res.status(201).json({ message: 'Journal submitted', journalCredits: user?.journalCredits });
  } catch {
    res.status(500).json({ message: 'Failed to submit journal' });
  }
};

// Get journal statistics
export const getJournalStats = async (req: Request, res: Response): Promise<Response | void> => {
  try {
    const userId = req.user?._id;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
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
      sad: 1,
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

    res.json({
      success: true,
      data: {
        totalEntries,
        dayStreak: streak,
        totalWords,
        avgMood: moodPercent ?? 0, // legacy field
        moodPercent,
        moodBreakdown,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to fetch journal stats' });
  }
};
