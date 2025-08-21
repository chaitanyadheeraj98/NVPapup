// matchmakingController.ts
import { Request, Response } from 'express';
import axios from 'axios';
import User from '../models/User';

// Define type for authenticated user
interface AuthUser {
  id?: string;
  _id?: string | object;
}

// Define type for user candidates
// Define a type for mood data
interface Mood {
  id?: string;
  name?: string;
  timestamp?: string | Date;
  intensity?: number;
}

interface UserCandidate {
  _id: string | object;
  name?: string;
  avatar?: string;
  bio?: string;
  papcorns?: unknown;
  interests?: unknown;
  lastActive?: string | Date | null;
  recentMoods?: Mood[];
  isOnline?: boolean;
  location?: string;
  joinDate?: string | Date;
  journalCount?: number;
  gender?: string | null;
}

const GEMINI_EMBEDDING_URL =
  process.env.GEMINI_EMBEDDING_URL ||
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent';

// Utilities
function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(
    new Set(
      tags
        .map((t: unknown) => String(t || '').trim().toLowerCase())
        .map((t: string) => t.replace(/[^\p{L}\p{N}\s-]/gu, ''))
        .map((t: string) => t.replace(/\s+/g, ' ').trim())
        .filter((t: string) => t.length >= 2)
    )
  );
}

function selectUserTags(user: { papcorns?: unknown; interests?: unknown }): string[] {
  const ints = normalizeTags(user.interests);
  if (ints.length) return ints.slice(0, 50);
  return normalizeTags(user.papcorns).slice(0, 50);
}

