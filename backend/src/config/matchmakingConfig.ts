import dotenv from 'dotenv';

dotenv.config();

/**
 * Weights used to blend different matchmaking components.
 * Each value should be between 0 and 1 and can be overridden via env vars.
 * Defaults are tuned for balanced matching.
 */
export const MATCH_WEIGHTS = {
  /** Embedding similarity weight (0-1). Default: 0.45 */
  simE: Number(process.env.W_SIM_E ?? 0.45),
  /** Big Five similarity weight (0-1). Default: 0.30 */
  simBig5: Number(process.env.W_SIM_BIG5 ?? 0.30),
  /** Big Five complementarity weight (0-1). Default: 0.10 */
  compBig5: Number(process.env.W_COMP_BIG5 ?? 0.10),
  /** Attachment adjustment weight (0-1). Default: 0.07 */
  attachAdj: Number(process.env.W_ATTACH ?? 0.07),
  /** Recency/freshness weight (0-1). Default: 0.05 */
  freshness: Number(process.env.W_FRESH ?? 0.05),
  /** Quality score weight (0-1). Default: 0.03 */
  quality: Number(process.env.W_QUALITY ?? 0.03),
  /** Diversity penalty weight (0-1). Default: 0.10 */
  diversityPenalty: Number(process.env.W_DIVERSITY ?? 0.10),
};

/**
 * Miscellaneous matchmaking constants. Values can be overridden via env vars.
 */
export const MATCH_BLEND = {
  /** Days a user must be active to be considered. Default: 60 */
  activeDaysWindow: Number(process.env.MATCH_ACTIVE_DAYS ?? 60),
  /** Default page size for match results. Default: 50 */
  pageLimitDefault: Number(process.env.MATCH_PAGE_LIMIT ?? 50),
  /** Maximum allowed page size. Default: 200 */
  pageLimitMax: Number(process.env.MATCH_PAGE_LIMIT_MAX ?? 200),
  /** Allow degrading when embeddings are missing. Default: true */
  allowEmbeddingDegrade: process.env.MATCH_EMBED_DEGRADE !== '0',
};

export default {
  weights: MATCH_WEIGHTS,
  blend: MATCH_BLEND,
};
