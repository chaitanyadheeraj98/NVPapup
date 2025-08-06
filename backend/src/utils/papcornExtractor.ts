// Simple keyword extraction for Papcorns
export function extractPapcorns(journalText: string): string[] {
  // Example: extract keywords longer than 4 characters, lowercase, unique
  const words = journalText
    .toLowerCase()
    .match(/\b\w{5,}\b/g) || [];
  return Array.from(new Set(words));
}