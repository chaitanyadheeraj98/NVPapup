// papcornExtractor.ts
// Extract unique, lowercase Papcorns from AI-generated tags ONLY.
// Kept the original signature for backward compatibility: the first
// parameter is ignored now.
export function extractPapcorns(_journalText: string, aiTags: string[] = []): string[] {
  if (!Array.isArray(aiTags) || aiTags.length === 0) return [];

  // Normalize: to string, trim, lowercase, remove extra punctuation,
  // collapse spaces, and drop empty/very short items.
  const cleaned = aiTags
    .map(t => String(t))
    .map(t => t.trim().toLowerCase())
    // keep letters/numbers/spaces/hyphens only (Unicode-safe)
    .map(t => t.replace(/[^\p{L}\p{N}\s-]/gu, ''))
    .map(t => t.replace(/\s+/g, ' ').trim())
    .filter(t => t.length >= 3);

  // De-duplicate while preserving order
  return Array.from(new Set(cleaned));
}
