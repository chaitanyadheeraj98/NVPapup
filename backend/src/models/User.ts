import mongoose, { Document, Schema, Model } from 'mongoose';
import bcrypt from 'bcrypt';
import { extractPapcorns } from '../utils/papcornExtractor';

// Extend Model type to include your static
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
  };
  interests: string[];
  location?: string;
  isOnline: boolean;
  lastActive: Date;
  journalCount: number;
  papcorns?: string[]; // Add this line
  journalCredits: number;         // Number of credits earned
  creditsToMatch: number;         // Credits required to unlock a match
  comparePassword(candidatePassword: string): Promise<boolean>;
  matchProgress?: number; // Add this line
  credits?: number;
  walletTransactions?: IWalletTxn[];
}

// Add this interface for statics
export interface IUserModel extends Model<IUser> {
  updatePapcornsFromJournal(userId: string, journalText: string): Promise<void>;
}

// Add WalletTxn interface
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

// WalletTxnSchema
const WalletTxnSchema = new mongoose.Schema({
  type: { type: String, enum: ['earn', 'spend'], required: true },
  amount: { type: Number, required: true, min: 1 },
  source: { type: String, enum: ['journal', 'streak', 'referral', 'bonus', 'shop'], required: true },
  refId: { type: String },
  note: { type: String },
  balanceAfter: { type: Number, required: true },
  createdAt: { type: Date, default: Date.now }
}, { _id: true });

const UserSchema: Schema<IUser> = new Schema({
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
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters long'],
    select: false // Password will be selected by default, but can be excluded in queries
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
    }
  },
  interests: [{
    type: String,
    trim: true
  }],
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
  papcorns: { type: [String], default: [] }, // Add this line
  journalCredits: {
    type: Number,
    default: 0
  },
  creditsToMatch: {
    type: Number,
    default: 100 // You can adjust this default as needed
  },
  credits: { type: Number, default: 0 }, // Add this line
  walletTransactions: { type: [WalletTxnSchema], default: [] }, // Add this line
}, {
  timestamps: true
});

// Hash password before saving
UserSchema.pre('save', async function(this: IUser, next) {
  if (!this.isModified('password')) return next();
  
  const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS || '12');
  this.password = await bcrypt.hash(this.password as string, saltRounds);
  next();
});

// Compare password method
UserSchema.methods.comparePassword = async function(this: IUser, candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

// Add this static method to UserSchema for updating papcorns
UserSchema.statics.updatePapcornsFromJournal = async function(userId: string, journalText: string) {
  const papcorns = extractPapcorns(journalText);
  await this.findByIdAndUpdate(userId, { papcorns });
};

// Add a virtual property for progress percentage
UserSchema.virtual('matchProgress').get(function (this: IUser) {
  if (!this.creditsToMatch || this.creditsToMatch === 0) return 0;
  return Math.min(100, Math.round((this.journalCredits / this.creditsToMatch) * 100));
});

// Ensure virtuals are included in toJSON
UserSchema.set('toJSON', { virtuals: true });
UserSchema.set('toObject', { virtuals: true });

// Use IUserModel for the model type
export default mongoose.model<IUser, IUserModel>('User', UserSchema);