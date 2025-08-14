export interface Notification {
  id: number;
  avatar?: string; // optional avatar URL
  message: string;
  time: string;
  totalVotes?: number; // optional total vote count
}