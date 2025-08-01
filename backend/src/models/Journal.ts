import mongoose, { Document, Schema } from 'mongoose';
export interface IJournal extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  content: string;
  mood?: string;
  tags: string[];
  date: Date;
  isPrivate: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const journalSchema = new Schema<IJournal>({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  content: {
    type: String,
    required: true,
    maxlength: 5000
  },
  mood: {
    type: String,
    enum: ['excited', 'happy', 'neutral', 'sad', 'anxious', 'angry', 'grateful', 'productive'],
    default: 'neutral'
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  date: {
    type: Date,
    default: Date.now
  },
  isPrivate: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Index for efficient queries
journalSchema.index({ userId: 1, date: -1 });
journalSchema.index({ userId: 1, tags: 1 });
journalSchema.index({ userId: 1, _id: 1 }); // Compound index for fast user/journal lookup

export default mongoose.model<IJournal>('Journal', journalSchema);