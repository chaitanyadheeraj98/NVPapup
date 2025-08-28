// matchmakingController.ts
import { Request, Response } from 'express';
import axios from 'axios';
import User from '../models/User';

// -------- Types --------
interface AuthUser {
  id?: string;
  _id?: string | object;
}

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

// Prefer env, fall back to stable Gemini model
const GEMINI_EMBEDDING_URL =
  process.env.GEMINI_EMBEDDING_URL ||
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent';

// -------- Utilities --------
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

// Keep for mutual-interests display and for tag fallback
function selectUserTags(user: { papcorns?: unknown; interests?: unknown }): string[] {
  const ints = normalizeTags(user.interests);
  if (ints.length) return ints.slice(0, 50);
  return normalizeTags(user.papcorns).slice(0, 50);
}

function sanitize(text: string): string {
  return String(text || '')
    .replace(/<[^>]*>/g, '')                 // strip HTML
    .replace(/[^\p{L}\p{N}\s.,;:!?'"()-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Prefer BIO → fallback to interests/papcorns joined as pseudo-bio
function selectUserText(u: { bio?: unknown; interests?: unknown; papcorns?: unknown }): string {
  const bio = sanitize(String(u.bio || ''));
  if (bio.length >= 12) return bio;

  const ints = normalizeTags(u.interests);
  const tags = ints.length ? ints : normalizeTags(u.papcorns);
  return sanitize(tags.join(', '));
}

function clampForEmbedding(s: string, max = 1500): string {
  return s.length > max ? s.slice(0, max) : s;
}

function joinTagsForEmbedding(tags: string[]): string {
  const txt = tags.join(', ');
  return clampForEmbedding(txt);
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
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
    const vec: Vec =
      resp?.data?.embedding?.values && Array.isArray(resp.data.embedding.values)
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

// -------- Controller --------
export const getMatches = async (req: Request, res: Response) => {
  try {
    const authUser = req.user as AuthUser;
    const currentUserId = authUser?.id || authUser?._id;
    if (!currentUserId) return res.status(401).json({ error: 'Unauthorized' });

    // Fetch minimal current user
    const me = await User.findById(currentUserId)
      .select('_id name avatar bio papcorns interests gender lastActive')
      .lean();

    if (!me) return res.status(404).json({ error: 'Current user not found' });

    // Require explicit binary gender to match
    const userGenderRaw = typeof me.gender === 'string' ? me.gender.trim().toLowerCase() : '';
    if (userGenderRaw !== 'male' && userGenderRaw !== 'female') {
      return res.json({ matches: [] });
    }

    // Opposite-gender targeting (as per current product rules)
    const desiredGender = userGenderRaw === 'male' ? 'female' : 'male';

    // Where avatars should be served from
    const frontendBase = (
      process.env.FRONTEND_URL ||
      process.env.ASSET_BASE_URL ||
      `${req.protocol}://${req.get('host')}`
    ).replace(/\/$/, '');

    const cache = embedCache();

    // Prepare current user vectors (BIO-first + TAGS hybrid)
    const myText = clampForEmbedding(selectUserText(me));
    const myTags = selectUserTags(me);
    const myBioVec = myText ? await embedTextCached(myText, cache) : [];
    const myTagVec = myTags.length ? await embedTags(myTags, cache) : [];

    // Also keep normalized interests for "mutual interests" display
    const myInterests = normalizeTags(me.interests);

    // Parse excludeIds
    const excludeParam = req.query.excludeIds;
    const excludeIds: string[] = Array.isArray(excludeParam)
      ? (excludeParam as string[]).flatMap((x) => String(x).split(','))
      : String(excludeParam || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const excludeSet = new Set<string>(excludeIds.map((id) => String(id)));

    // Candidate filter
    interface CandidateFilter {
      _id: { $ne: string | object };
      gender: RegExp;
    }
    const candidateFilter: CandidateFilter = {
      _id: { $ne: currentUserId },
      gender: new RegExp(`^${desiredGender}$`, 'i'),
    };

    // Fetch candidates
    let rawCandidates = await User.find(candidateFilter)
      .select(
        '_id name avatar bio papcorns interests lastActive recentMoods isOnline location joinDate journalCount gender'
      )
      .lean();

    // Drop already-seen ids early
    if (excludeSet.size) {
      rawCandidates = rawCandidates.filter((u) => !excludeSet.has(String(u._id)));
    }

    // Limit
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 50, 200));

    // Weights for hybrid score
    const BIO_W = 0.8;
    const TAG_W = 0.2;

    // Compute matches
    const results = await Promise.all(
      rawCandidates.map(async (u: UserCandidate) => {
        try {
          // BIO-first candidate text + vectors
          const candText = clampForEmbedding(selectUserText(u));
          const candTags = selectUserTags(u);

          const candBioVec = candText ? await embedTextCached(candText, cache) : [];
          const candTagVec = candTags.length ? await embedTags(candTags, cache) : [];

          const bioSim = myBioVec.length && candBioVec.length ? cosineSimilarity(myBioVec, candBioVec) : 0;
          const tagSim = myTagVec.length && candTagVec.length ? cosineSimilarity(myTagVec, candTagVec) : 0;

          // Hybrid score (bounded to [0,1])
          const sim = Math.max(0, Math.min(1, BIO_W * (bioSim || 0) + TAG_W * (tagSim || 0)));

          // Mutual interests for UI
          const candInterests = normalizeTags(u.interests);
          const mutual = [...new Set(myInterests.filter((i) => candInterests.includes(i)))].slice(0, 8);

          // Avatar URL fixup
          const avatarRaw = String(u.avatar || '').trim();
          let avatarUrl = avatarRaw;
          if (!avatarRaw.startsWith('http') && !avatarRaw.startsWith('data:')) {
            const clean = avatarRaw.replace(/^\/+/, '');
            const pathPart = clean
              ? clean.startsWith('avatars/')
                ? clean
                : `avatars/${clean}`
              : 'avatars/default.svg';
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
            gender: u.gender || null,
          };
        } catch (candidateErr) {
          console.warn(
            `Error processing candidate ${String(u._id)}:`,
            candidateErr instanceof Error ? candidateErr.message : String(candidateErr)
          );
          return null;
        }
      })
    );

    // Drop nulls
    const validResults = results.filter((r): r is NonNullable<typeof r> => Boolean(r));

    // Sort by match then lastActive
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
