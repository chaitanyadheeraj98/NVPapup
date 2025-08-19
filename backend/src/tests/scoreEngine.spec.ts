import {
  extractSignals,
  applyDecay,
  clampDelta,
  boundValue,
  applyDeltas,
  createDefaultScorecard
} from '../services/scoreEngine';

import {
  FamilyOrientation,
  ActivityLevel,
  LoveLanguage
} from '../models/UserScorecard';

describe('scoreEngine', () => {
  describe('clampDelta', () => {
    it('should not change values within limits', () => {
      expect(clampDelta(1.0)).toBe(1.0);
      expect(clampDelta(-1.0)).toBe(-1.0);
    });

    it('should clamp values outside limits', () => {
      expect(clampDelta(2.5)).toBe(1.5);
      expect(clampDelta(-3.0)).toBe(-1.5);
    });

    it('should respect custom max delta', () => {
      expect(clampDelta(3.0, 2.0)).toBe(2.0);
      expect(clampDelta(-4.0, 2.5)).toBe(-2.5);
    });
  });

  describe('boundValue', () => {
    it('should not change values within bounds', () => {
      expect(boundValue(50)).toBe(50);
      expect(boundValue(1)).toBe(1);
      expect(boundValue(99)).toBe(99);
    });

    it('should clamp values outside bounds', () => {
      expect(boundValue(-10)).toBe(0);
      expect(boundValue(110)).toBe(100);
    });
  });

  describe('applyDecay', () => {
    it('should not decay with null lastUpdated', () => {
      expect(applyDecay(75, null)).toBe(75);
    });

    it('should not decay with current date', () => {
      const now = new Date();
      expect(applyDecay(75, now)).toBe(75);
    });

    it('should decay toward midpoint over time', () => {
      // Value above midpoint should decrease
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const decayed80 = applyDecay(80, oneWeekAgo);
      expect(decayed80).toBeLessThan(80);
      expect(decayed80).toBeGreaterThan(50);

      // Value below midpoint should increase
      const decayed20 = applyDecay(20, oneWeekAgo);
      expect(decayed20).toBeGreaterThan(20);
      expect(decayed20).toBeLessThan(50);
    });

    it('should decay heavily for very old dates', () => {
      // One year ago - should be very close to midpoint
      const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
      const decayed90 = applyDecay(90, oneYearAgo);
      expect(decayed90).toBeCloseTo(50, 0);
    });

    it('should respect custom decay parameters', () => {
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      
      // Faster decay
      const fastDecay = applyDecay(80, oneWeekAgo, { decayPerDay: 0.9 });
      // Slower decay
      const slowDecay = applyDecay(80, oneWeekAgo, { decayPerDay: 0.99 });
      
      expect(fastDecay).toBeLessThan(slowDecay);
    });
  });

  describe('extractSignals', () => {
    it('should extract personality traits from text', () => {
      const text = 'I need to plan my schedule better and be more disciplined with my tasks';
      const signals = extractSignals(text);
      
      expect(signals.personality?.conscientiousness).toBeGreaterThan(0);
    });

    it('should extract relationship signals', () => {
      const text = 'I really value quality time with my partner and physical touch is important';
      const signals = extractSignals(text);
      
      expect(signals.relationship_orientation?.love_language).toContain(LoveLanguage.TIME);
      expect(signals.relationship_orientation?.love_language).toContain(LoveLanguage.TOUCH);
    });

    it('should extract family orientation signals', () => {
      const text = 'I want to have kids someday and build a family home';
      const signals = extractSignals(text);
      
      expect(signals.values?.family_orientation).toBe(FamilyOrientation.WANTS_FAMILY);
    });

    it('should extract health signals', () => {
      const text = "I went to the gym today and I'm trying to maintain my fitness routine";
      const signals = extractSignals(text);
      
      expect(signals.lifestyle?.activity_level).toBe(ActivityLevel.ACTIVE);
    });

    it('should handle multiple signals in the same text', () => {
      const text = 'I need to be more organized with my work schedule, but also want to spend more quality time with friends';
      const signals = extractSignals(text);
      
      expect(signals.personality?.conscientiousness).toBeGreaterThan(0);
      expect(signals.personality?.extraversion).toBeGreaterThan(0);
    });

    it('should not extract signals from unrelated text', () => {
      const text = 'The weather is nice today';
      const signals = extractSignals(text);
      
      expect(Object.keys(signals.personality || {})).toHaveLength(0);
    });

    it('should intensify signals with repeated keywords', () => {
      // Single mention
      const singleText = 'I enjoy spending time with friends';
      const singleSignals = extractSignals(singleText);
      
      // Multiple mentions
      const repeatedText = 'I enjoy spending time with friends. I love social gatherings and being around friends. I want to meet new friends at parties.';
      const repeatedSignals = extractSignals(repeatedText);
      
      // Should find extraversion in both, but stronger in the repeated text
      expect(repeatedSignals.personality?.extraversion).toBeGreaterThan(singleSignals.personality?.extraversion || 0);
    });
  });

  describe('applyDeltas', () => {
    it('should apply numeric deltas with clamping', () => {
      const scorecard = createDefaultScorecard();
      
      // Set baseline
      scorecard.personality.openness = 50;
      
      // Apply a large delta that should be clamped
      const deltas = {
        personality: {
          openness: 5.0  // Should be clamped to default max of 1.5
        }
      };
      
      const result = applyDeltas(scorecard, deltas, null);
      
      // Should be 50 + 1.5 = 51.5, not 50 + 5 = 55
      expect(result.personality.openness).toBe(51.5);
    });

    it('should respect bounds for numeric values', () => {
      const scorecard = createDefaultScorecard();
      
      // Set extreme baseline
      scorecard.personality.openness = 99;
      
      // Apply delta that would exceed maximum
      const deltas = {
        personality: {
          openness: 1.5
        }
      };
      
      const result = applyDeltas(scorecard, deltas, null);
      
      // Should be bounded to 100
      expect(result.personality.openness).toBe(100);
    });

    it('should update categorical values', () => {
      const scorecard = createDefaultScorecard();
      const deltas = {
        lifestyle: {
          activity_level: ActivityLevel.ACTIVE
        }
      };
      
      const result = applyDeltas(scorecard, deltas, null);
      
      expect(result.lifestyle.activity_level).toBe(ActivityLevel.ACTIVE);
    });

    it('should merge array values without duplicates', () => {
      const scorecard = createDefaultScorecard();
      scorecard.relationship_orientation.love_language = [LoveLanguage.TIME];
      
      const deltas = {
        relationship_orientation: {
          love_language: [LoveLanguage.TIME, LoveLanguage.WORDS]
        }
      };
      
      const result = applyDeltas(scorecard, deltas, null);
      
      // Should include both values without duplicating TIME
      expect(result.relationship_orientation.love_language).toHaveLength(2);
      expect(result.relationship_orientation.love_language).toContain(LoveLanguage.TIME);
      expect(result.relationship_orientation.love_language).toContain(LoveLanguage.WORDS);
    });

    it('should progress family orientation in steps', () => {
      const scorecard = createDefaultScorecard();
      scorecard.values.family_orientation = FamilyOrientation.OPEN;
      
      // Try to jump directly to VERY_FAMILY_ORIENTED
      const deltas = {
        values: {
          family_orientation: FamilyOrientation.VERY_FAMILY_ORIENTED
        }
      };
      
      const result = applyDeltas(scorecard, deltas, null);
      
      // Should only progress one step to WANTS_FAMILY
      expect(result.values.family_orientation).toBe(FamilyOrientation.WANTS_FAMILY);
    });

    it('should apply decay before adding deltas', () => {
      const scorecard = createDefaultScorecard();
      scorecard.personality.extraversion = 70;
      
      // Set date to 30 days ago for significant decay
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      
      const deltas = {
        personality: {
          extraversion: 1.0
        }
      };
      
      const result = applyDeltas(scorecard, deltas, thirtyDaysAgo);
      
      // Should be decayed toward 50, then have delta added
      // Exact value depends on decay formula, but should be less than 70+1
      expect(result.personality.extraversion).toBeLessThan(71);
      expect(result.personality.extraversion).toBeGreaterThan(50);
    });

    it('should not mutate the original scorecard', () => {
      const scorecard = createDefaultScorecard();
      const originalOpenness = scorecard.personality.openness;
      
      const deltas = {
        personality: {
          openness: 1.0
        }
      };
      
      const result = applyDeltas(scorecard, deltas, null);
      
      // Result should be changed
      expect(result.personality.openness).toBe(originalOpenness + 1.0);
      
      // Original should remain the same
      expect(scorecard.personality.openness).toBe(originalOpenness);
    });
  });
});