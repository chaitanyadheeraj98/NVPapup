import mongoose, { Document, Schema, Model } from 'mongoose';

// Define numeric constraints and ranges
const MIN_SCORE = 0;
const MAX_SCORE = 100;
const DEFAULT_SCORE = 50;

// Enum types for categorical fields
export enum CommitmentPreference {
  CASUAL = 'casual',
  DATING = 'dating',
  LONG_TERM = 'long_term',
  MARRIAGE = 'marriage'
}

export enum AttachmentStyle {
  SECURE = 'secure',
  ANXIOUS = 'anxious',
  AVOIDANT = 'avoidant',
  FEARFUL = 'fearful'
}

export enum LoveLanguage {
  WORDS = 'words_of_affirmation',
  ACTS = 'acts_of_service',
  GIFTS = 'gifts',
  TIME = 'quality_time',
  TOUCH = 'physical_touch'
}

export enum ActivityLevel {
  SEDENTARY = 'sedentary',
  LOW = 'low',
  MODERATE = 'moderate',
  ACTIVE = 'active',
  VERY_ACTIVE = 'very_active'
}

export enum WorkLifeBalance {
  WORK_FOCUSED = 'work_focused',
  WORK_LEANING = 'work_leaning',
  BALANCED = 'balanced',
  LIFE_LEANING = 'life_leaning',
  LIFE_FOCUSED = 'life_focused'
}

export enum HealthOrientation {
  NEGLECTFUL = 'neglectful',
  REACTIVE = 'reactive',
  MINDFUL = 'mindful',
  PROACTIVE = 'proactive',
  OPTIMIZING = 'optimizing',
  INDIFFERENT = "indifferent"
}

export enum SocialLife {
  SOLITARY = 'solitary',
  SELECTIVE = 'selective',
  BALANCED = 'balanced',
  SOCIAL = 'social',
  VERY_SOCIAL = 'very_social'
}

export enum FamilyOrientation {
  INDEPENDENT = 'independent',
  OPEN = 'open',
  WANTS_FAMILY = 'wants_family',
  FAMILY_FOCUSED = 'family_focused',
  VERY_FAMILY_ORIENTED = 'very_family_oriented'
}

export enum CulturalViews {
  TRADITIONAL = 'traditional',
  CONVENTIONAL = 'conventional',
  BALANCED = 'balanced',
  PROGRESSIVE = 'progressive',
  VERY_PROGRESSIVE = 'very_progressive'
}

export enum PoliticalValues {
  CONSERVATIVE = 'conservative',
  MODERATE_CONSERVATIVE = 'moderate_conservative',
  CENTRIST = 'centrist',
  MODERATE_LIBERAL = 'moderate_liberal',
  LIBERAL = 'liberal'
}

export enum LifeGoals {
  CAREER = 'career',
  FAMILY = 'family',
  TRAVEL = 'travel',
  LEARNING = 'learning',
  CREATIVITY = 'creativity',
  FINANCIAL = 'financial',
  SPIRITUAL = 'spiritual',
  SOCIAL_IMPACT = 'social_impact'
}

export enum ConflictStyle {
  AVOIDING = 'avoiding',
  ACCOMMODATING = 'accommodating',
  COMPROMISING = 'compromising',
  COMPETING = 'competing',
  COLLABORATING = 'collaborating'
}

export enum HumorStyle {
  DRY = 'dry',
  SARCASTIC = 'sarcastic',
  SILLY = 'silly',
  WITTY = 'witty',
  DARK = 'dark'
}

export enum Expression {
  DIRECT = 'direct',         // <-- added
  RESERVED = 'reserved',
  SELECTIVE = 'selective',
  BALANCED = 'balanced',
  EXPRESSIVE = 'expressive',
  VERY_EXPRESSIVE = 'very_expressive'
}

// Scorecard interfaces to match types with the schema
export interface IPersonality {
  openness: number;
  extraversion: number;
  agreeableness: number;
  conscientiousness: number;
  emotional_stability: number;
}

export interface IRelationshipOrientation {
  commitment_preference: CommitmentPreference;
  attachment_style: AttachmentStyle;
  love_language: LoveLanguage[];
  romantic_risk_tolerance: number;
}

export interface ILifestyle {
  activity_level: ActivityLevel;
  work_life_balance: WorkLifeBalance;
  health_orientation: HealthOrientation;
  social_life: SocialLife;
}

export interface IValues {
  family_orientation: FamilyOrientation;
  cultural_views: CulturalViews;
  political_values: PoliticalValues;
  life_goals: LifeGoals[];
}

export interface ICommunicationStyle {
  conflict_style: ConflictStyle;
  humor_style: HumorStyle;
  expression: Expression;
  empathy: number;
}

export interface IProvenance {
  entry_count: number;
  last_updated_at: Date;
  model_version: string;
}

export interface IScorecard {
  personality: IPersonality;
  relationship_orientation: IRelationshipOrientation;
  lifestyle: ILifestyle;
  values: IValues;
  communication_style: ICommunicationStyle;
}

/**
 * IUserScorecard Document - includes mongoose timestamps (createdAt, updatedAt)
 */
export interface IUserScorecard extends Document {
  user_id: mongoose.Types.ObjectId;
  scorecard: IScorecard;
  provenance: IProvenance;
  createdAt?: Date;
  updatedAt?: Date;
}

