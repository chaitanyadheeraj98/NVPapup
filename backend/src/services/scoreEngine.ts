import { 
  IScorecard,
  IPersonality,
  IRelationshipOrientation,
  ILifestyle,
  IValues,
  ICommunicationStyle,
  CommitmentPreference,
  AttachmentStyle,
  LoveLanguage,
  ActivityLevel,
  WorkLifeBalance,
  HealthOrientation,
  SocialLife,
  FamilyOrientation,
  CulturalViews,
  PoliticalValues,
  LifeGoals,
  ConflictStyle,
  HumorStyle,
  Expression
} from '../models/UserScorecard';

// Constants
const DEFAULT_SCORE = 50;
const MIN_SCORE = 0;
const MAX_SCORE = 100;
const DEFAULT_MAX_DELTA = 1.5;
const DEFAULT_DECAY_PER_DAY = 0.98;
const MIDPOINT = 50;

/**
 * Delta interface represents possible changes to a scorecard
 */
export interface Delta {
  personality?: Partial<IPersonality>;
  relationship_orientation?: Partial<IRelationshipOrientation>;
  lifestyle?: Partial<ILifestyle>;
  values?: Partial<IValues>;
  communication_style?: Partial<ICommunicationStyle>;
}

/**
 * Options for scorecard calculations
 */
export interface ScoreOptions {
  decayPerDay?: number;
  maxDelta?: number;
  midpoint?: number;
}

/**
 * Clamp a delta value to prevent extreme changes from a single journal entry
 */
export function clampDelta(delta: number, maxDelta: number = DEFAULT_MAX_DELTA): number {
  return Math.min(Math.max(delta, -maxDelta), maxDelta);
}

/**
 * Apply time decay to a value, pushing it toward the midpoint over time
 */
export function applyDecay(
  value: number,
  lastUpdated: Date | null,
  options: ScoreOptions = {}
): number {
  const decayPerDay = options.decayPerDay || DEFAULT_DECAY_PER_DAY;
  const midpoint = options.midpoint || MIDPOINT;

  if (!lastUpdated) return value;

  const now = new Date();
  const daysDiff = (now.getTime() - lastUpdated.getTime()) / (1000 * 60 * 60 * 24);
  
  if (daysDiff <= 0) return value;

  // Calculate decay factor based on days passed
  const decayFactor = Math.pow(decayPerDay, daysDiff);

  // Apply decay: value moves toward midpoint by (1-decayFactor)
  return midpoint + (value - midpoint) * decayFactor;
}

/**
 * Bound a value to the min/max score range
 */
export function boundValue(value: number): number {
  return Math.min(Math.max(value, MIN_SCORE), MAX_SCORE);
}

/**
 * Progress through an enum's ordered values
 */
export function progressEnum<T extends string>(
  currentValue: T,
  enumValues: T[],
  steps: number
): T {
  const currentIndex = enumValues.indexOf(currentValue);
  const newIndex = Math.min(
    Math.max(0, currentIndex + steps),
    enumValues.length - 1
  );
  return enumValues[newIndex];
}

/**
 * Extract signals from text using deterministic rules
 * Returns partial delta with trait changes
 */
