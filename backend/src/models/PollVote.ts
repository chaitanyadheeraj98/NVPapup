import mongoose, { Document, Schema } from 'mongoose';

export interface IPollVote extends Document {
  pollId: mongoose.Types.ObjectId;
  voteKey: string; // HMAC(userId + ':' + pollId)
  optionIndex: number;
  createdAt: Date;
}

const pollVoteSchema = new Schema<IPollVote>({
  pollId: { type: Schema.Types.ObjectId, ref: 'Poll', required: true, index: true },
  voteKey: { type: String, required: true, unique: true }, // unique per poll/user
  optionIndex: { type: Number, required: true },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model<IPollVote>('PollVote', pollVoteSchema);