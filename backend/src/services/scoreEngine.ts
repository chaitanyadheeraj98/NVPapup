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
import axios from 'axios';
import logger from '../utils/logger';

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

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
 * Extract signals from text using deterministic rules (fallback)
 * Returns partial delta with trait changes
 */
export function extractSignals(text: string): Partial<Delta> {
  const normalizedText = (text || '').toLowerCase();

  const delta: Delta = {
    personality: {} as Partial<IPersonality>,
    relationship_orientation: {} as Partial<IRelationshipOrientation>,
    lifestyle: {} as Partial<ILifestyle>,
    values: {} as Partial<IValues>,
    communication_style: {} as Partial<ICommunicationStyle>
  };

  const keywordTraitMap: Array<[RegExp, Delta]> = [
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
    [/\b(family|home|kids|children|parents|partner|marriage|wedding)\b/g, {
      values: { family_orientation: FamilyOrientation.WANTS_FAMILY },
      relationship_orientation: { commitment_preference: CommitmentPreference.LONG_TERM }
    }],
    [/\b(baby|parent|child|raising|nurture|future generations)\b/g, {
      values: { family_orientation: FamilyOrientation.FAMILY_FOCUSED }
    }],
    [/\b(work|career|job|ambition|professional|success|achievement|promotion|business)\b/g, {
      lifestyle: { work_life_balance: WorkLifeBalance.WORK_LEANING },
      values: { life_goals: [LifeGoals.CAREER, LifeGoals.FINANCIAL] }
    }],
    [/\b(overwork|burnout|workaholic|deadline)\b/g, {
      lifestyle: { work_life_balance: WorkLifeBalance.WORK_FOCUSED }
    }],
    [/\b(exercise|gym|workout|fitness|health|nutrition|diet|run|activity|wellness)\b/g, {
      lifestyle: { 
        health_orientation: HealthOrientation.PROACTIVE,
        activity_level: ActivityLevel.ACTIVE
      }
    }],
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
    [/\b(joke|laugh|funny|humor|comedy)\b/g, {
      communication_style: { humor_style: HumorStyle.WITTY }
    }],
    [/\b(sarcasm|sarcastic|irony|ironic)\b/g, {
      communication_style: { humor_style: HumorStyle.SARCASTIC }
    }],
    [/\b(silly|goofy|playful|childish)\b/g, {
      communication_style: { humor_style: HumorStyle.SILLY }
    }],
    [/\b(commitment|long term|future together|building together)\b/g, {
      relationship_orientation: { commitment_preference: CommitmentPreference.LONG_TERM }
    }],
    [/\b(casual|dating|short term|playing the field)\b/g, {
      relationship_orientation: { commitment_preference: CommitmentPreference.CASUAL }
    }],
    [/\b(marriage|wedding|spouse|married|lifetime)\b/g, {
      relationship_orientation: { commitment_preference: CommitmentPreference.MARRIAGE }
    }],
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

  for (const [pattern, changes] of keywordTraitMap) {
    const matches = (normalizedText.match(pattern) || []).length;
    if (matches <= 0) continue;
    const intensityFactor = Math.min(1.0, 0.5 + (matches * 0.1));

    if (changes.personality) {
      for (const [trait, value] of Object.entries(changes.personality)) {
        if (typeof value === 'number') {
          delta.personality![trait as keyof IPersonality] =
            (delta.personality![trait as keyof IPersonality] || 0) + value * intensityFactor;
        }
      }
    }

    if (changes.communication_style) {
      if (!delta.communication_style) delta.communication_style = {};
      for (const [trait, value] of Object.entries(changes.communication_style)) {
        if (typeof value === 'number') {
          const prev = typeof delta.communication_style.empathy === 'number' ? delta.communication_style.empathy : 0;
          delta.communication_style.empathy = prev + (value as number) * intensityFactor;
        } else if (value !== undefined) {
          (delta.communication_style as Record<string, unknown>)[trait] = value;
        }
      }
    }

    if (changes.relationship_orientation) {
      if (!delta.relationship_orientation) delta.relationship_orientation = {};
      for (const [trait, value] of Object.entries(changes.relationship_orientation)) {
        if (trait === 'love_language' && Array.isArray(value)) {
          delta.relationship_orientation!.love_language = [
            ...(delta.relationship_orientation!.love_language || []),
            ...value
          ];
        } else if (typeof value === 'number') {
          (delta.relationship_orientation as Record<string, number>)[trait] = 
            ((delta.relationship_orientation as Record<string, number>)[trait] || 0) + (value as number) * intensityFactor;
        } else if (value !== undefined) {
          (delta.relationship_orientation as Record<string, unknown>)[trait] = value;
        }
      }
    }

    if (changes.lifestyle) {
      if (!delta.lifestyle) delta.lifestyle = {};
      for (const [trait, value] of Object.entries(changes.lifestyle)) {
        if (value !== undefined) (delta.lifestyle as Record<string, unknown>)[trait] = value;
      }
    }

    if (changes.values) {
      if (!delta.values) delta.values = {};
      for (const [trait, value] of Object.entries(changes.values)) {
        if (trait === 'life_goals' && Array.isArray(value)) {
          delta.values!.life_goals = [
            ...(delta.values!.life_goals || []),
            ...value
          ];
        } else if (value !== undefined) {
          (delta.values as Record<string, unknown>)[trait] = value;
        }
      }
    }
  }

  if (delta.relationship_orientation?.love_language) {
    delta.relationship_orientation.love_language = Array.from(new Set(delta.relationship_orientation.love_language));
  }
  if (delta.values?.life_goals) {
    delta.values.life_goals = Array.from(new Set(delta.values.life_goals));
  }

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
  const newScorecard: IScorecard = JSON.parse(JSON.stringify(oldScorecard));

  if (deltas.personality) {
    for (const trait of Object.keys(deltas.personality) as Array<keyof IPersonality>) {
      const currentValue = typeof oldScorecard.personality[trait] === 'number'
        ? oldScorecard.personality[trait]
        : DEFAULT_SCORE;
      const decayedValue = applyDecay(currentValue, lastUpdated, options);
      const deltaVal = deltas.personality[trait] || 0;
      const clampedDelta = clampDelta(deltaVal, maxDelta);
      newScorecard.personality[trait] = boundValue(decayedValue + clampedDelta);
    }
  }

  if (deltas.relationship_orientation) {
    if (typeof deltas.relationship_orientation.romantic_risk_tolerance === 'number') {
      const currentValue = typeof oldScorecard.relationship_orientation.romantic_risk_tolerance === 'number'
        ? oldScorecard.relationship_orientation.romantic_risk_tolerance
        : DEFAULT_SCORE;
      const decayedValue = applyDecay(currentValue, lastUpdated, options);
      const deltaVal = deltas.relationship_orientation.romantic_risk_tolerance!;
      const clampedDelta = clampDelta(deltaVal, maxDelta);
      newScorecard.relationship_orientation.romantic_risk_tolerance = boundValue(decayedValue + clampedDelta);
    }

    if (deltas.relationship_orientation.commitment_preference) {
      newScorecard.relationship_orientation.commitment_preference = deltas.relationship_orientation.commitment_preference as CommitmentPreference;
    }
    if (deltas.relationship_orientation.attachment_style) {
      newScorecard.relationship_orientation.attachment_style = deltas.relationship_orientation.attachment_style as AttachmentStyle;
    }
    if (deltas.relationship_orientation.love_language?.length) {
      const existingLanguages = new Set(newScorecard.relationship_orientation.love_language || []);
      for (const language of deltas.relationship_orientation.love_language) existingLanguages.add(language);
      newScorecard.relationship_orientation.love_language = Array.from(existingLanguages).slice(0, 3) as LoveLanguage[];
    }
  }

  if (deltas.lifestyle) {
    if (deltas.lifestyle.activity_level !== undefined) newScorecard.lifestyle.activity_level = deltas.lifestyle.activity_level as ActivityLevel;
    if (deltas.lifestyle.work_life_balance !== undefined) newScorecard.lifestyle.work_life_balance = deltas.lifestyle.work_life_balance as WorkLifeBalance;
    if (deltas.lifestyle.health_orientation !== undefined) newScorecard.lifestyle.health_orientation = deltas.lifestyle.health_orientation as HealthOrientation;
    if (deltas.lifestyle.social_life !== undefined) newScorecard.lifestyle.social_life = deltas.lifestyle.social_life as SocialLife;
  }

  if (deltas.values) {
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

    if (deltas.values.family_orientation) {
      const familyValues = Object.values(FamilyOrientation);
      const currentIdx = familyValues.indexOf(oldScorecard.values.family_orientation);
      const deltaIdx = familyValues.indexOf(deltas.values.family_orientation as FamilyOrientation);
      if (deltaIdx > currentIdx && currentIdx < familyValues.length - 1) {
        newScorecard.values.family_orientation = familyValues[currentIdx + 1] as FamilyOrientation;
      }
    }

    if (deltas.values.life_goals?.length) {
      const existingGoals = new Set(newScorecard.values.life_goals || []);
      for (const goal of deltas.values.life_goals) existingGoals.add(goal);
      newScorecard.values.life_goals = Array.from(existingGoals).slice(0, 4) as LifeGoals[];
    }
  }

  if (deltas.communication_style) {
    if (typeof deltas.communication_style.empathy === 'number') {
      const currentValue = typeof oldScorecard.communication_style.empathy === 'number'
        ? oldScorecard.communication_style.empathy
        : DEFAULT_SCORE;
      const decayedValue = applyDecay(currentValue, lastUpdated, options);
      const deltaVal = deltas.communication_style.empathy!;
      const clampedDelta = clampDelta(deltaVal, maxDelta);
      newScorecard.communication_style.empathy = boundValue(decayedValue + clampedDelta);
    }

    for (const trait of ['conflict_style', 'humor_style', 'expression'] as const) {
      if (deltas.communication_style[trait]) {
        if (trait === 'conflict_style') newScorecard.communication_style.conflict_style = deltas.communication_style.conflict_style as ConflictStyle;
        if (trait === 'humor_style') newScorecard.communication_style.humor_style = deltas.communication_style.humor_style as HumorStyle;
        if (trait === 'expression') newScorecard.communication_style.expression = deltas.communication_style.expression as Expression;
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

/**
 * Use Gemini (Generative Language API) to analyze the full journal text
 * and return a Partial<Delta>. Falls back to rule-based extractSignals on error.
 *
 * Note: set process.env.GOOGLE_API_KEY to a valid API key (or update auth header logic).
 */
export async function extractSignalsAI(text: string): Promise<Partial<Delta>> {
  if (!text || !text.trim()) return {};

  const prompt = `
You are a deterministic extractor. Read the user's journal entry and output a JSON object (only the JSON)
that describes trait "deltas" to apply to a user's scorecard. The JSON must follow this shape (fields optional):

{
  "personality": {
    "openness": <number between -3.0 and 3.0>,
    "extraversion": <number>,
    "agreeableness": <number>,
    "conscientiousness": <number>,
    "emotional_stability": <number>
  },
  "communication_style": {
    "empathy": <number between -3.0 and 3.0>,
    "conflict_style": "<one-of: COMPETING, COMPROMISING, AVOIDING, ...>",
    "humor_style": "<one-of: WITTY, SARCASTIC, SILLY>",
    "expression": "<one-of: DIRECT, BALANCED, RESERVED>"
  },
  "relationship_orientation": {
    "commitment_preference": "<one-of: CASUAL, DATING, LONG_TERM, MARRIAGE>",
    "attachment_style": "<one-of: SECURE, ANXIOUS, AVOIDANT>",
    "love_language": ["WORDS","TIME","ACTS","GIFTS","TOUCH"],
    "romantic_risk_tolerance": <number between -3.0 and 3.0>
  },
  "lifestyle": {
    "activity_level": "<one-of: SEDENTARY, MODERATE, ACTIVE>",
    "work_life_balance": "<one-of: WORK_FOCUSED, WORK_LEANING, BALANCED>",
    "health_orientation": "<one-of: MINDFUL, PROACTIVE, INDIFFERENT>",
    "social_life": "<one-of: SOLITARY, BALANCED, SOCIAL>"
  },
  "values": {
    "family_orientation": "<one-of: OPEN, WANTS_FAMILY, FAMILY_FOCUSED>",
    "cultural_views": "<one-of: CONVENTIONAL, PROGRESSIVE, BALANCED>",
    "political_values": "<one-of: CENTRIST, MODERATE_LIBERAL, MODERATE_CONSERVATIVE>",
    "life_goals": ["CAREER","TRAVEL","FINANCIAL","RELATIONSHIP","HEALTH"]
  }
}

Rules:
- Output ONLY a single valid JSON object (no commentary).
- Use small numeric deltas (typical range -2.0 .. +2.0). Prefer decimals.
- If you cannot infer a field, omit it.
Journal entry:
"""${text.replace(/```/g, '')}"""
`;

  try {
    const apiKey = process.env.GOOGLE_API_KEY;

    // Only send API key as query param; do NOT send it as Bearer token.
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const url = apiKey ? `${GEMINI_API_URL}?key=${encodeURIComponent(apiKey)}` : GEMINI_API_URL;

    const body = {
      prompt: { text: prompt },
      temperature: 0.2,
      maxOutputTokens: 800,
      candidateCount: 1
    };

    const resp = await axios.post(url, body, { headers, timeout: 20_000 });

    let content: string | undefined;
    if (resp.data?.candidates?.[0]?.content) content = resp.data.candidates[0].content;
    else if (resp.data?.output?.[0]?.content) content = resp.data.output[0].content;
    else if (resp.data?.candidates?.[0]?.message?.content) content = resp.data.candidates[0].message.content;
    else if (typeof resp.data === 'string') content = resp.data;
    else content = JSON.stringify(resp.data);

    if (!content) throw new Error('No content from model');

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON found in model output');

    const parsed = JSON.parse(jsonMatch[0]);
    const delta: Partial<Delta> = {};

    if (parsed.personality && typeof parsed.personality === 'object') {
      delta.personality = {};
      for (const k of ['openness','extraversion','agreeableness','conscientiousness','emotional_stability']) {
        if (parsed.personality[k] !== undefined && !Number.isNaN(Number(parsed.personality[k]))) {
          delta.personality[k as keyof IPersonality] = Number(parsed.personality[k]);
        }
      }
    }

        // Enum mapping object for string normalization
        const MAPS = {
          conflict_style: {
            COMPETING: ConflictStyle.COMPETING,
            COMPROMISING: ConflictStyle.COMPROMISING,
            AVOIDING: ConflictStyle.AVOIDING,
            // Add other possible values as needed
          },
          humor_style: {
            WITTY: HumorStyle.WITTY,
            SARCASTIC: HumorStyle.SARCASTIC,
            SILLY: HumorStyle.SILLY,
            // Add other possible values as needed
          },
          expression: {
            DIRECT: Expression.DIRECT,
            BALANCED: Expression.BALANCED,
            RESERVED: Expression.RESERVED,
            // Add other possible values as needed
          },
          commitment_preference: {
            CASUAL: CommitmentPreference.CASUAL,
            DATING: CommitmentPreference.DATING,
            LONG_TERM: CommitmentPreference.LONG_TERM,
            MARRIAGE: CommitmentPreference.MARRIAGE,
          },
          attachment_style: {
            SECURE: AttachmentStyle.SECURE,
            ANXIOUS: AttachmentStyle.ANXIOUS,
            AVOIDANT: AttachmentStyle.AVOIDANT,
          },
          love_language: {
            WORDS: LoveLanguage.WORDS,
            TIME: LoveLanguage.TIME,
            ACTS: LoveLanguage.ACTS,
            GIFTS: LoveLanguage.GIFTS,
            TOUCH: LoveLanguage.TOUCH,
          },
          activity_level: {
            SEDENTARY: ActivityLevel.SEDENTARY,
            MODERATE: ActivityLevel.MODERATE,
            ACTIVE: ActivityLevel.ACTIVE,
          },
          work_life_balance: {
            WORK_FOCUSED: WorkLifeBalance.WORK_FOCUSED,
            WORK_LEANING: WorkLifeBalance.WORK_LEANING,
            BALANCED: WorkLifeBalance.BALANCED,
          },
          health_orientation: {
            MINDFUL: HealthOrientation.MINDFUL,
            PROACTIVE: HealthOrientation.PROACTIVE,
            INDIFFERENT: HealthOrientation.INDIFFERENT,
          },
          social_life: {
            SOLITARY: SocialLife.SOLITARY,
            BALANCED: SocialLife.BALANCED,
            SOCIAL: SocialLife.SOCIAL,
          },
          family_orientation: {
            OPEN: FamilyOrientation.OPEN,
            WANTS_FAMILY: FamilyOrientation.WANTS_FAMILY,
            FAMILY_FOCUSED: FamilyOrientation.FAMILY_FOCUSED,
          },
          cultural_views: {
            CONVENTIONAL: CulturalViews.CONVENTIONAL,
            PROGRESSIVE: CulturalViews.PROGRESSIVE,
            BALANCED: CulturalViews.BALANCED,
          },
          political_values: {
            CENTRIST: PoliticalValues.CENTRIST,
            MODERATE_LIBERAL: PoliticalValues.MODERATE_LIBERAL,
            MODERATE_CONSERVATIVE: PoliticalValues.MODERATE_CONSERVATIVE,
          }
        };

        if (parsed.communication_style && typeof parsed.communication_style === 'object') {
          delta.communication_style = {};
          if (parsed.communication_style.empathy !== undefined) delta.communication_style.empathy = Number(parsed.communication_style.empathy);
    
          // normalize categorical outputs to our enum strings
          if (parsed.communication_style.conflict_style) {
            const mapped = toEnum(parsed.communication_style.conflict_style, MAPS.conflict_style);
            if (mapped) delta.communication_style.conflict_style = mapped as ConflictStyle;
          }
          if (parsed.communication_style.humor_style) {
            const mapped = toEnum(parsed.communication_style.humor_style, MAPS.humor_style);
            if (mapped) delta.communication_style.humor_style = mapped as HumorStyle;
          }
          if (parsed.communication_style.expression) {
            const mapped = toEnum(parsed.communication_style.expression, MAPS.expression);
            if (mapped) delta.communication_style.expression = mapped as Expression;
          }
        }
    
    /**
     * Helper to map a value to a valid enum value using a mapping object.
     */
    function toEnum<T>(value: unknown, map: Record<string, T>): T | undefined {
      if (!value) return undefined;
      const key = String(value).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      return map[key] || map[value as string] || undefined;
    }

    if (parsed.relationship_orientation && typeof parsed.relationship_orientation === 'object') {
      delta.relationship_orientation = {};

      const cp = toEnum(parsed.relationship_orientation.commitment_preference, MAPS.commitment_preference);
      if (cp) delta.relationship_orientation.commitment_preference = cp as CommitmentPreference;

      const as = toEnum(parsed.relationship_orientation.attachment_style, MAPS.attachment_style);
      if (as) delta.relationship_orientation.attachment_style = as as AttachmentStyle;

      if (Array.isArray(parsed.relationship_orientation.love_language)) {
        const langs = parsed.relationship_orientation.love_language
          .map((v: unknown) => toEnum(v, MAPS.love_language))
          .filter(Boolean) as LoveLanguage[];
        if (langs.length) delta.relationship_orientation.love_language = Array.from(new Set(langs));
      }

      if (parsed.relationship_orientation.romantic_risk_tolerance !== undefined) {
        delta.relationship_orientation.romantic_risk_tolerance = Number(parsed.relationship_orientation.romantic_risk_tolerance);
      }
    }

    if (parsed.lifestyle && typeof parsed.lifestyle === 'object') {
      delta.lifestyle = {};
      const al = toEnum(parsed.lifestyle.activity_level, MAPS.activity_level);
      if (al) (delta.lifestyle as Partial<ILifestyle>).activity_level = al as ActivityLevel;
      const wlb = toEnum(parsed.lifestyle.work_life_balance, MAPS.work_life_balance);
      if (wlb) (delta.lifestyle as Partial<ILifestyle>).work_life_balance = wlb as WorkLifeBalance;
      const ho = toEnum(parsed.lifestyle.health_orientation, MAPS.health_orientation);
      if (ho) (delta.lifestyle as Partial<ILifestyle>).health_orientation = ho as HealthOrientation;
      const sl = toEnum(parsed.lifestyle.social_life, MAPS.social_life);
      if (sl) (delta.lifestyle as Partial<ILifestyle>).social_life = sl as SocialLife;
    }

    if (parsed.values && typeof parsed.values === 'object') {
      delta.values = {};
      const fo = toEnum(parsed.values.family_orientation, MAPS.family_orientation);
      if (fo) (delta.values as Partial<IValues>).family_orientation = fo as FamilyOrientation;
      const cv = toEnum(parsed.values.cultural_views, MAPS.cultural_views);
      if (cv) (delta.values as Partial<IValues>).cultural_views = cv as CulturalViews;
      const pv = toEnum(parsed.values.political_values, MAPS.political_values);
      if (pv) (delta.values as Partial<IValues>).political_values = pv as PoliticalValues;

      if (Array.isArray(parsed.values.life_goals)) {
        const goals = parsed.values.life_goals
          .map((v: unknown) => String(v).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'))
          .filter(Boolean);
        if (goals.length) (delta.values as Partial<IValues>).life_goals = Array.from(new Set(goals)) as LifeGoals[];
      }
    }

    return delta;
  } catch (err) {
    logger.error({ err, message: 'extractSignalsAI failed, falling back to rule-based' });
    return extractSignals(text);
  }
}