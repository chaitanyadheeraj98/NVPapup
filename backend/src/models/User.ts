import mongoose, { Document, Schema, Model } from 'mongoose';
import bcrypt from 'bcrypt';
import { extractPapcorns } from '../utils/papcornExtractor';
import { MIN_AGE, MAX_AGE } from '../constants/ageLimits';
import logger from '../utils/logger';

// ----- Types -----
export interface IWalletTxn {
  _id?: string;
  type: 'earn' | 'spend';
  amount: number;
  source: 'journal' | 'streak' | 'referral' | 'bonus' | 'shop';
  refId?: string;
  note?: string;
  balanceAfter: number;
  createdAt?: Date;
}

export interface IUser extends Document {
  _id: string;
  name: string;
  email: string;
  password: string;
  avatar?: string;
  bio?: string;
  joinDate: Date;
  preferences: {
    theme: 'light' | 'dark' | 'auto';
    notifications: boolean;
    privacy: 'private' | 'friends' | 'public';
    autoBioEnabled?: boolean;
  };
  interests: string[];
  location?: string;
  isOnline: boolean;
  lastActive: Date;
  journalCount: number;
  papcorns?: string[];
  journalCredits: number;
  creditsToMatch: number;
  comparePassword(candidatePassword: string): Promise<boolean>;
  matchProgress?: number;
  credits?: number;
  walletTransactions?: IWalletTxn[];
  gender: 'male' | 'female';
  age: number;

  // NEW fields for hybrid scoring / embeddings
  traits?: Record<'O' | 'C' | 'E' | 'A' | 'N', number> & {
    sigma?: Partial<Record<'O' | 'C' | 'E' | 'A' | 'N', number>>;
    version?: string;
  };
  attachment?: Partial<Record<'secure' | 'anxious' | 'avoidant' | 'disorganized', number>>;
  exposure?: { shownTo?: string[]; lastSeenAt?: Date[] };
  embedding?: number[];
  embeddingModel?: string;
  embeddingDim?: number;
  qualityScore?: number;
  topics?: string[];
}

export interface IUserModel extends Model<IUser> {
  updatePapcornsFromJournal(userId: string, journalTextOrAiTags?: string[] | string): Promise<void>;
}

// ----- Schemas -----
const WalletTxnSchema = new mongoose.Schema<IWalletTxn>(
  {
    type: { type: String, enum: ['earn', 'spend'], required: true },
    amount: { type: Number, required: true, min: 1 },
    source: { type: String, enum: ['journal', 'streak', 'referral', 'bonus', 'shop'], required: true },
    refId: { type: String },
    note: { type: String },
    balanceAfter: { type: Number, required: true },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const UserSchema = new Schema<IUser, IUserModel>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long'],
      maxlength: [50, 'Name cannot exceed 50 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Please enter a valid email']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters long'],
      select: false
    },
    avatar: {
      type: String,
      default: '👤'
    },
    bio: {
      type: String,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
      default: ''
    },
    joinDate: {
      type: Date,
      default: Date.now
    },
    preferences: {
      theme: {
        type: String,
        enum: ['light', 'dark', 'auto'],
        default: 'light'
      },
      notifications: {
        type: Boolean,
        default: true
      },
      privacy: {
        type: String,
        enum: ['private', 'friends', 'public'],
        default: 'private'
      },
      autoBioEnabled: { type: Boolean, default: false }
    },
    interests: [
      {
        type: String,
        trim: true
      }
    ],
    location: {
      type: String,
      trim: true,
      maxlength: [100, 'Location cannot exceed 100 characters']
    },
    isOnline: {
      type: Boolean,
      default: false
    },
    lastActive: {
      type: Date,
      default: Date.now
    },
    journalCount: {
      type: Number,
      default: 0
    },
    papcorns: { type: [String], default: [] },
    journalCredits: {
      type: Number,
      default: 0
    },
    creditsToMatch: {
      type: Number,
      default: 100
    },
    credits: { type: Number, default: 0 },
    walletTransactions: { type: [WalletTxnSchema], default: [] },
    gender: {
      type: String,
      enum: ['male', 'female'],
      required: [true, 'Gender is required']
    },
    age: {
      type: Number,
      min: [MIN_AGE, `You must be at least ${MIN_AGE} years old`],
      max: [MAX_AGE, 'Please enter a valid age'],
      required: [true, 'Age is required']
    },

    // NEW fields
    traits: { type: Object, default: {} },
    attachment: { type: Object, default: {} },
    exposure: {
      shownTo: { type: [String], default: [] },
      lastSeenAt: { type: [Date], default: [] }
    },
    embedding: { type: [Number], default: [] },
    embeddingModel: { type: String },
    embeddingDim: { type: Number },
    qualityScore: { type: Number, default: 0.5 },
    topics: { type: [String], default: [] }
  },
  {
    timestamps: true
  }
);

// ----- Hooks & Methods -----
UserSchema.pre('save', async function (this: IUser, next) {
  if (!this.isModified('password')) return next();

  const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10);
  this.password = await bcrypt.hash(this.password as string, saltRounds);
  next();
});

UserSchema.methods.comparePassword = async function (this: IUser, candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

// ----- Statics -----
UserSchema.statics.updatePapcornsFromJournal = async function (userId: string, journalTextOrAiTags?: string[] | string) {
  try {
    if (!userId) return;
    if (Array.isArray(journalTextOrAiTags) && journalTextOrAiTags.length > 0) {
      const papcorns = extractPapcorns('', journalTextOrAiTags);
      if (!papcorns || papcorns.length === 0) return;
      await this.findByIdAndUpdate(userId, {
        $addToSet: { interests: { $each: papcorns } },
        $set: { papcorns }
      });
    }
    return;
  } catch (err) {
    logger.error('updatePapcornsFromJournal error (non-fatal):', err);
  }
};

// ----- Virtuals -----
UserSchema.virtual('matchProgress').get(function (this: IUser) {
  if (!this.creditsToMatch || this.creditsToMatch === 0) return 0;
  return Math.min(100, Math.round((this.journalCredits / this.creditsToMatch) * 100));
});

UserSchema.set('toJSON', { virtuals: true });
UserSchema.set('toObject', { virtuals: true });

// ----- Model -----
export default mongoose.model<IUser, IUserModel>('User', UserSchema);
