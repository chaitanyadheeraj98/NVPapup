import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Journal from '../models/Journal';
import User from '../models/User';
import axios from 'axios';
import { extractPapcorns } from '../utils/papcornExtractor';
import { scoreJournalWithGemini } from '../utils/aiScoring';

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
    const userId = req.user?.id; 
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    const { page = 1, limit = 10, tag, mood } = req.query;

    // Build filter
    const filter: Record<string, unknown> = { userId };
    if (tag) filter.tags = { $in: [tag] };
    if (mood) filter.mood = mood;

    const journals = await Journal.find(filter)
      .sort({ date: -1 })
      .limit(Number(limit) * Number(page))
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
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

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
      userId,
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
      const r = await scoreJournalWithGemini(content); // Score the same text you store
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

    // Persist the score on the journal (optional but useful for audits/UX)
    await Journal.findByIdAndUpdate(journal._id, {
      $set: { qualityScore, qualityFlags, qualityReasons, scoredBy }
    });

    // Update the user’s credits
    await User.findByIdAndUpdate(userId, {
      $inc: { journalCount: 1, journalCredits: creditsToAdd }
    });

    // 3. Save papcorns to user profile/interests
    await User.findByIdAndUpdate(userId, {
      $addToSet: { interests: { $each: papcorns } }
    });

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
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    }

    const journal = await Journal.findOne({
      _id: id,
      userId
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
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    }

    const journal = await Journal.findOneAndUpdate(
      { _id: id, userId },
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
    await User.updatePapcornsFromJournal(userId, journal.content);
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
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid journal ID' });
    }

    const journal = await Journal.findOneAndDelete({ _id: id, userId });

    if (!journal) {
      return res.status(404).json({
        success: false,
        message: 'Journal entry not found'
      });
    }

    // Update user's journal count
    await User.findByIdAndUpdate(userId, {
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
    // Save the journal entry logic...

    // Increment journalCredits for the user
    const user = await User.findByIdAndUpdate(
      userId,
      { $inc: { journalCredits: 1, journalCount: 1 } }, // Optionally increment journalCount too
      { new: true }
    );

    res.status(201).json({ message: 'Journal submitted', journalCredits: user?.journalCredits });
  } catch {
    res.status(500).json({ message: 'Failed to submit journal' });
  }
};
