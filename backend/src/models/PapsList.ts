import mongoose, { Schema, Document, Model } from 'mongoose';

/**
 * PapsListDoc - saved "Pap" contact document for a user
 * - mutualInterests is stored separately (used by the UI)
 */
export interface PapsListDoc extends Document {
  ownerUserId: string;
  contactUserId: string;
  name: string;
  avatar?: string;
  bio?: string;
  interests?: string[];       // kept for compatibility
  mutualInterests?: string[]; // primary UI field
  recentMoods?: string[];
  journalCount?: number;
  matchPercentage?: number;
  isOnline?: boolean;
  location?: string;
  joinedDate?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const PapsListSchema = new Schema<PapsListDoc>(
  {
    ownerUserId: { type: String, required: true, index: true },
    contactUserId: { type: String, required: true, index: true },
    name: { type: String, required: true },

    avatar: { type: String },
    bio: { type: String },

    // keep both for compatibility; mutualInterests intended for display
    interests: { type: [String], default: [] },
    mutualInterests: { type: [String], default: [] },

    recentMoods: { type: [String], default: [] },
    journalCount: { type: Number, default: 0 },
    matchPercentage: { type: Number },
    isOnline: { type: Boolean, default: false },
    location: { type: String },
    joinedDate: { type: String },
  },
  { timestamps: true }
);

// ensure a user cannot save same contact twice
PapsListSchema.index({ ownerUserId: 1, contactUserId: 1 }, { unique: true });

// Export model (ensure model name matches imports elsewhere)
const PapsList: Model<PapsListDoc> =
  (mongoose.models?.PapsList as Model<PapsListDoc>) ||
  mongoose.model<PapsListDoc>('PapsList', PapsListSchema);

export default PapsList;