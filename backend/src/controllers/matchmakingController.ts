// src/controllers/matchmakingController.ts
// Robust + fluid matchmaking controller (v2)
// - Google GenAI embeddings via @google/genai with timeouts/retries
// - Hybrid scoring: Embeddings + Big Five + Attachment + Freshness/Quality − Diversity
// - Scalable DB filtering + pagination
// - Process LRU for embeddings (avoid re-embedding hot texts)
// - Promise queue (no busy-wait) for concurrency control
// - Model/version/shape guardrails to prevent mixing vectors
// - Privacy-safe debug (no raw bios/tags in logs)
// - Safer degrade path if embeddings are unavailable

import { Request, Response } from 'express';
import User from '../models/User';
import { GoogleGenAI } from '@google/genai';

// ----------------------------- Config ---------------------------------

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'models/embedding-001';
const DEBUG_EMB = process.env.DEBUG_EMB === '1'; // ensure OFF in prod
const MIN_BIO_LEN = 12;
const MAX_EMBED_TEXT = 1500;
const ACTIVE_DAYS_WINDOW = Number(process.env.MATCH_ACTIVE_DAYS ?? 60);
const PAGE_LIMIT_DEFAULT = Number(process.env.MATCH_PAGE_LIMIT ?? 50);
const PAGE_LIMIT_MAX = Number(process.env.MATCH_PAGE_LIMIT_MAX ?? 200);

// hard cap concurrency for on-the-fly embeddings (avoid rate spikes)
const EMBED_CONCURRENCY = Number(process.env.MATCH_EMBED_CONCURRENCY ?? 3);
// embed HTTP timeout (ms)
const EMBED_TIMEOUT_MS = Number(process.env.MATCH_EMBED_TIMEOUT_MS ?? 6000);
// simple retry attempts for embedding
const EMBED_RETRIES = Number(process.env.MATCH_EMBED_RETRIES ?? 1);

// weights can be overridden by env for quick tuning / A/B
const W = {
  simE: Number(process.env.W_SIM_E ?? 0.45),
  simBig5: Number(process.env.W_SIM_BIG5 ?? 0.30),
  compBig5: Number(process.env.W_COMP_BIG5 ?? 0.10),
  attachAdj: Number(process.env.W_ATTACH ?? 0.07),
  freshness: Number(process.env.W_FRESH ?? 0.05),
  quality: Number(process.env.W_QUALITY ?? 0.03),
  diversityPenalty: Number(process.env.W_DIVERSITY ?? 0.10),
};

// if embeddings are unavailable, degrade to traits/attachment/freshness/quality
const ALLOW_EMBEDDING_DEGRADE = process.env.MATCH_EMBED_DEGRADE !== '0';

// --------------------------- Types ------------------------------------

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
type Traits = Partial<Record<'O' | 'C' | 'E' | 'A' | 'N', number>> & {
  sigma?: Partial<Record<'O' | 'C' | 'E' | 'A' | 'N', number>>;
  version?: string;
};
type Attachment = Partial<Record<'secure' | 'anxious' | 'avoidant' | 'disorganized', number>>;
type Exposure = { shownTo?: string[]; lastSeenAt?: Date[] };

// Suggested schema additions on User (not enforced here):
// - embeddingModel?: string
// - embeddingDim?: number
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
  traits?: Traits;
  attachment?: Attachment;
  exposure?: Exposure;
  embedding?: number[];
  embeddingModel?: string;
  embeddingDim?: number;
  qualityScore?: number;
  topics?: string[];
}

// --------------------------- Utilities --------------------------------

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const safeNum = (n: unknown, d = 0) => (typeof n === 'number' && Number.isFinite(n) ? n : d);
const daysAgo = (d?: string | Date | null) =>
  d ? Math.max(0, (Date.now() - new Date(d).getTime()) / (24 * 3600 * 1000)) : Number.POSITIVE_INFINITY;

function redact(text: string, max = 32) {
  if (!text) return '';
  const trimmed = text.trim();
  return trimmed.length > max ? trimmed.slice(0, max) + '…' : trimmed;
}

function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return Array.from(
    new Set(
      tags
        .map((t: unknown) => String(t ?? '').trim().toLowerCase())
        .map((t) => t.replace(/[^\p{L}\p{N}\s-]/gu, ''))
        .map((t) => t.replace(/\s+/g, ' ').trim())
        .filter((t) => t.length >= 2)
    )
  );
}

