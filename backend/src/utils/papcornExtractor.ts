// Simple keyword extraction for Papcorns
export function extractPapcorns(journalText: string, aiTags: string[] = []): string[] {
  // Extract keywords longer than 4 characters, lowercase, unique
  const words = journalText
    .toLowerCase()
    .match(/\b\w{5,}\b/g) || [];
  // Combine unique words and aiTags (all lowercase)
  return Array.from(new Set([
    ...words,
    ...aiTags.map(tag => tag.toLowerCase())
  ]));
}