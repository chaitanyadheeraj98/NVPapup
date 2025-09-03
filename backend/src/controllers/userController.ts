import { Request, Response } from 'express';
import User from '../models/User';
import { GoogleGenAI } from '@google/genai';

// Init GenAI
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'models/embedding-001';
const genAI = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;

// Utility to compute normalized embedding
async function embedText(text: string): Promise<number[]> {
  if (!genAI || !text) return [];
  try {
    const resp = await genAI.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: [{ role: 'user', parts: [{ text }] }]
    });
    const vec = Array.isArray(resp?.embeddings) ? resp.embeddings[0]?.values as number[] : [];
    if (!vec?.length) return [];
    // normalize
    const n = Math.sqrt(vec.reduce((s, x) => s + x * x, 0));
    return n ? vec.map((x) => x / n) : vec;
  } catch (e) {
    console.error('[embed] error:', e);
    return [];
  }
}

export const getUserProfile = async (req: Request, res: Response) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, message: 'Unauthorized: User not authenticated' });
    }
    const user = await User.findById(req.user.id).select('name email avatar bio joinDate preferences');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, data: { user } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Update user profile (PUT /api/user/profile)
export const updateUserProfile = async (req: Request, res: Response) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, message: 'Unauthorized: User not authenticated' });
    }

    const allowedFields = ['name', 'email', 'avatar', 'bio', 'preferences', 'interests'] as const;
    type AllowedFieldTypes = {
      name?: string;
      email?: string;
      avatar?: string;
      bio?: string;
      preferences?: unknown;
      interests?: string[];
      embedding?: number[];
      embeddingModel?: string;
      embeddingDim?: number;
    };
    const updateFields: AllowedFieldTypes = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updateFields[field as keyof AllowedFieldTypes] = req.body[field];
    }

    // If bio or interests updated, recompute embedding
    if ((updateFields.bio || updateFields.interests) && GEMINI_API_KEY) {
      const text = [updateFields.bio, (updateFields.interests || []).join(', ')].join(' ').trim();
      if (text.length > 0) {
        const vec = await embedText(text);
        if (vec.length) {
          updateFields['embedding'] = vec;
          updateFields['embeddingModel'] = EMBEDDING_MODEL;
          updateFields['embeddingDim'] = vec.length;
        }
      }
    }

    const user = await User.findByIdAndUpdate(req.user.id, { $set: updateFields }, { new: true, runValidators: true })
      .select('name email avatar bio joinDate preferences interests embedding embeddingModel embeddingDim');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({ success: true, data: { user } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