function selectUserTags(user: { papcorns?: unknown; interests?: unknown }): string[] {
  const ints = normalizeTags(user.interests);
  if (ints.length) return ints.slice(0, 50);
  return normalizeTags(user.papcorns).slice(0, 50);
}

function sanitize(text: string): string {
  return String(text || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[^\p{L}\p{N}\s.,;:!?'"()-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function selectUserText(u: { bio?: unknown; interests?: unknown; papcorns?: unknown }): string {
  const bio = sanitize(String(u.bio || ''));
  if (bio.length >= MIN_BIO_LEN) return bio;
  const ints = normalizeTags(u.interests);
  const tags = ints.length ? ints : normalizeTags(u.papcorns);
  return sanitize(tags.join(', '));
}

function clampForEmbedding(s: string, max = MAX_EMBED_TEXT): string {
  return s.length > max ? s.slice(0, max) : s;
}
function joinTagsForEmbedding(tags: string[]): string {
  return clampForEmbedding(tags.join(', '));
}

// ------------------------- Similarity ---------------------------------

function normalizeVec(v: number[]): number[] {
  let n2 = 0;
  for (let i = 0; i < v.length; i++) n2 += (v[i] || 0) ** 2;
  const n = Math.sqrt(n2);
  if (!n) return v.slice();
  const out = new Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = (v[i] || 0) / n;
  return out;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  // Use normalized copies to reduce numeric drift and guard against large magnitudes
  const an = normalizeVec(a);
  const bn = normalizeVec(b);
  let dot = 0;
  for (let i = 0; i < an.length; i++) dot += (an[i] || 0) * (bn[i] || 0);
  return clamp01(dot);
}

// ---------------------- Big Five & Attachment -------------------------

function simBigFive(a?: Traits, b?: Traits): number {
  if (!a || !b) return 0;
  const axes: Array<keyof Traits> = ['O', 'C', 'E', 'A', 'N'];
  const diffs: number[] = [];
  for (const k of axes) {
    const da = safeNum(a[k], NaN);
    const db = safeNum(b[k], NaN);
    if (Number.isNaN(da) || Number.isNaN(db)) continue;
    diffs.push(Math.abs(da - db));
  }
  if (!diffs.length) return 0;
  const mad = diffs.reduce((s, x) => s + x, 0) / diffs.length;
  return clamp01(1 - mad);
}

function compBigFive(a?: Traits, b?: Traits): number {
  if (!a || !b) return 0;
  const E_a = safeNum(a.E, NaN);
  const E_b = safeNum(b.E, NaN);
  const N_a = safeNum(a.N, NaN);
  const N_b = safeNum(b.N, NaN);
  let bonus = 0;

  if (Number.isFinite(E_a) && Number.isFinite(E_b)) {
    const gap = Math.abs(E_a - E_b);
    bonus += Math.max(0, 1 - Math.abs(gap - 0.4) / 0.4) * 0.5;
  }

  if (Number.isFinite(N_a) && Number.isFinite(N_b)) {
    const avgN = (N_a + N_b) / 2;
    bonus += clamp01(1 - avgN) * 0.5;
  }

  return clamp01(bonus);
}

function attachmentAdjustment(a?: Attachment, b?: Attachment): number {
  if (!a || !b) return 0;
  const pSecure = 0.5 * (safeNum(a.secure) + safeNum(b.secure));
  const avoidPair = safeNum(a.avoidant) * safeNum(b.avoidant);
  const anxPair = safeNum(a.anxious) * safeNum(b.anxious);

  const g = (x: number) => clamp01(x);
  const h = (x: number) => Math.min(0.3, x);
  return clamp01(g(pSecure) - h(avoidPair) - h(anxPair));
}

function freshnessScore(lastActive?: string | Date | null): number {
  const d = daysAgo(lastActive);
  if (!Number.isFinite(d)) return 0;
  const tau = 14; // recent activity boosts score
  return clamp01(Math.exp(-d / tau));
}

function qualityScore(q?: number): number {
  return clamp01(safeNum(q, 0.5));
}

// Recency-weighted diversity penalty: only penalize if shown very recently
function diversityPenalty(exposure?: Exposure): number {
  const times = exposure?.lastSeenAt ?? [];
  if (!Array.isArray(times) || times.length === 0) return 0;
  // decay older impressions (half-life ~ 7 days)
  const now = Date.now();
  let accum = 0;
  for (const t of times) {
    const ts = new Date(t as string | number | Date).getTime();
    if (!Number.isFinite(ts)) continue;
    const days = Math.max(0, (now - ts) / (24 * 3600 * 1000));
    const weight = Math.exp(-days / 7);
    accum += weight;
  }
  // map to [0, 0.5] softly
  const penalty = Math.min(0.5, accum / 10);
  return clamp01(penalty);
}

// ---------------------- Explanations (UI copy) ------------------------

function buildExplanation(myTags: string[], candTags: string[], myTraits?: Traits, candTraits?: Traits) {
  const reasons: string[] = [];
  const mutual = [...new Set(myTags.filter((t) => candTags.includes(t)))].slice(0, 3);
  if (mutual.length) reasons.push(`You both journal about ${mutual.join(', ')}.`);
  if (myTraits && candTraits) {
    const sim5 = simBigFive(myTraits, candTraits);
    if (sim5 >= 0.7) reasons.push('High similarity in core personality traits.');
    else if (compBigFive(myTraits, candTraits) >= 0.6) reasons.push('Complementary energy and balance.');
  }
  return reasons.slice(0, 3);
}

// ---------------------- GenAI Client + LRU Cache ----------------------

const genAI = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// simple process-wide LRU
type Vec = number[];
type LRUEntry = { key: string; vec: Vec };
const LRU_CAP = Number(process.env.MATCH_EMBED_LRU_CAP ?? 1500);
const embedLRU: Map<string, LRUEntry> = new Map();

function lruGet(key: string): Vec | undefined {
  const hit = embedLRU.get(key);
  if (!hit) return;
  // refresh recency
  embedLRU.delete(key);
  embedLRU.set(key, hit);
  return hit.vec;
}
function lruSet(key: string, vec: Vec) {
  if (embedLRU.has(key)) embedLRU.delete(key);
  embedLRU.set(key, { key, vec });
  if (embedLRU.size > LRU_CAP) {
    // evict oldest
    const firstKey = embedLRU.keys().next().value as string | undefined;
    if (firstKey) embedLRU.delete(firstKey);
  }
}

const keyOf = (s: string) => (s ? s : '__EMPTY__');

// --------------------- Promise Queue (no busy-wait) --------------------

class PromiseQueue {
  private active = 0;
  private readonly limit: number;
  private readonly q: Array<() => void> = [];
  constructor(limit: number) {
    this.limit = Math.max(1, limit);
  }
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => this.q.push(resolve));
    }
    this.active++;
    try {
      const out = await fn();
      return out;
    } finally {
      this.active--;
      const next = this.q.shift();
      if (next) next();
    }
  }
}
const embedQueue = new PromiseQueue(EMBED_CONCURRENCY);