function joinTagsForEmbedding(tags: string[]): string {
  const MAX_CHARS = 1500;
  const txt = tags.join(', ');
  return txt.length > MAX_CHARS ? txt.slice(0, MAX_CHARS) : txt;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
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

// per-request embed cache
type Vec = number[];
const embedCache = () => new Map<string, Vec>();

async function embedTextCached(text: string, cache: Map<string, Vec>): Promise<Vec> {
  const key = text || '__EMPTY__';
  if (cache.has(key)) return cache.get(key)!;
  if (!text) {
    const empty: Vec = [];
    cache.set(key, empty);
    return empty;
  }

  try {
    const resp = await axios.post(
      `${GEMINI_EMBEDDING_URL}?key=${process.env.GEMINI_API_KEY}`,
      { content: { parts: [{ text }] } },
      { headers: { 'Content-Type': 'application/json' }, timeout: 12_000 }
    );
    const vec: Vec = resp?.data?.embedding?.values && Array.isArray(resp.data.embedding.values)
      ? resp.data.embedding.values
      : [];
    cache.set(key, vec);
    return vec;
  } catch (err: unknown) {
    console.error('Embedding error:', err instanceof Error ? err.message : String(err));
    const empty: Vec = [];
    cache.set(key, empty);
    return empty;
  }
}

async function embedTags(tags: string[], cache: Map<string, Vec>): Promise<Vec> {
  const text = joinTagsForEmbedding(tags);
  return await embedTextCached(text, cache);
}

// Controller
export const getMatches = async (req: Request, res: Response) => {
  try {
    const authUser = req.user as AuthUser;
    const currentUserId = authUser?.id || authUser?._id;
    if (!currentUserId) return res.status(401).json({ error: 'Unauthorized' });

    // fetch minimal current user
    const me = await User.findById(currentUserId)
      .select('_id name avatar bio papcorns interests gender lastActive')
      .lean();

    if (!me) return res.status(404).json({ error: 'Current user not found' });

    // If current user has no explicit binary gender, avoid matching
    const userGenderRaw = typeof me.gender === 'string' ? me.gender.trim().toLowerCase() : '';
    if (userGenderRaw !== 'male' && userGenderRaw !== 'female') {
      return res.json({ matches: [] });
    }

    // determine desired gender (strict male <-> female)
    const desiredGender = userGenderRaw === 'male' ? 'female' : 'male';

    // build host base for avatars: prefer FRONTEND_URL (frontend serves avatars), then ASSET_BASE_URL, then request host
    const frontendBase = (process.env.FRONTEND_URL || process.env.ASSET_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

    const cache = embedCache();

    // Extract user's tags (for embeddings) and interests (for mutual interests)
    const myTags = selectUserTags(me);
    const myInterests = normalizeTags(me.interests);

    // compute myVec only if tags exist (otherwise leave empty to avoid API calls)
    const myVec = myTags.length ? await embedTags(myTags, cache) : [];

    // parse excludeIds (allow comma-separated or repeated params)
    const excludeParam = req.query.excludeIds;
    const excludeIds: string[] = Array.isArray(excludeParam)
      ? (excludeParam as string[]).flatMap(x => String(x).split(','))
      : String(excludeParam || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
    const excludeSet = new Set<string>(excludeIds.map(id => String(id)));

    // Candidate filter: exclude current user AND require explicit gender that matches desiredGender (case-insensitive)
    interface CandidateFilter {
      _id: { $ne: string | object };
      gender: RegExp;
    }

    const candidateFilter: CandidateFilter = {
      _id: { $ne: currentUserId },
      gender: new RegExp(`^${desiredGender}$`, 'i')
    };

    // fetch candidates (project minimal fields)
    let rawCandidates = await User.find(candidateFilter)
      .select('_id name avatar bio papcorns interests lastActive recentMoods isOnline location joinDate journalCount gender')
      .lean();

    // drop already-seen ids early (no embedding work)
    if (excludeSet.size) {
      rawCandidates = rawCandidates.filter(u => !excludeSet.has(String(u._id)));
    }

    // allow limit query param
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 50, 200));

    // compute match objects (map and keep errors per candidate isolated)
    const results = await Promise.all(
      rawCandidates.map(async (u: UserCandidate) => {
        try {
          const tags = selectUserTags(u);
          const vec = tags.length ? await embedTags(tags, cache) : [];
          const sim = myVec.length && vec.length ? cosineSimilarity(myVec, vec) : 0;

          // mutual interests should come from interests fields
          const candInterests = normalizeTags(u.interests);
          const mutual = [...new Set(myInterests.filter(i => candInterests.includes(i)))].slice(0, 8);

          // Build avatar URL that points to frontend assets when backend does not host avatars
          const avatarRaw = String(u.avatar || '').trim();
          let avatarUrl = avatarRaw;
          if (!avatarRaw.startsWith('http') && !avatarRaw.startsWith('data:')) {
            const clean = avatarRaw.replace(/^\/+/, '');
            const pathPart = clean ? (clean.startsWith('avatars/') ? clean : `avatars/${clean}`) : 'avatars/default.svg';
            avatarUrl = `${frontendBase}/${pathPart}`;
          }

          const matchPercentage = Math.max(0, Math.min(100, Math.round((sim || 0) * 100)));

          return {
            id: String(u._id),
            name: u.name || '',
            avatar: avatarUrl,
            bio: u.bio || '',
            interests: Array.isArray(u.interests) ? u.interests : [],
            recentMoods: Array.isArray(u.recentMoods) ? u.recentMoods.slice(0, 3) : [],
            journalCount: typeof u.journalCount === 'number' ? u.journalCount : 0,
            matchPercentage,
            similarityScore: sim,
            isOnline: !!u.isOnline,
            location: u.location || '',
            joinedDate: u.joinDate ? new Date(u.joinDate).toISOString() : null,
            lastActive: u.lastActive || null,
            mutualInterests: mutual,
            gender: u.gender || null
          };
        } catch (candidateErr) {
          console.warn(`Error processing candidate ${String(u._id)}:`, candidateErr instanceof Error ? candidateErr.message : String(candidateErr));
          return null;
        }
      })
    );

    // remove nulls
    const validResults = results.filter((r): r is NonNullable<typeof r> => Boolean(r));

    // sort by match then lastActive
    validResults.sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) return b.matchPercentage - a.matchPercentage;
      const ta = a.lastActive ? new Date(a.lastActive).getTime() : 0;
      const tb = b.lastActive ? new Date(b.lastActive).getTime() : 0;
      return tb - ta;
    });

    return res.json({ matches: validResults.slice(0, limit) });
  } catch (err: unknown) {
    console.error('Get matches error:', err instanceof Error ? err.message : String(err));
    return res.status(500).json({ error: 'Server error fetching matches' });
  }
};

export default getMatches;
