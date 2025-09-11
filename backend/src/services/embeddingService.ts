import { getEmbedding, SBERT_MODEL_NAME } from '../utils/embedSbert';
import logger from '../utils/logger';

// Embedding service with simple process-wide LRU cache

type Vec = number[];
type LRUEntry = { key: string; vec: Vec };

const MAX_EMBED_TEXT = Number(process.env.MATCH_MAX_EMBED_TEXT ?? 1500);
const LRU_CAP = Number(process.env.MATCH_EMBED_LRU_CAP ?? 1500);
const EMBED_CONCURRENCY = Number(process.env.MATCH_EMBED_CONCURRENCY ?? 3);
const EMBEDDING_MODEL = SBERT_MODEL_NAME;
const DEBUG_EMB = process.env.DEBUG_EMB === '1';

const embedLRU: Map<string, LRUEntry> = new Map();

function lruGet(key: string): Vec | undefined {
  const hit = embedLRU.get(key);
  if (!hit) return;
  embedLRU.delete(key);
  embedLRU.set(key, hit);
  return hit.vec;
}

function lruSet(key: string, vec: Vec) {
  if (embedLRU.has(key)) embedLRU.delete(key);
  embedLRU.set(key, { key, vec });
  if (embedLRU.size > LRU_CAP) {
    const firstKey = embedLRU.keys().next().value as string | undefined;
    if (firstKey) embedLRU.delete(firstKey);
  }
}

const keyOf = (s: string) => (s ? s : '__EMPTY__');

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

function clampForEmbedding(s: string, max = MAX_EMBED_TEXT): string {
  const arr = Array.from(String(s || ''));
  return arr.length > max ? arr.slice(0, max - 1).join('') + '…' : arr.join('');
}

function redact(text: string, max = 32) {
  if (!text) return '';
  const trimmed = text.trim();
  return trimmed.length > max ? trimmed.slice(0, max) + '…' : trimmed;
}

export async function getVec(text: string): Promise<Vec> {
  const s = clampForEmbedding(String(text || ''));
  const k = keyOf(s);
  const had = lruGet(k);
  if (had) return had;
  const vec = await embedQueue.run(() => getEmbedding(s));
  lruSet(k, vec.length ? vec : []);
  if (DEBUG_EMB && vec.length) {
    logger.info({ message: '[emb] ok:', model: EMBEDDING_MODEL, length: vec.length, text: redact(s) });
  }
  return vec;
}