// robust embed call with timeout + minimal retries
async function embedOneRaw(contentsPayload: unknown): Promise<Vec> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = setTimeout(() => ctrl?.abort(), EMBED_TIMEOUT_MS);
  try {
    // Try "contents" (role/parts) shape
    const resp = await genAI.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: contentsPayload as { role: string; parts: { text: string }[] }[],
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });
    clearTimeout(timer);
    const vec =
      Array.isArray(resp?.embeddings) && Array.isArray(resp.embeddings[0]?.values)
        ? (resp.embeddings[0].values as number[])
        : [];
    return vec;
  } catch {
    clearTimeout(timer);
    // Fallback: try plain string (some SDK versions allow string content)
    try {
      const ctrl2 = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
      const timer2 = setTimeout(() => ctrl2?.abort(), EMBED_TIMEOUT_MS);
      const resp2 = await genAI.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: typeof contentsPayload === 'string' ? contentsPayload : JSON.stringify(contentsPayload),
        ...(ctrl2 ? { signal: ctrl2.signal } : {}),
      } as {
        model: string;
        contents: string;
        signal?: AbortSignal;
      });
      clearTimeout(timer2);
      const vec2 =
        Array.isArray(resp2?.embeddings) && Array.isArray(resp2.embeddings[0]?.values)
          ? (resp2.embeddings[0].values as number[])
          : [];
      return vec2;
    } catch (e2) {
      if (DEBUG_EMB) {
        const msg = typeof e2 === 'object' && e2 !== null && 'message' in e2 ? (e2 as { message: unknown }).message : e2;
        console.warn('[emb] both shapes failed:', msg);
      }
      return [];
    }
  }
}