export function extractSignals(text: string): Partial<Delta> {
  // Normalize text for matching
  const normalizedText = text.toLowerCase();
  
  // Initialize delta object
  const delta: Delta = {
    personality: {} as Partial<IPersonality>,
    relationship_orientation: {} as Partial<IRelationshipOrientation>,
    lifestyle: {} as Partial<ILifestyle>,
    values: {} as Partial<IValues>,
    communication_style: {} as Partial<ICommunicationStyle>
  };

  // Map of keywords to trait delta adjustments
  const keywordTraitMap: Array<[RegExp, Delta]> = [
    // Personality traits
    [/\b(plan|schedule|routine|consistent|discipline|task|organize|responsible|punctual)\b/g, {
      personality: { conscientiousness: 1.0 }
    }],
    [/\b(grateful|calm|peace|joy|proud|love|kind|helpful|forgiving|cooperative)\b/g, {
      personality: { agreeableness: 0.6, emotional_stability: 0.8 }
    }],
    [/\b(party|friends|event|meet|hangout|social|gathering|crowd|outgoing)\b/g, {
      personality: { extraversion: 0.7 },
      lifestyle: { social_life: SocialLife.SOCIAL }
    }],
    [/\b(adventure|spontaneous|risk|new|explore|curious|creative|artistic|culture)\b/g, {
      personality: { openness: 0.8 }
    }],
    [/\b(worry|anxious|stress|fear|nervous|overwhelmed|tension|pressure)\b/g, {
      personality: { emotional_stability: -0.7 }
    }],
    
    // Family orientation
    [/\b(family|home|kids|children|parents|partner|marriage|wedding)\b/g, {
      values: { family_orientation: FamilyOrientation.WANTS_FAMILY },
      relationship_orientation: { commitment_preference: CommitmentPreference.LONG_TERM }
    }],
    [/\b(baby|parent|child|raising|nurture|future generations)\b/g, {
      values: { family_orientation: FamilyOrientation.FAMILY_FOCUSED }
    }],
    
    // Work life balance
    [/\b(work|career|job|ambition|professional|success|achievement|promotion|business)\b/g, {
      lifestyle: { work_life_balance: WorkLifeBalance.WORK_LEANING },
      values: { life_goals: [LifeGoals.CAREER, LifeGoals.FINANCIAL] }
    }],
    [/\b(overwork|burnout|workaholic|deadline)\b/g, {
      lifestyle: { work_life_balance: WorkLifeBalance.WORK_FOCUSED }
    }],
    
    // Health orientation
    [/\b(exercise|gym|workout|fitness|health|nutrition|diet|run|activity|wellness)\b/g, {
      lifestyle: { 
        health_orientation: HealthOrientation.PROACTIVE,
        activity_level: ActivityLevel.ACTIVE
      }
    }],
    
    // Communication style
    [/\b(listen|understand|empathy|compassion|perspective|feelings)\b/g, {
      communication_style: { empathy: 0.8 }
    }],
    [/\b(argument|fight|disagree|conflict|tension|debate)\b/g, {
      communication_style: { conflict_style: ConflictStyle.COMPETING }
    }],
    [/\b(compromise|middle ground|balance|negotiate)\b/g, {
      communication_style: { conflict_style: ConflictStyle.COMPROMISING }
    }],
    [/\b(avoid|ignore|sidestep|walk away)\b/g, {
      communication_style: { conflict_style: ConflictStyle.AVOIDING }
    }],
    
    // Humor
    [/\b(joke|laugh|funny|humor|comedy)\b/g, {
      communication_style: { humor_style: HumorStyle.WITTY }
    }],
    [/\b(sarcasm|sarcastic|irony|ironic)\b/g, {
      communication_style: { humor_style: HumorStyle.SARCASTIC }
    }],
    [/\b(silly|goofy|playful|childish)\b/g, {
      communication_style: { humor_style: HumorStyle.SILLY }
    }],
    
    // Relationship style
    [/\b(commitment|long term|future together|building together)\b/g, {
      relationship_orientation: { commitment_preference: CommitmentPreference.LONG_TERM }
    }],
    [/\b(casual|dating|short term|playing the field)\b/g, {
      relationship_orientation: { commitment_preference: CommitmentPreference.CASUAL }
    }],
    [/\b(marriage|wedding|spouse|married|lifetime)\b/g, {
      relationship_orientation: { commitment_preference: CommitmentPreference.MARRIAGE }
    }],
    
    // Love languages
    [/\b(compliment|praise|encouragement|words)\b/g, {
      relationship_orientation: { love_language: [LoveLanguage.WORDS] }
    }],
    [/\b(help|assist|service|chore|task|support)\b/g, {
      relationship_orientation: { love_language: [LoveLanguage.ACTS] }
    }],
    [/\b(gift|present|surprise|token)\b/g, {
      relationship_orientation: { love_language: [LoveLanguage.GIFTS] }
    }],
    [/\b(time|attention|together|presence)\b/g, {
      relationship_orientation: { love_language: [LoveLanguage.TIME] }
    }],
    [/\b(touch|physical|hug|cuddle|intimate)\b/g, {
      relationship_orientation: { love_language: [LoveLanguage.TOUCH] }
    }],
    
    // Political/cultural values
    [/\b(tradition|traditional|conservative|values|heritage)\b/g, {
      values: { 
        cultural_views: CulturalViews.CONVENTIONAL, 
        political_values: PoliticalValues.MODERATE_CONSERVATIVE 
      }
    }],
    [/\b(progress|progressive|liberal|change|reform|equity)\b/g, {
      values: { 
        cultural_views: CulturalViews.PROGRESSIVE, 
        political_values: PoliticalValues.MODERATE_LIBERAL 
      }
    }],
    [/\b(balance|center|moderate|middle|bipartisan)\b/g, {
      values: { 
        political_values: PoliticalValues.CENTRIST 
      }
    }]
  ];

  // Apply all keyword checks to find signals
  for (const [pattern, changes] of keywordTraitMap) {
    // Count matches for the pattern
    const matches = (normalizedText.match(pattern) || []).length;
    if (matches > 0) {
      // Apply numeric changes proportional to match count, but with diminishing returns
      const intensityFactor = Math.min(1.0, 0.5 + (matches * 0.1));
      
      // Personality traits (numeric)
      if (changes.personality) {
        for (const [trait, value] of Object.entries(changes.personality)) {
          if (typeof value === 'number') {
            delta.personality![trait as keyof IPersonality] = 
              (delta.personality![trait as keyof IPersonality] || 0) + value * intensityFactor;
          }
        }
      }
      
      // Communication style (mixed)
      if (changes.communication_style) {
        for (const [trait, value] of Object.entries(changes.communication_style)) {
          if (typeof value === 'number') {
            if (!delta.communication_style) delta.communication_style = {} as Partial<ICommunicationStyle>;
            
            // Handle numeric properties specifically - only empathy is a numeric property
            if (trait === 'empathy') {
              const prevValue = typeof delta.communication_style.empathy === 'number'
                ? delta.communication_style.empathy
                : 0;
              delta.communication_style.empathy = prevValue + value * intensityFactor;
            }
          } else if (value !== undefined) {
            if (trait === 'conflict_style') {
              delta.communication_style!.conflict_style = value as ConflictStyle;
            } else if (trait === 'humor_style') {
              delta.communication_style!.humor_style = value as HumorStyle;
            } else if (trait === 'expression') {
              delta.communication_style!.expression = value as Expression;
            } else {
              // Fallback for any other properties
              (delta.communication_style as Record<string, unknown>)[trait] = value;
            }
          }
        }
      }
      
      // Relationship orientation (mixed)
      if (changes.relationship_orientation) {
        for (const [trait, value] of Object.entries(changes.relationship_orientation)) {
          if (trait === 'love_language' && Array.isArray(value)) {
            delta.relationship_orientation!.love_language = [
              ...(delta.relationship_orientation!.love_language || []),
              ...value
            ];
          } else if (typeof value === 'number' && typeof (delta.relationship_orientation as Partial<IRelationshipOrientation>)[trait as keyof IRelationshipOrientation] === 'number') {
            (delta.relationship_orientation as Record<string, number>)[trait] = 
              ((delta.relationship_orientation as Record<string, number>)[trait] || 0) + value * intensityFactor;
          } else if (value !== undefined) {
            (delta.relationship_orientation as Record<keyof IRelationshipOrientation, unknown>)[trait as keyof IRelationshipOrientation] = value;
          }
        }
      }
      
      // Lifestyle (categorical)
      if (changes.lifestyle) {
        for (const [trait, value] of Object.entries(changes.lifestyle)) {
          if (value !== undefined) {
            if (!delta.lifestyle) delta.lifestyle = {};
            (delta.lifestyle as Record<keyof ILifestyle, unknown>)[trait as keyof ILifestyle] = value;
          }
        }
      }
      
      // Values (mixed)
      if (changes.values) {
        for (const [trait, value] of Object.entries(changes.values)) {
          if (trait === 'life_goals' && Array.isArray(value)) {
            delta.values!.life_goals = [
              ...(delta.values!.life_goals || []),
              ...value
            ];
          } else if (value !== undefined) {
            (delta.values as Record<keyof IValues, unknown>)[trait as keyof IValues] = value;
          }
        }
      }
    }
  }

  // Remove empty sections and deduplicate arrays
  if (delta.relationship_orientation?.love_language) {
    delta.relationship_orientation.love_language = 
      Array.from(new Set(delta.relationship_orientation.love_language));
  }
  
  if (delta.values?.life_goals) {
    delta.values.life_goals = Array.from(new Set(delta.values.life_goals));
  }
  
  // Clean up empty objects in the delta
  for (const section of Object.keys(delta) as Array<keyof Delta>) {
    if (delta[section] && Object.keys(delta[section]!).length === 0) {
      delete delta[section];
    }
  }

  return delta;
}

