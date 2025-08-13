import mongoose, { Document, Schema } from 'mongoose';

export interface IPoll extends Document {
  question: string;
  options: string[];
  votes: number[];
  createdBy: mongoose.Types.ObjectId;
  expiresAt: Date;
  createdAt: Date;
}

const pollSchema = new Schema<IPoll>({
  question: { type: String, required: true },
  options: { type: [String], required: true },
  votes: { type: [Number], required: true, default: [] },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true, index: true },
  createdAt: { type: Date, default: Date.now },
});

// Add TTL index for automatic expiration/deletion of polls
pollSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Poll = mongoose.model<IPoll>('Poll', pollSchema);

export default Poll;