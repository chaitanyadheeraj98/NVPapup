import User from '../models/User';
import { Request, Response } from 'express';

import axios from 'axios';

const GEMINI_EMBEDDING_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent';

// Real embedding function using Gemini API
async function embed(tags: string[]): Promise<number[]> {
  try {
    const response = await axios.post(
      `${GEMINI_EMBEDDING_URL}?key=${process.env.GEMINI_API_KEY}`,
      {
        content: {
          parts: [{ text: tags.join(', ') }]
        }
      },
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );
    // Adjust this line if Gemini's response structure changes
    const data = response.data as { embedding?: { values?: number[] } };
    return data.embedding?.values || Array(384).fill(0);
  } catch (error) {
    console.error('Gemini embedding API error:', error);
    return Array(384).fill(0);
  }
}

// Cosine similarity between two vectors
function cosineSimilarity(a: number[], b: number[]): number {
  const dot = a.reduce((sum, ai, i) => sum + ai * b[i], 0);
  const normA = Math.sqrt(a.reduce((sum, ai) => sum + ai * ai, 0));
  const normB = Math.sqrt(b.reduce((sum, bi) => sum + bi * bi, 0));
  return normA && normB ? dot / (normA * normB) : 0;
}

export const getMatches = async (req: Request, res: Response) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized: user not found in request' });
    }
    const currentUserId = req.user.id;
    const currentUser = await User.findById(currentUserId);
    if (!currentUser) {
      return res.status(404).json({ error: 'Current user not found' });
    }

    const users = await User.find({ _id: { $ne: currentUserId } });

    // Semantic similarity matching
    const currentUserInterests = Array.isArray(currentUser.interests) ? currentUser.interests : [];
    const currentUserEmbeddings = await embed(currentUserInterests);

    const matches = await Promise.all(users.map(async user => {
      const userInterests = Array.isArray(user.interests) ? user.interests : [];
      const userEmbeddings = await embed(userInterests);
      const similarity = cosineSimilarity(currentUserEmbeddings, userEmbeddings);

      return {
        id: user._id,
        name: user.name,
        avatar: user.avatar,
        bio: user.bio,
        similarityScore: similarity,
        interests: userInterests,
      };
    }));

    // Sort by similarity score descending
    matches.sort((a, b) => b.similarityScore - a.similarityScore);

    res.json({ matches });
  } catch (error) {
    console.error('Get matches error:', error);
    res.status(500).json({ error: 'Server error fetching matches' });
  }
};