/**
 * Apply deltas to a scorecard, with decay over time
 */
export function applyDeltas(
  oldScorecard: IScorecard,
  deltas: Delta,
  lastUpdated: Date | null,
  options: ScoreOptions = {}
): IScorecard {
  const maxDelta = options.maxDelta || DEFAULT_MAX_DELTA;
  
  // Deep clone the scorecard to avoid mutations
  const newScorecard: IScorecard = JSON.parse(JSON.stringify(oldScorecard));
  
  // Apply personality deltas (numeric)
  if (deltas.personality) {
    for (const trait of Object.keys(deltas.personality) as Array<keyof IPersonality>) {
      // Start with current value or default
      const currentValue = typeof oldScorecard.personality[trait] === 'number'
        ? oldScorecard.personality[trait]
        : DEFAULT_SCORE;
      
      // Apply decay based on time since last update
      const decayedValue = applyDecay(currentValue, lastUpdated, options);
      
      // Get delta value and clamp it
      const delta = deltas.personality[trait] || 0;
      const clampedDelta = clampDelta(delta, maxDelta);
      
      // Apply clamped delta and bound to valid range
      newScorecard.personality[trait] = boundValue(decayedValue + clampedDelta);
    }
  }
  
  // Apply relationship orientation deltas
  if (deltas.relationship_orientation) {
    // Handle numeric traits
    if (typeof deltas.relationship_orientation.romantic_risk_tolerance === 'number') {
      const currentValue = typeof oldScorecard.relationship_orientation.romantic_risk_tolerance === 'number'
        ? oldScorecard.relationship_orientation.romantic_risk_tolerance
        : DEFAULT_SCORE;
      
      const decayedValue = applyDecay(currentValue, lastUpdated, options);
      const delta = deltas.relationship_orientation.romantic_risk_tolerance;
      const clampedDelta = clampDelta(delta, maxDelta);
      
      newScorecard.relationship_orientation.romantic_risk_tolerance = 
        boundValue(decayedValue + clampedDelta);
    }
    
    // Handle categorical traits
    if (deltas.relationship_orientation.commitment_preference) {
      newScorecard.relationship_orientation.commitment_preference = 
        deltas.relationship_orientation.commitment_preference;
    }
    
    if (deltas.relationship_orientation.attachment_style) {
      newScorecard.relationship_orientation.attachment_style = 
        deltas.relationship_orientation.attachment_style;
    }
    
    // Handle array traits (love languages)
    if (deltas.relationship_orientation.love_language?.length) {
      const existingLanguages = new Set(newScorecard.relationship_orientation.love_language || []);
      
      // Add new love languages to existing set
      for (const language of deltas.relationship_orientation.love_language) {
        existingLanguages.add(language);
      }
      
      // Limit to top 3 love languages
      newScorecard.relationship_orientation.love_language = 
        Array.from(existingLanguages).slice(0, 3) as LoveLanguage[];
    }
  }
  
  // Apply lifestyle deltas (categorical)
  if (deltas.lifestyle) {
    // Handle each lifestyle property individually with proper type checking
    if (deltas.lifestyle.activity_level !== undefined) {
      newScorecard.lifestyle.activity_level = deltas.lifestyle.activity_level;
    }
    if (deltas.lifestyle.work_life_balance !== undefined) {
      newScorecard.lifestyle.work_life_balance = deltas.lifestyle.work_life_balance;
    }
    if (deltas.lifestyle.health_orientation !== undefined) {
      newScorecard.lifestyle.health_orientation = deltas.lifestyle.health_orientation;
    }
    if (deltas.lifestyle.social_life !== undefined) {
      newScorecard.lifestyle.social_life = deltas.lifestyle.social_life;
    }
  }
  
  // Apply values deltas
  if (deltas.values) {
    // Handle categorical traits
    for (const trait of ['family_orientation', 'cultural_views', 'political_values'] as const) {
      if (deltas.values[trait]) {
        if (trait === 'family_orientation') {
          newScorecard.values.family_orientation = deltas.values.family_orientation as FamilyOrientation;
        } else if (trait === 'cultural_views') {
          newScorecard.values.cultural_views = deltas.values.cultural_views as CulturalViews;
        } else if (trait === 'political_values') {
          newScorecard.values.political_values = deltas.values.political_values as PoliticalValues;
        }
      }
    }
    
    // Handle family orientation progression
    if (deltas.values.family_orientation) {
      const familyValues = Object.values(FamilyOrientation);
      const currentIdx = familyValues.indexOf(oldScorecard.values.family_orientation);
      const deltaIdx = familyValues.indexOf(deltas.values.family_orientation as FamilyOrientation);
      
      // Only allow progression by at most one step at a time
      if (deltaIdx > currentIdx) {
        newScorecard.values.family_orientation = familyValues[currentIdx + 1] as FamilyOrientation;
      }
    }
    
    // Handle array traits (life goals)
    if (deltas.values.life_goals?.length) {
      const existingGoals = new Set(newScorecard.values.life_goals || []);
      
      // Add new goals to existing set
      for (const goal of deltas.values.life_goals) {
        existingGoals.add(goal);
      }
      
      // Limit to top 4 life goals
      newScorecard.values.life_goals = 
        Array.from(existingGoals).slice(0, 4) as LifeGoals[];
    }
  }
  
  // Apply communication style deltas
  if (deltas.communication_style) {
    // Handle numeric traits (empathy)
    if (typeof deltas.communication_style.empathy === 'number') {
      const currentValue = typeof oldScorecard.communication_style.empathy === 'number'
        ? oldScorecard.communication_style.empathy
        : DEFAULT_SCORE;
      
      const decayedValue = applyDecay(currentValue, lastUpdated, options);
      const delta = deltas.communication_style.empathy;
      const clampedDelta = clampDelta(delta, maxDelta);
      
      newScorecard.communication_style.empathy = 
        boundValue(decayedValue + clampedDelta);
    }
    
    // Handle categorical traits
    for (const trait of ['conflict_style', 'humor_style', 'expression'] as const) {
      if (deltas.communication_style[trait]) {
        if (trait === 'conflict_style') {
          newScorecard.communication_style.conflict_style = deltas.communication_style.conflict_style as ConflictStyle;
        } else if (trait === 'humor_style') {
          newScorecard.communication_style.humor_style = deltas.communication_style.humor_style as HumorStyle;
        } else if (trait === 'expression') {
          newScorecard.communication_style.expression = deltas.communication_style.expression as Expression;
        }
      }
    }
  }
  
  return newScorecard;
}