// Schema definitions
const PersonalitySchema = new Schema<IPersonality>({
  openness: {
    type: Number,
    default: DEFAULT_SCORE,
    min: [MIN_SCORE, `Must be at least ${MIN_SCORE}`],
    max: [MAX_SCORE, `Must be at most ${MAX_SCORE}`],
    required: true
  },
  extraversion: {
    type: Number,
    default: DEFAULT_SCORE,
    min: [MIN_SCORE, `Must be at least ${MIN_SCORE}`],
    max: [MAX_SCORE, `Must be at most ${MAX_SCORE}`],
    required: true
  },
  agreeableness: {
    type: Number,
    default: DEFAULT_SCORE,
    min: [MIN_SCORE, `Must be at least ${MIN_SCORE}`],
    max: [MAX_SCORE, `Must be at most ${MAX_SCORE}`],
    required: true
  },
  conscientiousness: {
    type: Number,
    default: DEFAULT_SCORE,
    min: [MIN_SCORE, `Must be at least ${MIN_SCORE}`],
    max: [MAX_SCORE, `Must be at most ${MAX_SCORE}`],
    required: true
  },
  emotional_stability: {
    type: Number,
    default: DEFAULT_SCORE,
    min: [MIN_SCORE, `Must be at least ${MIN_SCORE}`],
    max: [MAX_SCORE, `Must be at most ${MAX_SCORE}`],
    required: true
  },
});

const RelationshipOrientationSchema = new Schema<IRelationshipOrientation>({
  commitment_preference: {
    type: String,
    enum: Object.values(CommitmentPreference),
    default: CommitmentPreference.DATING,
    required: true
  },
  attachment_style: {
    type: String,
    enum: Object.values(AttachmentStyle),
    default: AttachmentStyle.SECURE,
    required: true
  },
  love_language: {
    type: [String],
    enum: Object.values(LoveLanguage),
    default: [LoveLanguage.TIME, LoveLanguage.WORDS],
    required: true
  },
  romantic_risk_tolerance: {
    type: Number,
    default: DEFAULT_SCORE,
    min: [MIN_SCORE, `Must be at least ${MIN_SCORE}`],
    max: [MAX_SCORE, `Must be at most ${MAX_SCORE}`],
    required: true
  }
});

const LifestyleSchema = new Schema<ILifestyle>({
  activity_level: {
    type: String,
    enum: Object.values(ActivityLevel),
    default: ActivityLevel.MODERATE,
    required: true
  },
  work_life_balance: {
    type: String,
    enum: Object.values(WorkLifeBalance),
    default: WorkLifeBalance.BALANCED,
    required: true
  },
  health_orientation: {
    type: String,
    enum: Object.values(HealthOrientation),
    default: HealthOrientation.MINDFUL,
    required: true
  },
  social_life: {
    type: String,
    enum: Object.values(SocialLife),
    default: SocialLife.BALANCED,
    required: true
  }
});

const ValuesSchema = new Schema<IValues>({
  family_orientation: {
    type: String,
    enum: Object.values(FamilyOrientation),
    default: FamilyOrientation.OPEN,
    required: true
  },
  cultural_views: {
    type: String,
    enum: Object.values(CulturalViews),
    default: CulturalViews.BALANCED,
    required: true
  },
  political_values: {
    type: String,
    enum: Object.values(PoliticalValues),
    default: PoliticalValues.CENTRIST,
    required: true
  },
  life_goals: {
    type: [String],
    enum: Object.values(LifeGoals),
    default: [LifeGoals.CAREER, LifeGoals.TRAVEL],
    required: true
  }
});

const CommunicationStyleSchema = new Schema<ICommunicationStyle>({
  conflict_style: {
    type: String,
    enum: Object.values(ConflictStyle),
    default: ConflictStyle.COMPROMISING,
    required: true
  },
  humor_style: {
    type: String,
    enum: Object.values(HumorStyle),
    default: HumorStyle.WITTY,
    required: true
  },
  expression: {
    type: String,
    enum: Object.values(Expression),
    default: Expression.BALANCED,
    required: true
  },
  empathy: {
    type: Number,
    default: DEFAULT_SCORE,
    min: [MIN_SCORE, `Must be at least ${MIN_SCORE}`],
    max: [MAX_SCORE, `Must be at most ${MAX_SCORE}`],
    required: true
  }
});

const ProvenanceSchema = new Schema<IProvenance>({
  entry_count: {
    type: Number,
    default: 0,
    required: true
  },
  last_updated_at: {
    type: Date,
    default: Date.now,
    required: true
  },
  model_version: {
    type: String,
    default: 'rule-v1',
    required: true
  }
});

const ScorecardSchema = new Schema<IScorecard>({
  personality: {
    type: PersonalitySchema,
    required: true,
    default: () => ({})
  },
  relationship_orientation: {
    type: RelationshipOrientationSchema,
    required: true,
    default: () => ({})
  },
  lifestyle: {
    type: LifestyleSchema,
    required: true,
    default: () => ({})
  },
  values: {
    type: ValuesSchema,
    required: true,
    default: () => ({})
  },
  communication_style: {
    type: CommunicationStyleSchema,
    required: true,
    default: () => ({})
  }
});

// Enable timestamps to provide createdAt and updatedAt
const UserScorecardSchema = new Schema<IUserScorecard>({
  user_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
    index: true
  },
  scorecard: {
    type: ScorecardSchema,
    required: true,
    default: () => ({})
  },
  provenance: {
    type: ProvenanceSchema,
    required: true,
    default: () => ({})
  }
}, {
  timestamps: true
});

// Make sure we don't try to recreate the model if it already exists
const UserScorecard: Model<IUserScorecard> = (mongoose.models.UserScorecard as Model<IUserScorecard>) ||
  mongoose.model<IUserScorecard>('UserScorecard', UserScorecardSchema);

export default UserScorecard;