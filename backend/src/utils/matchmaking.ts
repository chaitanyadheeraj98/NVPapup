export type Traits = Partial<Record<'O' | 'C' | 'E' | 'A' | 'N', number>> & {
  sigma?: Partial<Record<'O' | 'C' | 'E' | 'A' | 'N', number>>;
  version?: string;
};

export type Attachment = Partial<Record<'secure' | 'anxious' | 'avoidant' | 'disorganized', number>>;

export type Exposure = { shownTo?: string[]; lastSeenAt?: Date[] };

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export const safeNum = (n: unknown, d = 0) =>
  typeof n === 'number' && Number.isFinite(n) ? n : d;

export const daysAgo = (d?: string | Date | null) =>
  d ? Math.max(0, (Date.now() - new Date(d).getTime()) / (24 * 3600 * 1000)) : Number.POSITIVE_INFINITY;

export function redact(text: string, max = 32): string {
  if (!text) return '';
  const trimmed = text.trim();
  return trimmed.length > max ? trimmed.slice(0, max) + '…' : trimmed;
}

export function normalizeTags(tags: unknown): string[] {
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

export function selectUserTags(user: { papcorns?: unknown; interests?: unknown }): string[] {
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

export function selectUserText(
  u: { bio?: unknown; interests?: unknown; papcorns?: unknown },
  minBioLen = 12
): string {
  const bio = sanitize(String(u.bio || ''));
  if (bio.length >= minBioLen) return bio;
  const ints = normalizeTags(u.interests);
  const tags = ints.length ? ints : normalizeTags(u.papcorns);
  return sanitize(tags.join(', '));
}

export function clampForEmbedding(s: string, max = 1500): string {
  return s.length > max ? s.slice(0, max) : s;
}

export function joinTagsForEmbedding(tags: string[], max = 1500): string {
  return clampForEmbedding(tags.join(', '), max);
}

export function normalizeVec(v: number[]): number[] {
  let n2 = 0;
  for (let i = 0; i < v.length; i++) n2 += (v[i] || 0) ** 2;
  const n = Math.sqrt(n2);
  if (!n) return v.slice();
  const out = new Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = (v[i] || 0) / n;
  return out;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  const an = normalizeVec(a);
  const bn = normalizeVec(b);
  let dot = 0;
  for (let i = 0; i < an.length; i++) dot += (an[i] || 0) * (bn[i] || 0);
  return clamp01(dot);
}

export function simBigFive(a?: Traits, b?: Traits): number {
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

export function compBigFive(a?: Traits, b?: Traits): number {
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

export function attachmentAdjustment(a?: Attachment, b?: Attachment): number {
  if (!a || !b) return 0;
  const pSecure = 0.5 * (safeNum(a.secure) + safeNum(b.secure));
  const avoidPair = safeNum(a.avoidant) * safeNum(b.avoidant);
  const anxPair = safeNum(a.anxious) * safeNum(b.anxious);
  const g = (x: number) => clamp01(x);
  const h = (x: number) => Math.min(0.3, x);
  return clamp01(g(pSecure) - h(avoidPair) - h(anxPair));
}

export function freshnessScore(lastActive?: string | Date | null): number {
  const d = daysAgo(lastActive);
  if (!Number.isFinite(d)) return 0;
  const tau = 14;
  return clamp01(Math.exp(-d / tau));
}

export function qualityScore(q?: number): number {
  return clamp01(safeNum(q, 0.5));
}

export function diversityPenalty(exposure?: Exposure): number {
  const times = exposure?.lastSeenAt ?? [];
  if (!Array.isArray(times) || times.length === 0) return 0;
  const now = Date.now();
  let accum = 0;
  for (const t of times) {
    const ts = new Date(t as string | number | Date).getTime();
    if (!Number.isFinite(ts)) continue;
    const days = Math.max(0, (now - ts) / (24 * 3600 * 1000));
    const weight = Math.exp(-days / 7);
    accum += weight;
  }
  const penalty = Math.min(0.5, accum / 10);
  return clamp01(penalty);
}

export function buildExplanation(
  myTags: string[],
  candTags: string[],
  myTraits?: Traits,
  candTraits?: Traits
) {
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