/**
 * Create a default scorecard
 */
export function createDefaultScorecard(): IScorecard {
  return {
    personality: {
      openness: DEFAULT_SCORE,
      extraversion: DEFAULT_SCORE,
      agreeableness: DEFAULT_SCORE,
      conscientiousness: DEFAULT_SCORE,
      emotional_stability: DEFAULT_SCORE
    },
    relationship_orientation: {
      commitment_preference: CommitmentPreference.DATING,
      attachment_style: AttachmentStyle.SECURE,
      love_language: [LoveLanguage.TIME, LoveLanguage.WORDS],
      romantic_risk_tolerance: DEFAULT_SCORE
    },
    lifestyle: {
      activity_level: ActivityLevel.MODERATE,
      work_life_balance: WorkLifeBalance.BALANCED,
      health_orientation: HealthOrientation.MINDFUL,
      social_life: SocialLife.BALANCED
    },
    values: {
      family_orientation: FamilyOrientation.OPEN,
      cultural_views: CulturalViews.BALANCED,
      political_values: PoliticalValues.CENTRIST,
      life_goals: [LifeGoals.CAREER, LifeGoals.TRAVEL]
    },
    communication_style: {
      conflict_style: ConflictStyle.COMPROMISING,
      humor_style: HumorStyle.WITTY,
      expression: Expression.BALANCED,
      empathy: DEFAULT_SCORE
    }
  };
}