import { Request, Response } from 'express';
import Poll from '../models/Poll';
import PollVote from '../models/PollVote';
import crypto from 'crypto';
import { io } from '../server'; // Add this import
import logger from '../utils/logger';

// Helper for HMAC voteKey
function getVoteKey(userId: string, pollId: string) {
  const secret = process.env.POLL_VOTE_SECRET || 'changeme';
  return crypto.createHmac('sha256', secret).update(`${userId}:${pollId}`).digest('hex');
}

// Create a new poll (auth required)
export const createPoll = async (req: Request, res: Response) => {
  try {
    const { question, options } = req.body;
    if (!question || !options || !Array.isArray(options) || options.length < 2) {
      return res.status(400).json({ error: 'Question and at least 2 options required.' });
    }
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h from now
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized: user not found.' });
    }
    const poll = await Poll.create({
      question,
      options,
      votes: Array(options.length).fill(0),
      createdBy: req.user.id,
      expiresAt,
    });
    res.status(201).json({ id: poll._id });
  } catch {
    res.status(500).json({ error: 'Failed to create poll.' });
  }
};

// Get latest poll (public)
export const getLatestPoll = async (_req: Request, res: Response) => {
  try {
    const poll = await Poll.findOne({ expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 });
    if (!poll) return res.json({ poll: null });
    res.json({
      poll: {
        id: poll._id,
        question: poll.question,
        options: poll.options,
        votes: poll.votes,
        expiresAt: poll.expiresAt,
      }
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch poll.' });
  }
};

// Get poll by ID (public)
export const getPollById = async (req: Request, res: Response) => {
  try {
    const poll = await Poll.findById(req.params.id);
    if (!poll) return res.status(404).json({ error: 'Poll not found.' });
    res.json({
      poll: {
        id: poll._id,
        question: poll.question,
        options: poll.options,
        votes: poll.votes,
        expiresAt: poll.expiresAt,
      }
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch poll.' });
  }
};

// Vote on a poll (auth required, anonymous)
export const votePoll = async (req: Request, res: Response) => {
  try {
    const pollId = req.params.id;
    const { optionIndex } = req.body;
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized: user not found.' });
    }
    const userId = req.user.id;
    const voteKey = getVoteKey(userId, pollId);

    const poll = await Poll.findById(pollId);
    if (!poll) return res.status(404).json({ error: 'Poll not found.' });
    if (poll.expiresAt < new Date()) return res.status(400).json({ error: 'Poll expired.' });

    // Check if already voted
    const existingVote = await PollVote.findOne({ pollId, voteKey });
    if (existingVote) return res.status(400).json({ error: 'Already voted.' });

    // Record vote
    await PollVote.create({ pollId, voteKey, optionIndex });
    poll.votes[optionIndex] = (poll.votes[optionIndex] || 0) + 1;
    await poll.save();

    // --- Emit vote notification to poll creator, including totalVotes ---
    io.to(poll.createdBy.toString()).emit('voteNotification', {
      pollId: poll._id,
      message: `🎯 Your poll "${poll.question}" just got ${poll.votes[optionIndex]} votes in total!`,
      time: new Date().toLocaleTimeString(),
      totalVotes: poll.votes[optionIndex], // New field
    });

    res.json({
      poll: {
        id: poll._id,
        question: poll.question,
        options: poll.options,
        votes: poll.votes,
        expiresAt: poll.expiresAt,
      }
    });
  } catch (err) {
    logger.error({ message: 'votePoll error', err });
    res.status(500).json({ error: 'Failed to vote.' });
  }
};

// NEW: List polls (paginated, public)
export const listPolls = async (req: Request, res: Response) => {
  try {
    const page  = Math.max(parseInt(String(req.query.page || '1'), 10), 1);
    const limit = Math.min(Math.max(parseInt(String(req.query.limit || '10'), 10), 1), 50);
    const status = String(req.query.status || 'active'); // 'active' | 'expired' | 'all'

    const now = new Date();
    const filter =
      status === 'expired' ? { expiresAt: { $lte: now } } :
      status === 'all'     ? {} :
                             { expiresAt: { $gt: now } };

    const [polls, total] = await Promise.all([
      Poll.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Poll.countDocuments(filter),
    ]);

    res.json({
      polls: polls.map(poll => ({
        id: poll._id,
        question: poll.question,
        options: poll.options,
        votes: poll.votes,
        expiresAt: poll.expiresAt,
      })),
      total,
      page,
      lastPage: Math.ceil(total / limit),
    });
  } catch {
    res.status(500).json({ error: 'Failed to list polls.' });
  }
};