async function embedOne(text: string): Promise<Vec> {
  if (!text) return [];
  if (!GEMINI_API_KEY) return [];

  // Preferred payload shape with role/parts
  const contents = [
    {
      role: 'user',
      parts: [{ text }],
    },
  ];

  for (let attempt = 0; attempt <= EMBED_RETRIES; attempt++) {
    const vec = await embedQueue.run(() => embedOneRaw(contents));
    if (vec.length) {
      if (DEBUG_EMB) console.log('[emb] ok:', EMBEDDING_MODEL, 'len:', vec.length, 'text~', redact(text));
      return vec;
    }
    if (DEBUG_EMB) console.warn('[emb] empty vec attempt', attempt + 1, 'text~', redact(text));
    if (attempt < EMBED_RETRIES) await new Promise((r) => setTimeout(r, 100 + attempt * 200));
  }
  return [];
}

async function getVec(text: string): Promise<Vec> {
  const s = clampForEmbedding(String(text || ''));
  const k = keyOf(s);
  const had = lruGet(k);
  if (had) return had;
  const vec = await embedOne(s);
  // cache even negatives to avoid hammering on same input during outages
  lruSet(k, vec.length ? vec : []);
  return vec;
}

// ------------------------ Inline DEBUG probes -------------------------

async function debugEmbeddingProbes() {
  if (!DEBUG_EMB) return;
  try {
    console.log('----- [emb DEBUG] model:', EMBEDDING_MODEL);
    const v1 = await getVec('I love ice cream.');
    const v2 = await getVec('Ice cream is my favorite dessert.');
    const v3 = await getVec('The car needs a new engine.');
    console.log('[emb DEBUG] lens:', v1.length, v2.length, v3.length);
    const s12 = cosineSimilarity(v1, v2);
    const s13 = cosineSimilarity(v1, v3);
    console.log('[emb DEBUG] sim12=', s12.toFixed(3), ' sim13=', s13.toFixed(3));
  } catch (e) {
    console.warn('[emb DEBUG] probes failed:', e);
  }
}

// ----------------------------- Controller -----------------------------

