import { Request, Response } from 'express';
import User from '../models/User';
import mongoose from 'mongoose';

export const getWallet = async (req: Request, res: Response) => {
  const user = await User.findById(req.user!.id, 'credits walletTransactions').lean();
  return res.json({ success: true, data: user });
};

// Use a transaction to keep balance+history atomic
export const earnCredits = async (req: Request, res: Response) => {
  const { amount, source, refId, note } = req.body as { amount: number; source: string; refId?: string; note?: string; };
  if (!amount || amount < 1) return res.status(400).json({ success: false, message: 'Invalid amount' });

  const allowedSources = ['journal', 'streak', 'referral', 'bonus', 'shop'] as const;
  type AllowedSource = typeof allowedSources[number];
  if (!allowedSources.includes(source as AllowedSource)) {
    return res.status(400).json({ success: false, message: 'Invalid source' });
  }

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const user = await User.findById(req.user!.id).session(session);

    if (!user) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.credits = (user.credits ?? 0) + amount;
    if (!user.walletTransactions) user.walletTransactions = [];
    user.walletTransactions.push({
      type: 'earn',
      amount,
      source: source as AllowedSource,
      refId,
      note,
      balanceAfter: user.credits,
    });

    await user.save({ session });
    await session.commitTransaction();
    res.json({ success: true, data: { newBalance: user.credits, earned: amount } });
  } catch (e: unknown) {
    await session.abortTransaction();
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred';
    res.status(500).json({ success: false, message: errorMessage });
  } finally {
    session.endSession();
  }
};

export const spendCredits = async (req: Request, res: Response) => {
  const allowedSources = ['journal', 'streak', 'referral', 'bonus', 'shop'] as const;
  type AllowedSource = typeof allowedSources[number];
  const { amount, source = 'shop', refId, note } = req.body as { amount: number; source?: string; refId?: string; note?: string; };
  if (!amount || amount < 1) return res.status(400).json({ success: false, message: 'Invalid amount' });
  if (!allowedSources.includes(source as AllowedSource)) {
    return res.status(400).json({ success: false, message: 'Invalid source' });
  }
  const safeSource = source as AllowedSource;

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const user = await User.findById(req.user!.id).session(session);
    if (!user) throw new Error('User not found');
    if ((user.credits ?? 0) < amount) return res.status(400).json({ success: false, message: 'Insufficient credits' });

    user.credits = (user.credits ?? 0) - amount;
    if (!user.walletTransactions) user.walletTransactions = [];
    user.walletTransactions.push({
      type: 'spend',
      amount,
      source: safeSource,
      refId,
      note,
      balanceAfter: user.credits,
    });

    await user.save({ session });
    await session.commitTransaction();
    res.json({ success: true, data: { newBalance: user.credits, spent: amount } });
  } catch (e: unknown) {
    await session.abortTransaction();
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred';
    res.status(500).json({ success: false, message: errorMessage });
  } finally {
    session.endSession();
  }
};