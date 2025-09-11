import { pipeline } from '@xenova/transformers';


import type { FeatureExtractionPipeline, FeatureExtractionPipelineOptions } from '@xenova/transformers';

let embedder: FeatureExtractionPipeline | null = null;
const MODEL_NAME = process.env.SBERT_MODEL_NAME || 'Xenova/all-MiniLM-L6-v2';

export async function getEmbedding(text: string): Promise<number[]> {
    if (!embedder) embedder = await pipeline('feature-extraction', MODEL_NAME);
    const output = await embedder(text, { pooling: 'mean', normalize: true } as FeatureExtractionPipelineOptions);
    return Array.from(output.data);
}

export const SBERT_MODEL_NAME = MODEL_NAME;