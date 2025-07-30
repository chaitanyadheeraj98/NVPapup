export type JournalEntry = {
  _id: string;
  title: string;
  content: string;
  mood: number | string; // Adjust type as needed (number if mood is a score, string if it's a label)
  date: string;
  tags?: string[];
  // Add other fields if your journal entries have more properties

};