export const getMatches = async (req: Request, res: Response) => {
  try {
    await debugEmbeddingProbes();

    const authUser = req.user as AuthUser;
    const currentUserId = authUser?.id || authUser?._id;
    if (!currentUserId) return res.status(401).json({ error: 'Unauthorized' });

    // Fetch current user with required hybrid fields
    const me = (await User.findById(currentUserId)
      .select(
        '_id name avatar bio papcorns interests gender lastActive traits attachment exposure embedding embeddingModel embeddingDim qualityScore'
      )
      .lean()) as UserCandidate | null;
    if (!me) return res.status(404).json({ error: 'Current user not found' });

    const meGender = typeof me.gender === 'string' ? me.gender.trim().toLowerCase() : '';
    if (meGender !== 'male' && meGender !== 'female') {
      // no preference known → return empty
      return res.json({ matches: [] });
    }
    const desiredGender = meGender === 'male' ? 'female' : 'male';

    const frontendBase = (
      process.env.FRONTEND_URL ||
      process.env.ASSET_BASE_URL ||
      `${req.protocol}://${req.get('host')}`
    ).replace(/\/$/, '');

    // ------------------ Candidate query (scalable) ------------------

    const now = Date.now();
    const activeCutoff = new Date(now - ACTIVE_DAYS_WINDOW * 24 * 3600 * 1000);

    const limit = Math.max(1, Math.min(Number(req.query.limit) || PAGE_LIMIT_DEFAULT, PAGE_LIMIT_MAX));
    const page = Math.max(0, Number(req.query.page) || 0);

    // strong filters:
    // - opposite gender
    // - active in last X days
    // - optional: has embedding metadata (prefer precomputed profiles)
    const candidateFilter: Record<string, unknown> = {
      _id: { $ne: currentUserId },
      gender: new RegExp(`^${desiredGender}$`, 'i'),
      lastActive: { $gte: activeCutoff },
    };

    // Optionally enforce stored embeddings:
    // candidateFilter.embedding = { $exists: true, $type: 'array', $ne: [] };
    // candidateFilter.embeddingDim = { $exists: true };
    // candidateFilter.embeddingModel = EMBEDDING_MODEL;

    // Exclusion list from query
    const excludeParam = req.query.excludeIds;
    const excludeIds: string[] = Array.isArray(excludeParam)
      ? (excludeParam as string[]).flatMap((x) => String(x).split(','))
      : String(excludeParam || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    if (excludeIds.length) {
      candidateFilter._id = { ...(candidateFilter._id || {}), $nin: excludeIds };
    }

    // indexed sort hint: prefer recently active / has higher quality
    const rawCandidates: UserCandidate[] = await User.find(candidateFilter)
      .select(
        '_id name avatar bio papcorns interests lastActive recentMoods isOnline location joinDate journalCount gender traits attachment exposure embedding embeddingModel embeddingDim qualityScore topics'
      )
      .sort({ lastActive: -1, qualityScore: -1 })
      .skip(page * limit)
      .limit(limit * 4) // fetch extra to allow post-filtering by quality/vector
      .lean();

    // ------------------ Prepare texts/embeddings --------------------

    const myText = clampForEmbedding(selectUserText(me));
    const myTags = selectUserTags(me);

    // Prefer stored aggregate embedding if present AND matches model/dim AND has data
    const haveStoredMe =
      Array.isArray(me.embedding) &&
      me.embedding.length > 0 &&
      Number.isFinite(me.embeddingDim) &&
      typeof me.embeddingModel === 'string' &&
      me.embeddingModel === EMBEDDING_MODEL;

    const myBioVec = haveStoredMe ? (me.embedding as number[]) : GEMINI_API_KEY ? await getVec(myText) : [];
    const myTagVec = myTags.length && GEMINI_API_KEY ? await getVec(joinTagsForEmbedding(myTags)) : [];

    const embeddingUsable = myBioVec.length > 0;

    // decide degrade path if no embeddings available
    if (!embeddingUsable && !ALLOW_EMBEDDING_DEGRADE) {
      return res
        .status(503)
        .json({ error: 'Matching temporarily unavailable (embeddings disabled). Please try again shortly.' });
    }

    const myInterests = normalizeTags(me.interests);
    const myTraits = me.traits;

    // ------------------ Score candidates ----------------------------

    const scored = await Promise.all(
      rawCandidates.map(async (u, i) => {
        try {
          const id = String(u._id);

          // enforce not mixing models/shapes
          const candStoredOK =
            Array.isArray(u.embedding) &&
            u.embedding.length > 0 &&
            Number.isFinite(u.embeddingDim) &&
            typeof u.embeddingModel === 'string' &&
            u.embeddingModel === EMBEDDING_MODEL &&
            (!haveStoredMe || u.embeddingDim === (me.embeddingDim as number));

          const candText = clampForEmbedding(selectUserText(u));
          const candTagsJoined = joinTagsForEmbedding(selectUserTags(u));

          const candBioVec = candStoredOK
            ? (u.embedding as number[])
            : embeddingUsable && GEMINI_API_KEY
            ? await getVec(candText)
            : [];

          const candTagVec = embeddingUsable && GEMINI_API_KEY ? await getVec(candTagsJoined) : [];

          if (DEBUG_EMB && i < 2) {
            console.log(
              `[emb DEBUG] cand ${id} bioLen=${candBioVec.length} tagLen=${candTagVec.length} text~ ${redact(candText)}`
            );
          }

          // Embedding similarity (optional degrade) with dimension guard
          const bioSim =
            embeddingUsable && candBioVec.length && candBioVec.length === myBioVec.length
              ? cosineSimilarity(myBioVec, candBioVec)
              : 0;

          const tagSim =
            embeddingUsable &&
            candTagVec.length &&
            myTagVec.length &&
            candTagVec.length === myTagVec.length
              ? cosineSimilarity(myTagVec, candTagVec)
              : 0;

          // blend bio primary + tags secondary
          const simE = clamp01(0.8 * bioSim + 0.2 * tagSim);

          // Big Five + complementarity
          const candTraits = u.traits;
          const sBig5 = simBigFive(myTraits, candTraits);
          const sComp = compBigFive(myTraits, candTraits);

          // Attachment
          const aAdj = attachmentAdjustment(me.attachment, u.attachment);

          // Freshness & quality
          const fresh = freshnessScore(u.lastActive);
          const qual = qualityScore(u.qualityScore);

          // Diversity penalty (recency-weighted)
          const divPenalty = diversityPenalty(u.exposure);

          // If embeddings not usable, renormalize positive weights to sum=1, keep diversity penalty interpretable
          let score: number;
          if (!embeddingUsable) {
            const posWeights = {
              simBig5: W.simBig5,
              compBig5: W.compBig5,
              attachAdj: W.attachAdj,
              freshness: W.freshness,
              quality: W.quality,
            };
            const posSum =
              posWeights.simBig5 +
              posWeights.compBig5 +
              posWeights.attachAdj +
              posWeights.freshness +
              posWeights.quality;
            const norm = posSum > 0 ? 1 / posSum : 1;
            const posScore =
              norm *
              (posWeights.simBig5 * sBig5 +
                posWeights.compBig5 * sComp +
                posWeights.attachAdj * aAdj +
                posWeights.freshness * fresh +
                posWeights.quality * qual);
            // keep penalty scale modest relative to normalized score
            const penalty = Math.min(0.25, W.diversityPenalty) * divPenalty;
            score = posScore - penalty;
          } else {
            score =
              W.simE * simE +
              W.simBig5 * sBig5 +
              W.compBig5 * sComp +
              W.attachAdj * aAdj +
              W.freshness * fresh +
              W.quality * qual -
              W.diversityPenalty * divPenalty;
          }

          // mutual interests for UI
          const candInterests = normalizeTags(u.interests);
          const mutualInterests = [...new Set(myInterests.filter((i) => candInterests.includes(i)))].slice(0, 8);

          // avatar URL fix + final fallback
          const avatarRaw = String(u.avatar || '').trim();
          let avatarUrl = avatarRaw;
          if (!avatarRaw.startsWith('http') && !avatarRaw.startsWith('data:')) {
            const clean = avatarRaw.replace(/^\/+/, '');
            const pathPart = clean ? (clean.startsWith('avatars/') ? clean : `avatars/${clean}`) : 'avatars/default.svg';
            avatarUrl = frontendBase ? `${frontendBase}/${pathPart}` : '';
          }
          if (!avatarUrl) {
            const name = encodeURIComponent(u.name || 'User');
            avatarUrl = `https://ui-avatars.com/api/?name=${name}`;
          }

          const matchPercentage = Math.max(0, Math.min(100, Math.round(clamp01(score) * 100)));

          const reasons = buildExplanation(myInterests, candInterests, myTraits, candTraits);

          return {
            id,
            name: u.name || '',
            avatar: avatarUrl,
            bio: u.bio || '',
            interests: Array.isArray(u.interests) ? u.interests : [],
            recentMoods: Array.isArray(u.recentMoods) ? u.recentMoods.slice(0, 3) : [],
            journalCount: typeof u.journalCount === 'number' ? u.journalCount : 0,

            matchPercentage,
            score: clamp01(score),
            components: {
              simE,
              simBig5: sBig5,
              compBig5: sComp,
              attachAdj: aAdj,
              freshness: fresh,
              quality: qual,
              diversityPenalty: divPenalty,
            },

            isOnline: !!u.isOnline,
            location: u.location || '',
            joinedDate: u.joinDate ? new Date(u.joinDate).toISOString() : null,
            lastActive: u.lastActive || null,
            mutualInterests,
            gender: u.gender || null,

            reasons,
          };
        } catch (e) {
          if (DEBUG_EMB) {
            const errMsg = typeof e === 'object' && e !== null && 'message' in e ? (e as { message?: unknown }).message : String(e);
            console.warn(`[matchmaking] candidate ${String(u._id)} error:`, errMsg);
          }
          return null;
        }
      })
    );

    const valid = (scored.filter(Boolean) as NonNullable<typeof scored[number]>[]).sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) return b.matchPercentage - a.matchPercentage;
      const ta = a.lastActive ? new Date(a.lastActive).getTime() : 0;
      const tb = b.lastActive ? new Date(b.lastActive).getTime() : 0;
      return tb - ta;
    });

    // only return up to current page limit
    return res.json({
      page,
      limit,
      matches: valid.slice(0, limit),
      meta: {
        embeddingModel: EMBEDDING_MODEL,
        embeddingsUsed: !!(myBioVec.length && valid.some((m) => (m.components?.simE ?? 0) > 0)),
      },
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'message' in err) {
      console.error('[matchmaking] getMatches error:', (err as { message?: unknown }).message);
    } else {
      console.error('[matchmaking] getMatches error:', err);
    }
    return res.status(500).json({ error: 'Server error fetching matches' });
  }
};

export default getMatches;

// --------------------------- Ops Notes --------------------------------
// 1) Ensure MongoDB indexes for performance:
//    db.users.createIndex({ gender: 1, lastActive: -1 })
//    // Optional if enforcing precomputed vectors:
//    db.users.createIndex({ embeddingModel: 1, embeddingDim: 1 })
//
// 2) Keep DEBUG_EMB off in production to avoid logging noise.
// 3) Consider precomputing embeddings on profile edit / nightly job.
// 4) Add telemetry on component distributions to monitor drift.