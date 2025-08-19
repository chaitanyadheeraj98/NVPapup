// matchmakingController.ts
import { Request, Response } from 'express';
import axios from 'axios';
import User from '../models/User';

/**
 * Goal:
 * - Use ONLY compact, high-signal tags (papcorns) per user
 * - Embed those tiny tag lists
 * - Compare users via cosine similarity on the embeddings
 * - Keep it fast & low-cost with in-request caching and minimal payloads
 */

const GEMINI_EMBEDDING_URL =
  process.env.GEMINI_EMBEDDING_URL ||
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent';

// ---- Utilities ----

function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(
    new Set(
      tags
        .map(t => String(t || '').trim().toLowerCase())
        .map(t => t.replace(/[^\p{L}\p{N}\s-]/gu, ''))
        .map(t => t.replace(/\s+/g, ' ').trim())
        .filter(t => t.length >= 2)
    )
  );
}

function joinTagsForEmbedding(tags: string[]): string {
  // Join compactly to keep request small; commas give semantic separation
  return tags.join(', ');
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom ? dot / denom : 0;
}

// In-request cache so identical tag strings are embedded once per request
type Vec = number[];
const embedCache = () => new Map<string, Vec>();

async function embedTextCached(text: string, cache: Map<string, Vec>): Promise<Vec> {
  const key = text || '__EMPTY__';
  if (cache.has(key)) return cache.get(key)!;

  // Short-circuit: empty vector when no text (saves API)
  if (!text) {
    const empty: number[] = [];
    cache.set(key, empty);
    return empty;
  }

  try {
    const resp = await axios.post(
      `${GEMINI_EMBEDDING_URL}?key=${process.env.GEMINI_API_KEY}`,
      { content: { parts: [{ text }] } },
      { headers: { 'Content-Type': 'application/json' }, timeout: 10_000 }
    );

    // Gemini response shape: { embedding: { values: number[] } }
    const vec: Vec =
      resp?.data?.embedding?.values && Array.isArray(resp.data.embedding.values)
        ? resp.data.embedding.values
        : [];

    cache.set(key, vec);
    return vec;
  } catch (err) {
    console.error('Embedding error:', (err as Error)?.message || err);
    // Cache an empty vector to avoid retry storms this request
    const empty: Vec = [];
    cache.set(key, empty);
    return empty;
  }
}

async function embedTags(tags: string[], cache: Map<string, Vec>): Promise<Vec> {
  const text = joinTagsForEmbedding(tags);
  return embedTextCached(text, cache);
}

// Small helper to choose the best tag source per user
interface UserTagSource {
  papcorns?: unknown;
  interests?: unknown;
}

function selectUserTags(user: UserTagSource): string[] {
  // Prefer compact per-journal papcorns (your new logic). Fallback to interests.
  const pap = normalizeTags(user.papcorns);
  if (pap.length) return pap;
  const ints = normalizeTags(user.interests);
  return ints;
}

// ---- Controller ----

export const getMatches = async (req: Request, res: Response) => {
  try {
    interface AuthUser {
      id?: string;
      _id?: string;
    }
    const user = req.user as AuthUser | undefined;
    const currentUserId = user?.id || user?._id;
    if (!currentUserId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Fetch current user with only required fields
    const me = await User.findById(currentUserId)
      .select('_id name avatar bio papcorns interests')
      .lean();

    if (!me) {
      return res.status(404).json({ error: 'Current user not found' });
    }

    const cache = embedCache();

    // Build compact tag list (papcorns preferred)
    const myTags = selectUserTags(me);
    // If user has no tags, short-circuit to empty result
    if (myTags.length === 0) {
      return res.json({ matches: [] });
    }

    const myVec = await embedTags(myTags, cache);

    // Pull candidate users; project minimal fields to reduce payload
    const candidates = await User.find({ _id: { $ne: currentUserId } })
      .select('_id name avatar bio papcorns interests lastActive')
      .lean();

    // Optional: allow ?limit=50 on the request
    const limit = Math.max(1, Math.min(+(req.query.limit as string) || 50, 200));

    // Compute similarity for each candidate
    const results = await Promise.all(
      candidates.map(async (u) => {
        const tags = selectUserTags(u);
        const vec = await embedTags(tags, cache);
        const sim = myVec.length && vec.length ? cosineSimilarity(myVec, vec) : 0;

        // Mutual tags (explainability)
        const mutual = (() => {
          const A = new Set(myTags);
          const B = new Set(tags);
          const m: string[] = [];
          for (const t of A) if (B.has(t)) m.push(t);
          return m.slice(0, 8); // cap for UI
        })();

        return {
          id: String(u._id),
          name: u.name,
          avatar: u.avatar,
          bio: u.bio,
          similarityScore: sim,
          mutualTags: mutual,
          tags, // candidate’s compact tag set used for the match
          lastActive: u.lastActive,
        };
      })
    );

    // Sort by similarity desc, then most recent activity
    results.sort((a, b) => {
      if (b.similarityScore !== a.similarityScore) return b.similarityScore - a.similarityScore;
      return new Date(b.lastActive || 0).getTime() - new Date(a.lastActive || 0).getTime();
    });

    res.json({ matches: results.slice(0, limit) });
  } catch (error) {
    console.error('Get matches error:', error);
    res.status(500).json({ error: 'Server error fetching matches' });
  }
};
