/**
 * Signal Interpretation Service
 * 
 * Provides Oura-style per-signal interpretations for all 8 signals.
 * Each function returns a SignalInterpretation with headline, body, driver, and guidance.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SignalInterpretation,
  DataStatus,
  RelativePosition,
  DRIVER_FALLBACKS,
  PROVISIONAL_DISCLAIMER,
  mapPhysicalEffortStatus,
  mapStabilityStatus,
  mapStressStatus,
  mapRadarStatus,
  mapFitnessStatus,
} from '../types/signalInterpretation';
import { SignalId, SignalScoreHistory } from '../types/signalHistory';
import {
  ReadinessData,
  ReadinessComponents,
  SleepScoreComponents,
  StabilityScoreComponents,
} from '../types/health';
import { StressServiceV1_4 } from './StressServiceV1_4';
import { MajesticAgeHistoryService } from './MajesticAgeHistoryService';
import {
  getScoreRelativeToBaseline, 
  getRelativeText, 
  loadHistory,
  saveTodayScore,
  saveTrainingLoadScore,
  getTrendVsRecentWeek,
  getTrendWeekOverWeek,
  getTrendWeekVsMonth,
  getTrendPaceMonthOverMonth,
} from './SignalHistoryService';
import { getTrendNarrative } from './TrendNarrativeService';
import { SLEEP_DURATION } from '../constants/sleepConstants';

// ============================================================================
// VARIANT SELECTION HELPERS (Per-User Deterministic Cycle)
// ============================================================================

const USER_SEED_KEY = '@majestic_variant_seed';
let cachedUserSeed: number | null = null;

/**
 * Get or create a stable user seed (0-9999)
 * Created once per device, persists forever (~15 bytes storage)
 */
async function getUserSeed(): Promise<number> {
  if (cachedUserSeed !== null) return cachedUserSeed;
  
  try {
    const stored = await AsyncStorage.getItem(USER_SEED_KEY);
    if (stored !== null) {
      const parsed = parseInt(stored, 10);
      // Guard against corrupted storage returning NaN
      if (!isNaN(parsed)) {
        cachedUserSeed = parsed;
        return cachedUserSeed;
      }
      // Fall through to generate new seed if corrupted
    }
    
    // First time (or corrupted): generate random seed
    cachedUserSeed = Math.floor(Math.random() * 10000);
    await AsyncStorage.setItem(USER_SEED_KEY, String(cachedUserSeed));
    return cachedUserSeed;
  } catch {
    return 0;  // Fallback: still works, just same as day-of-year
  }
}

function getDayOfYear(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const diff = now.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

/**
 * Select variant using per-user deterministic cycle
 * - Each user cycles through all variants in order
 * - Different users start at different positions
 * - No back-to-back repeats, all variants shown over time
 */
function selectVariant<T>(variants: T[], userSeed: number): T {
  // Guard against empty arrays (config error)
  if (variants.length === 0) {
    console.error('[Variants] Empty array passed to selectVariant');
    throw new Error('Variant array cannot be empty');
  }
  
  const userOffset = userSeed % variants.length;
  const dayIndex = getDayOfYear() % variants.length;
  const finalIndex = (userOffset + dayIndex) % variants.length;
  return variants[finalIndex];
}

// ============================================================================
// READINESS INTERPRETATION
// ============================================================================

interface ReadinessInterpretationInput {
  score: number;
  components: ReadinessComponents;
  data?: ReadinessData;
}

/**
 * Check if readiness baselines are valid for driver recalculation
 */
function hasValidReadinessBaselines(data: ReadinessData): boolean {
  if (!data.RHR_min_base || data.RHR_min_base <= 0) return false;
  if (!data.RMSSD_base || data.RMSSD_base <= 0) return false;
  if (!data.TTN_base || data.TTN_base <= 0) return false;
  if (!data.sleep60_median || data.sleep60_median <= 0) return false;
  if (!data.load60_avg || data.load60_avg <= 0) return false;
  return true;
}

/**
 * Get readiness bucket (1-9)
 */
function getReadinessBucket(score: number): number {
  if (score < 20) return 1;
  if (score < 30) return 2;
  if (score < 40) return 3;
  if (score < 50) return 4;
  if (score < 60) return 5;
  if (score < 70) return 6;
  if (score < 80) return 7;
  if (score < 90) return 8;
  return 9;
}

const READINESS_TEMPLATES: Record<number, { headline: string; guidance: string }> = {
  1: { headline: 'Full recovery needed', guidance: 'Rest and hydrate. Your body needs a break. Gentle care goes a long way.' },
  2: { headline: 'Take it very easy', guidance: 'Give yourself permission to take it easy. Recovery is part of getting stronger.' },
  3: { headline: 'Go easy today', guidance: 'Light movement is perfect today. Your body will thank you for being kind to it.' },
  4: { headline: 'Pace yourself', guidance: 'Trust what your body is telling you. A gentle day now sets you up for better days ahead.' },
  5: { headline: 'Building back up', guidance: "You're building back — that's progress. Stay tuned in to how you feel." },
  6: { headline: "You're balanced", guidance: "You're in a good place. Follow your instincts and enjoy your day." },
  7: { headline: 'Good to go', guidance: "You're doing great — keep up the good work!" },
  8: { headline: 'Prime condition', guidance: "Your body is ready for a challenge if you're feeling it. Go for it!" },
  9: { headline: 'Peak zone', guidance: "You're at your best — make it count and enjoy the feeling!" },
};

function clamp(x: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, x));
}

// Readiness driver text (used by weighted contribution logic)
const READINESS_DRIVER_TEXT: Record<string, { negative: string; positive: string }> = {
  recovery: {
    negative: 'Your overnight recovery signals are weaker than usual.',
    positive: 'Your overnight recovery is strong.',
  },
  sleepBalance: {
    negative: "Recent sleep hasn't fully replenished your reserves.",
    positive: 'Your sleep balance is solid.',
  },
  activityBalance: {
    negative: 'Your recent activity load is out of balance.',
    positive: 'Your activity load is well-balanced.',
  },
  tempPenalty: {
    negative: 'Your body temperature is elevated.',
    positive: '', // Penalty only applies when negative
  },
  acuteActivity: {
    negative: "Yesterday's high activity may still be affecting recovery.",
    positive: '', // Penalty only applies when negative
  },
};

// ============================================================================
// RECOVERY SUB-DRIVER (Secondary Driver for Readiness)
// ============================================================================

/**
 * Templates for recovery sub-drivers
 * Shown when recovery is the primary driver AND is negative
 */
const RECOVERY_SUB_DRIVER_TEMPLATES: Record<string, { copy: string; why: string; guidance: string }> = {
  rhr: {
    copy: 'Elevated resting heart rate overnight was the main factor affecting recovery.',
    why: 'Resting heart rate can rise when the body is under increased load — such as from stress, inflammation, illness, alcohol, or late-day physical exertion.',
    guidance: 'Taking a lighter approach today and prioritizing recovery may be helpful.',
  },
  hrv: {
    copy: 'Lower-than-usual heart rate variability overnight contributed most to reduced recovery.',
    why: 'HRV often decreases after physical or mental strain, disrupted sleep, illness, or changes in routine that stress the nervous system.',
    guidance: 'Lower-intensity activity and reduced demands may feel more supportive today.',
  },
  hrvBalance: {
    copy: 'Your recent recovery trend has been running lower than your longer-term baseline.',
    why: 'Over time, sustained training load, ongoing stress, or inconsistent sleep can gradually reduce recovery capacity.',
    guidance: 'It may be worth reassessing overall workload, stress levels, or sleep consistency.',
  },
  recoveryIndex: {
    copy: 'Your heart rate reached its lowest point later than usual during sleep, which affected recovery.',
    why: 'Delayed overnight recovery can occur when the body stays physiologically active late into the night — such as after late meals, alcohol, evening exercise, stress, or insufficient wind-down time before sleep.',
    guidance: 'Allowing more time to unwind in the evening or extending the time available for sleep may help support earlier recovery.',
  },
};

// Priority order for tie-breaking (RHR has highest weight at 40%)
const RECOVERY_SUB_PRIORITY = ['rhr', 'hrv', 'recoveryIndex', 'hrvBalance'] as const;

/**
 * Get the secondary driver for recovery
 * Re-calculates sub-scores from raw ReadinessData using exact formulas from ReadinessService.ts
 * Returns null if data is invalid or all sub-scores are positive
 */
function getRecoverySubDriver(data: ReadinessData): {
  copy: string;
  why: string;
  guidance: string;
} | null {
  // Guard: need valid baselines
  if (!hasValidReadinessBaselines(data)) return null;
  
  // Guard: need valid current night's values
  if (!data.RHR_min || data.RHR_min <= 0) return null;
  if (data.TTN == null || isNaN(data.TTN) || data.TTN < 0) return null;  // TTN = 0 is valid (immediate nadir)
  if (!data.sleep14 || data.sleep14 <= 0) return null;
  
  const NEUTRAL = 75;
  const safeRHRBase = data.RHR_min_base > 0 ? data.RHR_min_base : 60;
  const safeRMSSDBase = data.RMSSD_base > 0 ? data.RMSSD_base : 40;
  const safeRMSSD = data.RMSSD > 0 ? data.RMSSD : safeRMSSDBase;
  
  // Re-calculate sub-scores (mirrors ReadinessService logic)
  const u = (data.RHR_min - safeRHRBase) / (0.08 * safeRHRBase);
  const rhrScore = clamp(80 - 40 * Math.tanh(u), 0, 100);
  
  const z = Math.log(safeRMSSD / safeRMSSDBase);
  const hrvScore = clamp(80 + 40 * Math.tanh(z / 0.25), 0, 100);
  
  // HRVBalance_score (exact formula from ReadinessService)
  const r_h = safeRMSSD / safeRMSSDBase;
  let hrvBalanceScore = 0;
  if (r_h >= 1.10) hrvBalanceScore = 100;
  else if (r_h >= 1.00) hrvBalanceScore = 80 + 200 * (r_h - 1.00);
  else if (r_h >= 0.95) hrvBalanceScore = 65 + 300 * (r_h - 0.95);
  else if (r_h >= 0.90) hrvBalanceScore = 40 + 500 * (r_h - 0.90);
  else if (r_h >= 0.80) hrvBalanceScore = 10 + 300 * (r_h - 0.80);
  hrvBalanceScore = clamp(hrvBalanceScore, 0, 100);
  
  // RecoveryIndex_score (exact formula from ReadinessService)
  const RI_hours = Math.max(data.sleep14 - data.TTN, 0);
  let recoveryIndexScore = 0;
  if (RI_hours >= 6.0) recoveryIndexScore = 100;
  else if (RI_hours >= 4.0) recoveryIndexScore = 60 + 20 * (RI_hours - 4.0);
  else if (RI_hours >= 2.0) recoveryIndexScore = 20 + 20 * (RI_hours - 2.0);
  recoveryIndexScore = clamp(recoveryIndexScore, 0, 100);
  
  // Calculate weighted contributions (negative = below neutral)
  const contributions: Record<string, number> = {
    rhr: 0.40 * (rhrScore - NEUTRAL),
    hrv: 0.20 * (hrvScore - NEUTRAL),
    hrvBalance: 0.20 * (hrvBalanceScore - NEUTRAL),
    recoveryIndex: 0.20 * (recoveryIndexScore - NEUTRAL),
  };
  
  // Find most negative contribution
  let worstKey = 'rhr';
  let worstVal = 0;
  for (const [key, val] of Object.entries(contributions)) {
    if (val < worstVal) {
      worstVal = val;
      worstKey = key;
    }
  }
  
  // Tie-break using priority order
  const tiedKeys = Object.entries(contributions)
    .filter(([_, val]) => val === worstVal)
    .map(([key]) => key);
  if (tiedKeys.length > 1) {
    worstKey = RECOVERY_SUB_PRIORITY.find(p => tiedKeys.includes(p)) || worstKey;
  }
  
  return RECOVERY_SUB_DRIVER_TEMPLATES[worstKey];
}

/**
 * Get readiness primary driver using weighted contributions
 * 
 * Weights from formula: Recovery_sub (0.45), SleepBalance (0.30), ActivityBalance (0.20)
 * Penalties: tempPenalty and acuteActivity are direct negative impacts
 * 
 * Neutral points: scores use 75 (approximation), penalties use 0
 */
function getReadinessDriver(
  components: ReadinessComponents, 
  data?: ReadinessData,
  score?: number
): { driver: string; driverKey: string; isMinor: boolean } {
  const NEUTRAL_SCORE = 75; // Approximation - works for driver ranking via relative magnitudes
  const MINOR_THRESHOLD = 3; // If all contributions < 3 points, driver is minor
  
  // Calculate weighted contributions
  // For scores: contribution = weight * (component - neutral)
  // For penalties: contribution = -penalty (already negative impact)
  const contributions: Record<string, number> = {
    recovery: 0.45 * (components.recovery - NEUTRAL_SCORE),
    sleepBalance: 0.30 * (components.sleepBalance - NEUTRAL_SCORE),
    activityBalance: 0.20 * (components.activityBalance - NEUTRAL_SCORE),
    tempPenalty: -components.tempPenalty, // 0, -5, -10, or -15
    acuteActivity: components.acuteActivity, // 0, -1, -3, or -5
  };
  
  // Find component with largest absolute contribution
  let maxKey = 'recovery';
  let maxAbs = 0;
  
  for (const [key, val] of Object.entries(contributions)) {
    const absVal = Math.abs(val);
    if (absVal > maxAbs) {
      maxAbs = absVal;
      maxKey = key;
    }
  }
  
  const isMinor = maxAbs < MINOR_THRESHOLD;
  const isPositive = contributions[maxKey] > 0;
  
  // Get driver text
  let driver: string;
  if (isMinor) {
    // All contributions are small - name top contributor but note it's minor
    const driverName = maxKey === 'recovery' ? 'Recovery' :
                       maxKey === 'sleepBalance' ? 'Sleep balance' :
                       maxKey === 'activityBalance' ? 'Activity balance' :
                       maxKey === 'tempPenalty' ? 'Temperature' : 'Recent activity';
    driver = `${driverName} led slightly, but all factors were near baseline.`;
  } else if (isPositive) {
    driver = READINESS_DRIVER_TEXT[maxKey]?.positive || DRIVER_FALLBACKS.readiness;
  } else {
    driver = READINESS_DRIVER_TEXT[maxKey]?.negative || DRIVER_FALLBACKS.readiness;
  }
  
  // Handle fallback for empty positive text (penalties)
  if (!driver) {
    driver = DRIVER_FALLBACKS.readiness;
  }
  
  return { driver, driverKey: maxKey, isMinor };
}

export async function getReadinessInterpretation(
  input: ReadinessInterpretationInput
): Promise<SignalInterpretation> {
  try {
    const { score, components, data } = input;
    const bucket = getReadinessBucket(score);
    const template = READINESS_TEMPLATES[bucket];
    
    // Load history for baseline comparison and trend
    const history = await loadHistory('readiness');
    
    // Check for weekly/monthly trend narrative (replaces daily narrative if eligible)
    const trendNarrative = getTrendNarrative('readiness', history) ?? undefined;
    
    // Get baseline comparison (with fallback)
    let relative: RelativePosition = 'typical';
    let relativeText = '';
    try {
      relative = getScoreRelativeToBaseline('readiness', score, history);
      relativeText = getRelativeText(relative);
    } catch (e) {
      console.warn('[Interpretation] Failed to get readiness baseline:', e);
    }
    
    // Get driver with weighted contributions
    const { driver, driverKey, isMinor } = getReadinessDriver(components, data, score);
    
    // Apply contradiction softening for balanced range (60-69) or high range (70+) with negative driver
    let finalDriver = driver;
    const isBalancedRange = score >= 60 && score < 70;
    const isHighRange = score >= 70;
    const driverIsNegative = !isMinor && (
      driverKey === 'tempPenalty' || 
      driverKey === 'acuteActivity' ||
      (driverKey === 'recovery' && components.recovery < 75) ||
      (driverKey === 'sleepBalance' && components.sleepBalance < 75) ||
      (driverKey === 'activityBalance' && components.activityBalance < 75)
    );
    
    if (isBalancedRange && driverIsNegative) {
      // Soften the driver for borderline scores
      const driverName = driverKey === 'recovery' ? 'Recovery' :
                         driverKey === 'sleepBalance' ? 'Sleep balance' :
                         driverKey === 'activityBalance' ? 'Activity balance' :
                         driverKey === 'tempPenalty' ? 'Temperature' : 'Recent activity';
      finalDriver = `${driverName} is slightly off, but overall you're balanced.`;
    } else if (isHighRange && driverIsNegative) {
      // Soften the driver for high scores - acknowledge but contextualize
      const driverName = driverKey === 'recovery' ? 'Recovery' :
                         driverKey === 'sleepBalance' ? 'Sleep balance' :
                         driverKey === 'activityBalance' ? 'Activity balance' :
                         driverKey === 'tempPenalty' ? 'Temperature' : 'Recent activity';
      finalDriver = `${driverName} was slightly lower, but your overall readiness remains strong.`;
    }
    
    // Build body text
    const levelText = bucket <= 4 ? 'low' : bucket <= 6 ? 'moderate' : 'high';
    const body = `Your readiness is ${levelText} today${relativeText}.`;
    
    // Calculate trend (today vs previous 7 days)
    const trend = getTrendVsRecentWeek(score, history) ?? undefined;
    
    // For Readiness, put secondary driver into deeperBreakdown (collapsed behind "More >")
    let deeperBreakdown: SignalInterpretation['deeperBreakdown'] = undefined;
    if (
      driverKey === 'recovery' &&
      components.recovery < 75 &&
      data &&
      hasValidReadinessBaselines(data)
    ) {
      const subDriver = getRecoverySubDriver(data);
      if (subDriver) {
        deeperBreakdown = {
          metric: subDriver.copy,
          context: `${subDriver.why}\n\n${subDriver.guidance}`,
        };
      }
    }
    
    // Save to history (fire-and-forget)
    saveTodayScore('readiness', score, String(bucket), 'active').catch(() => {});
    
    return {
      signalId: 'readiness',
      score,
      bucket: String(bucket),
      dataStatus: 'active',
      relativeToBaseline: relative,
      primaryDriver: finalDriver,
      deeperBreakdown,
      headline: template.headline,
      body,
      trend,
      guidance: template.guidance,
      trendNarrative,
    };
  } catch (error) {
    console.error('[Interpretation] Readiness interpretation failed:', error);
    return {
      signalId: 'readiness',
      score: input.score,
      bucket: String(getReadinessBucket(input.score)),
      dataStatus: 'active',
      primaryDriver: DRIVER_FALLBACKS.readiness,
      headline: 'Readiness',
      body: 'Unable to generate interpretation.',
      guidance: "We're working on this. Please check back soon.",
    };
  }
}

// ============================================================================
// SLEEP INTERPRETATION
// ============================================================================

interface SleepInterpretationInput {
  score: number;
  components: SleepScoreComponents;
  rawData?: {
    // Existing
    totalSleepMinutes: number;      // e.g., 465 (7h 45m)
    efficiencyPercent?: number;     // e.g., 92 (undefined if inBedMinutes invalid)
    inBedMinutes: number;           // e.g., 505
    bedtimeDeviation?: number;      // minutes from usual bedtime
    // NEW for Level 2 deeper breakdown
    awakenings?: number;            // e.g., 14
    deepSleepPercent?: number;      // e.g., 7 (percent of total sleep)
    remSleepPercent?: number;       // e.g., 17 (percent of total sleep)
    lowestHR?: number;              // e.g., 62 (bpm)
    hrv?: number;                   // e.g., 25.8 (ms)
    hrvBaseline?: number;           // from stabilityData.personalBaselines.hrvMean
    rhrBaseline?: number;           // from stabilityData.personalBaselines.rhrMean
    bedtimeFormatted?: string;      // e.g., "12:19 am"
  };
}

type SleepBucketKey = 'poor' | 'fair' | 'good' | 'excellent';

function getSleepBucket(score: number): SleepBucketKey {
  if (score < 40) return 'poor';
  if (score < 60) return 'fair';
  if (score < 80) return 'good';
  return 'excellent';
}

const SLEEP_TEMPLATES: Record<SleepBucketKey, { headline: string[]; guidance: string[] }> = {
  poor: {
    headline: [
      'Sleep needs attention',
      'Your body is asking for more rest',
      'A gentler night ahead may help',
      'Your sleep could use some extra care',
      'Time to nurture your rest',
      'Your body deserves more restorative sleep',
      'Sleep is ready for some attention',
      'A restorative night is within reach',
      'Your rest needs a little support',
      'Tomorrow can be a fresh start for sleep',
    ],
    guidance: [
      'Tonight, give yourself the gift of early rest. You deserve it.',
      'Be kind to yourself — an earlier bedtime tonight may help you feel more like yourself.',
      'Your body is doing its best. A little extra rest tonight can support it.',
      'Consider this a gentle nudge to prioritize rest. You deserve to feel restored.',
      'Small steps matter — even getting to bed a bit earlier tonight can help.',
      'Listen to what your body is telling you. It may be asking for more rest.',
      'Tonight is a good opportunity to give yourself the care you need.',
      'Rest is a form of self-care. Let tonight be about restoration.',
      'Your body works hard for you — giving it extra sleep is a gift.',
      'Be patient with yourself. Better sleep is something you can build toward.',
    ],
  },
  fair: {
    headline: [
      'Room for improvement',
      'Your sleep is finding its rhythm',
      'A decent night with room to grow',
      'Your rest is on the right track',
      'Sleep is moving in a good direction',
      'Your body got some rest last night',
      'A foundation to build on',
      'Your sleep is making progress',
      'Rest that\'s getting better',
      'Your sleep routine is developing',
    ],
    guidance: [
      'Small tweaks can make a big difference. You\'re on the right track.',
      'You\'re building toward better sleep. Keep noticing what helps.',
      'Every night is a chance to learn what works for your body. You\'re getting there.',
      'Trust the process — small improvements add up over time.',
      'Your efforts are paying off. A few more adjustments may help you feel even better.',
      'Progress isn\'t always linear, but you\'re moving in the right direction.',
      'Keep paying attention to what supports your rest. You\'re doing well.',
      'Your sleep is responding to your care. Stay curious about what helps.',
      'You\'re learning your body\'s sleep needs. That awareness matters.',
      'Good things are building. Keep supporting your rest in small ways.',
    ],
  },
  good: {
    headline: [
      'Solid sleep',
      'A restful night',
      'Your body rested well',
      'Sleep that served you',
      'A night of good recovery',
      'Restorative rest',
      'Your sleep came through',
      'A supportive night of sleep',
      'Rest that did its job',
      'Your body got what it needed',
    ],
    guidance: [
      'Your sleep routine is mostly working — a few small adjustments could help you feel more refreshed.',
      'You\'re doing something right. Keep listening to what your body responds to.',
      'Your sleep is supporting you well. Enjoy how that feels.',
      'Whatever you\'re doing is working. Trust your instincts and keep it up.',
      'Your body is responding well to your sleep habits. Stay the course.',
      'Good sleep is a gift you\'re giving yourself. Well done.',
      'Your rest is paying off. Keep honoring what works for you.',
      'You\'ve found a rhythm that supports you. That\'s worth celebrating.',
      'Your sleep routine is serving you well. Small refinements can make it even better.',
      'Keep doing what you\'re doing — it\'s clearly working.',
    ],
  },
  excellent: {
    headline: [
      'Excellent sleep',
      'A truly restorative night',
      'Your body recovered beautifully',
      'Sleep at its best',
      'A wonderful night of rest',
      'Deep restoration achieved',
      'Your sleep was exceptional',
      'A night of quality recovery',
      'Rest that truly refreshed',
      'Your body is grateful for last night',
    ],
    guidance: [
      'Beautifully done. Your body recovered wonderfully.',
      'You gave your body exactly what it needed. Enjoy this feeling.',
      'This is what great sleep looks like. You\'ve earned it.',
      'Your dedication to rest is paying off. Well done.',
      'Savor this — your body is thriving.',
      'You\'re giving yourself the foundation for a great day.',
      'Everything aligned for wonderful rest. Celebrate that.',
      'Your sleep is a reflection of how well you care for yourself.',
      'This is the kind of night that sets you up for success.',
      'You should feel proud — this is excellent self-care in action.',
    ],
  },
};

// Sleep component weights from formula (sum to 1.125, but approximation works for driver ranking)
const SLEEP_WEIGHTS: Record<string, number> = {
  duration: 0.375,
  efficiency: 0.15,
  restfulness: 0.125,
  stageBalance: 0.10,
  timing: 0.175,
  restoration: 0.20,
};

const SLEEP_DRIVER_PRIORITY = ['duration', 'efficiency', 'restfulness', 'timing', 'restoration', 'stageBalance'] as const;

const SLEEP_DRIVER_TEXT: Record<string, { negative: string[]; positive: string[] }> = {
  duration: {
    negative: [
      'You slept less than your body needed.',
      'Your body could have used a bit more sleep time.',
      'A little more sleep may have helped you feel more restored.',
      'Your sleep was shorter than what tends to support you best.',
      'Your body was asking for more rest than it received.',
      'The night was a bit shorter than ideal for full recovery.',
      'More time asleep would have given your body extra support.',
      'Your sleep duration fell a little short of what you needed.',
      'Your body may benefit from a bit more sleep when possible.',
      'A longer sleep window could help you feel more refreshed.',
    ],
    positive: [
      'Your sleep duration was strong.',
      'You gave your body the sleep time it needed.',
      'Your time asleep supported your recovery well.',
      'You got a healthy amount of sleep.',
      'Your sleep duration was just what your body needed.',
      'You slept for a restorative amount of time.',
      'Your body got plenty of time to rest and recover.',
      'The length of your sleep was excellent.',
      'You prioritized enough time for quality rest.',
      'Your sleep duration set you up for a good day.',
    ],
  },
  efficiency: {
    negative: [
      'You spent more time awake in bed than usual.',
      'Your body had a harder time settling into sleep.',
      'Some of your time in bed was spent awake.',
      'Your sleep was interrupted more than usual.',
      'Getting to sleep or staying asleep was a bit harder last night.',
      'Your sleep efficiency was lower than your usual.',
      'You experienced more wakefulness during the night.',
      'Your body took longer to fully settle into rest.',
      'Some restlessness affected your sleep efficiency.',
      'Your time in bed wasn\'t fully used for sleep.',
    ],
    positive: [
      'Your sleep efficiency was excellent.',
      'Your body fell asleep and stayed asleep beautifully.',
      'You made great use of your time in bed.',
      'Your sleep was uninterrupted and efficient.',
      'You slept through the night with ease.',
      'Your body settled into sleep quickly and stayed there.',
      'Your sleep efficiency was right where it should be.',
      'You spent your time in bed actually sleeping — well done.',
      'Your sleep was smooth and uninterrupted.',
      'Getting to sleep and staying asleep came naturally.',
    ],
  },
  restfulness: {
    negative: [
      'Your sleep was more fragmented than usual.',
      'Your rest was interrupted more than typical.',
      'Brief awakenings may have affected how rested you feel.',
      'Your sleep was a bit more broken up than usual.',
      'You experienced more sleep disruptions last night.',
      'Your sleep cycles were interrupted more than ideal.',
      'Some fragmentation affected the quality of your rest.',
      'Your sleep wasn\'t as continuous as it could be.',
      'Waking moments during the night may have reduced restoration.',
      'Your body had trouble maintaining unbroken sleep.',
    ],
    positive: [
      'Your sleep was very restful.',
      'You enjoyed uninterrupted rest throughout the night.',
      'Your sleep was beautifully continuous.',
      'You slept peacefully without disruption.',
      'Your rest was smooth and undisturbed.',
      'Your sleep cycles flowed naturally.',
      'You experienced deep and unbroken rest.',
      'Your body maintained peaceful sleep throughout.',
      'Restfulness was a strength of your night.',
      'You slept without interruption — a real gift.',
    ],
  },
  stageBalance: {
    negative: [
      'Your sleep stages were less balanced.',
      'Your mix of sleep stages was a bit off.',
      'Deep and REM sleep weren\'t quite in balance.',
      'Your sleep architecture was less optimal than usual.',
      'The balance between sleep stages wasn\'t ideal.',
      'Your body didn\'t cycle through stages as evenly.',
      'Some sleep stages were underrepresented.',
      'Your sleep stage distribution was less balanced.',
      'The variety of sleep stages was limited.',
      'Your sleep stages could have been more evenly distributed.',
    ],
    positive: [
      'Your sleep stages were well-balanced.',
      'You cycled through sleep stages beautifully.',
      'Your deep and REM sleep were nicely balanced.',
      'Your sleep architecture was healthy.',
      'You got a good mix of all sleep stages.',
      'Your body moved through sleep stages naturally.',
      'The variety of sleep stages supported full recovery.',
      'Your sleep stage distribution was excellent.',
      'All stages of sleep were well represented.',
      'Your sleep stages worked together for great restoration.',
    ],
  },
  timing: {
    negative: [
      'Your bedtime was later than your usual pattern.',
      'Your sleep timing shifted from your usual rhythm.',
      'You went to bed later than tends to work best for you.',
      'Your sleep schedule was a bit off from your pattern.',
      'The timing of your sleep wasn\'t quite aligned.',
      'Your bedtime drifted from your typical routine.',
      'Sleep timing was less consistent than usual.',
      'Your circadian rhythm may have been slightly disrupted.',
      'Going to bed later may have affected sleep quality.',
      'Your sleep timing wasn\'t in sync with your body\'s preferences.',
    ],
    positive: [
      'Your sleep timing was consistent.',
      'You went to bed at a good time for your body.',
      'Your sleep schedule aligned with your natural rhythm.',
      'Your bedtime supported quality rest.',
      'The timing of your sleep was well-aligned.',
      'You honored your body\'s natural sleep window.',
      'Your sleep timing was right on track.',
      'Going to bed when you did supported good recovery.',
      'Your circadian rhythm was well-supported.',
      'Consistent timing helped your sleep quality.',
    ],
  },
  restoration: {
    negative: [
      'Your overnight recovery signals were weaker.',
      'Your body\'s recovery during sleep was less complete.',
      'Physiological restoration wasn\'t as strong as usual.',
      'Your nervous system didn\'t fully settle into rest mode.',
      'Recovery signals suggest your body was still working through something.',
      'Your overnight restoration was a bit lower than typical.',
      'Your body didn\'t reach its deepest state of recovery.',
      'Recovery metrics indicate room for improvement.',
      'Your sleep was less restorative than your body hoped for.',
      'Your body\'s repair processes were less active than usual.',
    ],
    positive: [
      'Your overnight recovery was strong.',
      'Your body\'s recovery signals were excellent.',
      'Physiological restoration was working well.',
      'Your nervous system settled into deep recovery.',
      'Your body made great use of sleep for repair.',
      'Recovery metrics show your body recharged well.',
      'Your sleep was deeply restorative.',
      'Your body\'s repair processes were active and effective.',
      'Overnight restoration was exactly what you needed.',
      'Your recovery during sleep was excellent.',
    ],
  },
};

// Level 1: Secondary driver templates (copy/why/guidance) - 10 variants each
const SLEEP_SUB_DRIVER_TEMPLATES: Record<string, { copy: string[]; why: string[]; guidance: string[] }> = {
  duration_under: {
    copy: [
      "You didn't get as much sleep as your body needed last night.",
      "Your body may have been asking for a bit more rest last night.",
      "Last night's sleep was shorter than what tends to help you feel your best.",
      "Your sleep time fell a little short of what supports full restoration.",
      "Your body didn't quite get the sleep window it was hoping for.",
      "The amount of sleep you got was less than your body typically needs.",
      "You had less time for sleep than would support your best recovery.",
      "Your sleep duration was shorter than what usually helps you feel refreshed.",
      "Your body could have benefited from more time asleep.",
      "Last night's rest was a bit shorter than ideal for full recovery.",
    ],
    why: [
      "Sleep is the brain and body's primary window for repair. When sleep time is shortened, essential processes—such as immune regulation, metabolic balance, and memory consolidation—have less opportunity to complete.",
      "During sleep, your body works to repair and restore itself. Less sleep means less time for these important processes.",
      "Sleep is when your body does its most important restoration work. Shorter nights give it less time to complete that work.",
      "Your body relies on sleep to heal, consolidate memories, and regulate hormones. Less time asleep means less opportunity for all of this.",
      "Sleep duration matters because your body needs time to cycle through all the stages of restorative sleep.",
      "When sleep is cut short, the body can't fully complete its nightly repair processes.",
      "Adequate sleep time gives your brain and body the opportunity to fully recover and prepare for tomorrow.",
      "Sleep is your body's time to restore. Less sleep simply means less restoration.",
      "Your body has important work to do during sleep. Shorter nights limit how much it can accomplish.",
      "The hours you sleep are hours your body uses for healing. Fewer hours means less healing time.",
    ],
    guidance: [
      "Gently prioritizing an earlier bedtime tonight can help your body regain the full benefits of sleep.",
      "When you can, giving yourself a little more time for sleep may help you feel more restored.",
      "Being kind to yourself with an earlier bedtime tonight could support your recovery.",
      "If possible, aim for a slightly earlier bedtime to give your body the rest it's asking for.",
      "Consider winding down a bit earlier tonight to support better restoration.",
      "Your body would likely appreciate a longer sleep window when you have the chance.",
      "A gentle shift toward more sleep time can make a meaningful difference in how you feel.",
      "Prioritizing rest tonight could help your body catch up on what it missed.",
      "When life allows, giving yourself more time for sleep is a gift worth giving.",
      "An earlier bedtime tonight could help restore balance to your rest.",
    ],
  },
  duration_over: {
    copy: [
      "You slept longer than your body typically needs.",
      "Your sleep went a bit longer than usual last night.",
      "You spent more time asleep than your body typically requires.",
      "Last night's sleep extended beyond your usual duration.",
      "Your body took extra time to rest last night.",
      "You slept longer than what tends to be optimal for you.",
      "Your sleep duration was on the longer side.",
      "You gave yourself extra sleep time last night.",
      "Your body held onto sleep longer than usual.",
      "Sleep lasted longer than your typical pattern.",
    ],
    why: [
      "While sleep is restorative, oversleeping can sometimes leave you feeling groggy or indicate your body is working harder to recover from accumulated strain.",
      "Extended sleep can sometimes be your body's way of catching up, or it may leave you feeling less refreshed than expected.",
      "Sleeping longer isn't always better — your body has an ideal window for restoration.",
      "Extra sleep can sometimes signal that your body is working through something, or it may disrupt your natural rhythm.",
      "While rest is valuable, too much sleep can sometimes interfere with feeling energized.",
      "Your body has a sweet spot for sleep duration. Going past it can sometimes affect how refreshed you feel.",
      "Oversleeping can occasionally make you feel groggier, even though it seems like it should help.",
      "Extended sleep may indicate your body needed extra recovery, or it might just shift your rhythm.",
      "More sleep isn't always more restorative — consistency often matters more than duration.",
      "Sleeping longer than usual can sometimes leave you feeling off, even when well-intentioned.",
    ],
    guidance: [
      "Maintaining a consistent wake time may help regulate your sleep cycle.",
      "A steady wake time can help your body find its natural rhythm.",
      "Try to keep your wake time consistent to support your body's internal clock.",
      "Waking at the same time each day can help balance your sleep needs.",
      "Consistency in your wake time may help you feel more refreshed.",
      "Consider anchoring your wake time to help regulate your sleep.",
      "A regular wake time can help your body optimize sleep duration naturally.",
      "Keeping a consistent morning routine may help balance your rest.",
      "Your body often benefits from predictable wake times more than extra hours.",
      "Regularity in waking can help your body calibrate how much sleep it needs.",
    ],
  },
  efficiency: {
    copy: [
      "Your sleep was less efficient than usual, with more time spent awake during the night.",
      "You spent more of your time in bed awake than is typical for you.",
      "Getting to sleep or staying asleep was more challenging last night.",
      "Your body had a harder time converting time in bed to actual sleep.",
      "Some of your night was spent awake when you might have preferred to be sleeping.",
      "Sleep didn't come as easily or stay as consistently as usual.",
      "You experienced more wakefulness during your time in bed.",
      "Your sleep efficiency was lower than what supports your best rest.",
      "Falling asleep or staying asleep took more effort than usual.",
      "Time in bed wasn't as fully used for sleep as it could be.",
    ],
    why: [
      "Difficulty falling or staying asleep can make it harder for the brain to sustain deeper, more restorative sleep stages, even when time in bed is sufficient.",
      "When sleep is interrupted or delayed, the body has less opportunity to complete its restorative cycles.",
      "Sleep efficiency matters because time spent awake in bed isn't doing the restorative work your body needs.",
      "Wakefulness during the night can fragment sleep cycles and reduce overall restoration.",
      "The brain needs sustained sleep to reach the deeper stages that support recovery.",
      "Interrupted sleep means your body has to restart its rest cycles more often.",
      "Efficient sleep means your time in bed is well-spent — interruptions reduce that benefit.",
      "When you're awake during the night, your body isn't in the recovery mode it needs.",
      "Sleep quality depends not just on hours in bed, but on how much of that time is actually spent sleeping.",
      "Wakeful periods during the night can prevent you from reaching the most restorative parts of sleep.",
    ],
    guidance: [
      "A calm, consistent wind-down routine may help your nervous system ease more smoothly into sleep.",
      "Creating a relaxing pre-sleep routine can help your body transition more easily into rest.",
      "Winding down gently before bed may support better sleep efficiency.",
      "A peaceful bedtime routine can signal to your body that it's time to rest.",
      "Consider what helps you feel calm before bed — your body responds to those cues.",
      "Reducing stimulation in the hour before bed may help you fall asleep more easily.",
      "Consistent pre-sleep habits can train your body to settle into sleep more smoothly.",
      "A gentle wind-down routine is a gift you can give yourself each night.",
      "What you do in the hour before bed matters — make it calm and consistent.",
      "Your nervous system appreciates predictability. A steady routine can help it relax.",
    ],
  },
  restfulness: {
    copy: [
      "Your sleep was more fragmented than usual, which may have reduced how restorative it felt.",
      "You experienced more brief awakenings than is typical for you.",
      "Your sleep was interrupted several times during the night.",
      "Fragmentation may have affected how refreshed you feel this morning.",
      "Your rest was broken up more than usual last night.",
      "You woke up more often during the night than is ideal.",
      "Sleep continuity was disrupted more than your body prefers.",
      "Brief awakenings punctuated your sleep more than usual.",
      "Your sleep wasn't as continuous as it could have been.",
      "Fragmented sleep may have limited how restorative the night felt.",
    ],
    why: [
      "Brief awakenings interrupt sleep cycles and can limit the brain's ability to fully benefit from deep and REM sleep.",
      "When sleep is fragmented, the brain can't complete its full restorative cycles.",
      "Continuous sleep allows your body to cycle through all stages of rest properly.",
      "Awakenings, even brief ones, can reset sleep cycles and reduce restoration.",
      "The brain needs uninterrupted time to reach and sustain deep sleep.",
      "Fragmented sleep means less time in the most restorative phases of rest.",
      "Quality sleep requires continuity — interruptions reduce its benefits.",
      "When you wake frequently, your body has to restart its recovery process each time.",
      "Smooth, unbroken sleep supports your brain's ability to consolidate memories and repair.",
      "Each awakening pulls you out of the deeper sleep your body needs.",
    ],
    guidance: [
      "Small adjustments to your sleep environment—such as reducing light, noise, or temperature—can support more continuous rest.",
      "Consider what might be waking you — small environmental changes can help.",
      "Creating a darker, quieter, cooler sleep space may reduce awakenings.",
      "Your sleep environment plays a big role in how continuously you rest.",
      "Minimizing disruptions in your bedroom can help you sleep more soundly.",
      "A comfortable, consistent sleep environment supports uninterrupted rest.",
      "Small changes to temperature, light, or sound can make a meaningful difference.",
      "Pay attention to what might be fragmenting your sleep — the solution may be simple.",
      "Optimizing your bedroom for sleep can help you stay asleep through the night.",
      "Your body sleeps better in a calm, controlled environment.",
    ],
  },
  stageBalance: {
    copy: [
      "Your balance of deep and REM sleep was lower than usual last night.",
      "The mix of sleep stages wasn't quite optimal last night.",
      "Deep and REM sleep weren't as present as your body typically needs.",
      "Your sleep architecture was less balanced than usual.",
      "Some important sleep stages were underrepresented.",
      "Your sleep didn't cycle through stages as evenly as usual.",
      "The distribution of sleep stages wasn't ideal for full restoration.",
      "You got less deep or REM sleep than typically supports you best.",
      "Your sleep stages weren't as well-balanced as they could be.",
      "The variety of sleep stages was more limited than usual.",
    ],
    why: [
      "Deep sleep supports physical repair, while REM sleep plays an important role in emotional and cognitive recovery. When either is reduced, overall restoration can be affected.",
      "Each sleep stage serves a different purpose — your body needs a good balance of all of them.",
      "Deep sleep repairs the body, while REM sleep supports the mind. Both matter.",
      "When sleep stages are out of balance, you may not feel fully restored even after enough hours.",
      "Your brain and body depend on cycling through different stages for complete recovery.",
      "Sleep architecture matters because each stage does different restorative work.",
      "Balanced sleep stages mean balanced recovery — physically and mentally.",
      "Less deep or REM sleep can leave you feeling less than fully refreshed.",
      "The quality of sleep depends on getting enough of each stage, not just total time.",
      "Your body needs to cycle through all sleep stages for optimal restoration.",
    ],
    guidance: [
      "Protecting consistent sleep timing and minimizing late-evening disruptions may help these stages return naturally.",
      "Consistent bedtimes help your body optimize its sleep stage distribution.",
      "Avoiding late-night disruptions can support better deep and REM sleep.",
      "Your body often balances sleep stages better when your schedule is consistent.",
      "Regularity and calm evenings tend to support healthier sleep architecture.",
      "Minimizing stimulation before bed may help your brain access deeper sleep.",
      "A steady routine can help restore balance to your sleep stages over time.",
      "Your body naturally optimizes sleep stages when you give it consistent cues.",
      "Focus on sleep hygiene basics — timing, environment, wind-down — and stages often follow.",
      "Trust that your body will rebalance when you create the right conditions for rest.",
    ],
  },
  timing: {
    copy: [
      "Your sleep timing was later or more variable than usual.",
      "You went to bed later than your body typically prefers.",
      "Your bedtime shifted from your usual pattern.",
      "The timing of your sleep was different from what works best for you.",
      "Your sleep schedule was less consistent than usual.",
      "Going to bed later may have affected your sleep quality.",
      "Your sleep timing drifted from your typical rhythm.",
      "Bedtime was later than optimal for your body's natural clock.",
      "Your circadian rhythm may have been slightly disrupted by timing.",
      "The shift in your bedtime may have affected how restorative sleep was.",
    ],
    why: [
      "The brain's circadian rhythm benefits from regular timing. Shifts in bedtime can subtly reduce sleep quality, even if total sleep time feels adequate.",
      "Your body has an internal clock that works best with consistency.",
      "Circadian rhythms thrive on regularity — changes in timing can affect sleep quality.",
      "When you go to bed matters almost as much as how long you sleep.",
      "Your body prepares for sleep based on your usual schedule. Changes can throw it off.",
      "Sleep quality depends partly on alignment with your internal clock.",
      "Late or variable bedtimes can reduce the depth and restoration of your sleep.",
      "Your circadian rhythm sets expectations — meeting them helps you sleep better.",
      "Timing affects which sleep stages you access and how restorative they are.",
      "Regular timing helps your body optimize sleep naturally.",
    ],
    guidance: [
      "A steady bedtime—even within a small window—can help reinforce your natural sleep rhythm.",
      "Try to keep your bedtime consistent — your body will thank you.",
      "Even a roughly consistent bedtime can help your body settle into better sleep.",
      "Regularity in when you go to bed supports your circadian rhythm.",
      "A predictable bedtime helps your body know when to prepare for sleep.",
      "Aim for a consistent sleep window — even 30 minutes of variability is better than hours.",
      "Your body responds well to routine. Consistent timing is a simple but powerful tool.",
      "Going to bed around the same time each night can improve sleep quality over time.",
      "Honor your body's natural rhythm by keeping bedtime predictable.",
      "Small improvements in timing consistency can lead to meaningful improvements in rest.",
    ],
  },
  restoration: {
    copy: [
      "Your overnight recovery signals were slightly weaker than usual.",
      "Your body's physiological recovery was less complete than typical.",
      "Recovery metrics suggest your body didn't fully shift into rest mode.",
      "Your nervous system didn't settle as deeply into recovery as usual.",
      "Overnight restoration was lower than what supports your best day.",
      "Your body's repair processes were less active than they could be.",
      "Recovery signals indicate your body was still working through something.",
      "Your sleep was less restorative physiologically than usual.",
      "The depth of your overnight recovery was less than optimal.",
      "Your body's restoration during sleep was somewhat reduced.",
    ],
    why: [
      "Heart rate and heart-rate variability during sleep reflect how fully the nervous system settles into recovery. When this process is delayed, the body may not fully recharge overnight.",
      "Recovery during sleep depends on your nervous system shifting into rest mode.",
      "HRV and heart rate during sleep show how deeply your body is recovering.",
      "When your body doesn't fully relax during sleep, restoration is incomplete.",
      "Physiological recovery requires your nervous system to deeply relax.",
      "Sleep quality isn't just about time — it's about how fully your body recovers.",
      "Recovery metrics like HRV reflect how much your body is healing during sleep.",
      "Your body needs to shift into parasympathetic mode to fully restore.",
      "Heart rate variability increases when your body is truly at rest.",
      "When restoration is limited, you may not feel as refreshed even after good sleep duration.",
    ],
    guidance: [
      "Allowing yourself more time to unwind in the evening and easing late stimulation may help support deeper recovery.",
      "Winding down earlier and reducing stimulation before bed can support better recovery.",
      "A calm evening routine may help your nervous system settle more fully into rest.",
      "Reducing stress and stimulation before bed can improve overnight restoration.",
      "Your body recovers better when you give it time to transition into rest mode.",
      "Consider what might be keeping your body in alert mode — and ease those factors.",
      "A gentler evening can lead to deeper physiological recovery.",
      "Reducing late-day strain — physical or mental — can support overnight restoration.",
      "Your body appreciates a gradual transition into rest. Start winding down earlier.",
      "Supporting your nervous system in the evening helps it recover more fully at night.",
    ],
  },
};

// Dynamic body patterns (function arrays for interpolation)
const SLEEP_BODY_PATTERNS = {
  withEfficiency: [
    (d: string, e: number, r: string) => `You slept ${d} with ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `Last night you rested for ${d} at ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `Your body got ${d} of sleep with ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `You logged ${d} of sleep at ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `Sleep totaled ${d} with ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `Your night brought ${d} of sleep at ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `You achieved ${d} of sleep with ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `Last night's rest was ${d} at ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `Your sleep came in at ${d} with ${e}% efficiency${r}.`,
    (d: string, e: number, r: string) => `You rested for ${d} with ${e}% efficiency${r}.`,
  ],
  withoutEfficiency: [
    (d: string, r: string) => `You slept ${d}${r}.`,
    (d: string, r: string) => `Your body rested for ${d}${r}.`,
    (d: string, r: string) => `Last night brought you ${d} of sleep${r}.`,
    (d: string, r: string) => `You logged ${d} of sleep${r}.`,
    (d: string, r: string) => `Sleep totaled ${d}${r}.`,
    (d: string, r: string) => `Your night included ${d} of rest${r}.`,
    (d: string, r: string) => `You achieved ${d} of sleep${r}.`,
    (d: string, r: string) => `Last night's sleep was ${d}${r}.`,
    (d: string, r: string) => `Your rest came in at ${d}${r}.`,
    (d: string, r: string) => `You got ${d} of sleep${r}.`,
  ],
  fallback: [
    (b: string, r: string) => `Your sleep was ${b}${r}.`,
    (b: string, r: string) => `Last night's rest was ${b}${r}.`,
    (b: string, r: string) => `Your sleep quality came in as ${b}${r}.`,
    (b: string, r: string) => `Sleep was ${b}${r}.`,
    (b: string, r: string) => `Your night was ${b}${r}.`,
    (b: string, r: string) => `Rest quality was ${b}${r}.`,
    (b: string, r: string) => `Your sleep registered as ${b}${r}.`,
    (b: string, r: string) => `Last night's sleep was ${b}${r}.`,
    (b: string, r: string) => `Your rest came in as ${b}${r}.`,
    (b: string, r: string) => `Sleep quality was ${b}${r}.`,
  ],
};

// Softened driver pattern (for borderline scores with negative driver)
const SLEEP_SOFTENED_DRIVER_PATTERNS = [
  (name: string) => `${name} was slightly lower, but overall you slept well.`,
  (name: string) => `${name} was a little off, though your sleep was still supportive overall.`,
  (name: string) => `${name} dipped a bit, but your body still got good rest.`,
  (name: string) => `${name} wasn't quite at its best, but you still had a solid night.`,
  (name: string) => `${name} was slightly lower — nothing to worry about, you still slept well.`,
  (name: string) => `${name} could have been stronger, but overall your sleep was restorative.`,
  (name: string) => `${name} was a touch lower, though your sleep was still beneficial.`,
  (name: string) => `${name} dipped slightly, but the rest of your sleep made up for it.`,
  (name: string) => `${name} wasn't perfect, but your body still got what it needed.`,
  (name: string) => `${name} was slightly off — still, your sleep did its job.`,
];

// Minor driver pattern (for when all factors are near baseline)
const SLEEP_MINOR_DRIVER_PATTERNS = [
  (name: string) => `${name} led slightly, but all factors were near baseline.`,
  (name: string) => `${name} was the standout, though everything was fairly balanced.`,
  (name: string) => `${name} showed a small lead, but your sleep factors were all close to typical.`,
  (name: string) => `${name} edged ahead, though all components were near your usual range.`,
  (name: string) => `${name} contributed most, but nothing was far from baseline.`,
  (name: string) => `${name} led by a small margin — overall, a balanced night.`,
  (name: string) => `${name} was the primary factor, though all were close to normal.`,
  (name: string) => `${name} stood out slightly, but your sleep was well-rounded overall.`,
  (name: string) => `${name} was a touch higher, with all other factors near baseline.`,
  (name: string) => `${name} had a small edge, but your sleep was steady across the board.`,
];

// Deeper breakdown patterns (Level 2)
const SLEEP_DEEPER_BREAKDOWN_PATTERNS = {
  duration: {
    metric: [
      (h: number, m: number, diff: string, dir: string) => `You slept ${h}h ${m}m — about ${diff} ${dir} than the recommended 7h 45m.`,
      (h: number, m: number, diff: string, dir: string) => `Your sleep totaled ${h}h ${m}m, which is ${diff} ${dir} than the ideal 7h 45m.`,
      (h: number, m: number, diff: string, dir: string) => `Last night you got ${h}h ${m}m of sleep — about ${diff} ${dir} than the target of 7h 45m.`,
      (h: number, m: number, diff: string, dir: string) => `You logged ${h}h ${m}m of sleep, roughly ${diff} ${dir} than the recommended duration.`,
      (h: number, m: number, diff: string, dir: string) => `Your sleep came in at ${h}h ${m}m — ${diff} ${dir} than the 7h 45m guideline.`,
      (h: number, m: number, diff: string, dir: string) => `Last night's sleep was ${h}h ${m}m, about ${diff} ${dir} than optimal.`,
      (h: number, m: number, diff: string, dir: string) => `You slept for ${h}h ${m}m — that's ${diff} ${dir} than what typically supports full recovery.`,
      (h: number, m: number, diff: string, dir: string) => `Your total sleep time was ${h}h ${m}m, ${diff} ${dir} than the recommended 7h 45m.`,
      (h: number, m: number, diff: string, dir: string) => `You got ${h}h ${m}m of sleep — approximately ${diff} ${dir} than ideal.`,
      (h: number, m: number, diff: string, dir: string) => `Last night you slept ${h}h ${m}m, which is ${diff} ${dir} than the target.`,
    ],
  },
  efficiency: {
    metric: [
      (eff: number, awake: number) => `Your sleep efficiency was ${eff}% — meaning about ${awake}% of your time in bed was spent awake.`,
      (eff: number, awake: number) => `About ${eff}% of your time in bed was spent sleeping, with ${awake}% spent awake.`,
      (eff: number, awake: number) => `Your sleep efficiency came in at ${eff}%, which means roughly ${awake}% was wakeful time.`,
      (eff: number, awake: number) => `You achieved ${eff}% sleep efficiency — ${awake}% of your night was spent awake.`,
      (eff: number, awake: number) => `Sleep efficiency was ${eff}%, meaning you were awake for about ${awake}% of your time in bed.`,
      (eff: number, awake: number) => `Your efficiency was ${eff}% — so approximately ${awake}% of your night wasn't spent sleeping.`,
      (eff: number, awake: number) => `About ${eff}% of your time in bed translated to actual sleep. The remaining ${awake}% was spent awake.`,
      (eff: number, awake: number) => `Your sleep efficiency measured ${eff}%, with ${awake}% of your night spent awake.`,
      (eff: number, awake: number) => `You spent ${eff}% of your time in bed actually sleeping — ${awake}% was wakeful.`,
      (eff: number, awake: number) => `Sleep efficiency reached ${eff}%, leaving ${awake}% of your night as awake time.`,
    ],
  },
  restfulness: {
    metric: [
      (n: number) => `You had ${n} awakenings during the night — more fragmentation than typical for restorative sleep.`,
      (n: number) => `There were ${n} brief awakenings during the night, which may have affected how rested you feel.`,
      (n: number) => `Your sleep included ${n} awakenings — a bit more fragmentation than ideal.`,
      (n: number) => `You woke ${n} times during the night — more interruptions than support the best rest.`,
      (n: number) => `${n} awakenings punctuated your sleep, reducing its overall continuity.`,
      (n: number) => `Your night included ${n} awakenings — more than typical for truly restorative sleep.`,
      (n: number) => `You experienced ${n} brief awakenings, which can fragment sleep cycles.`,
      (n: number) => `There were ${n} wake moments during your sleep — more interruption than ideal.`,
      (n: number) => `Your sleep was broken by ${n} awakenings throughout the night.`,
      (n: number) => `${n} awakenings during the night may have limited how continuous your rest felt.`,
    ],
  },
  stageBalance_deep_below: {
    metric: [
      (pct: number) => `Deep sleep was ${pct}% of your night — below the typical 13-23% range for restorative sleep.`,
      (pct: number) => `Your deep sleep came in at ${pct}%, which is below the usual 13-23% range.`,
      (pct: number) => `Deep sleep made up ${pct}% of your night — a bit lower than the typical 13-23%.`,
      (pct: number) => `You got ${pct}% deep sleep — below the 13-23% range that supports physical recovery.`,
      (pct: number) => `${pct}% of your night was deep sleep, falling short of the typical 13-23%.`,
      (pct: number) => `Deep sleep accounted for ${pct}% of your rest — less than the ideal 13-23%.`,
      (pct: number) => `Your deep sleep was ${pct}%, below the 13-23% range your body typically needs.`,
      (pct: number) => `At ${pct}%, deep sleep was lower than the restorative range of 13-23%.`,
      (pct: number) => `Deep sleep came in at ${pct}% — under the 13-23% that supports best recovery.`,
      (pct: number) => `Only ${pct}% of your night was deep sleep, which is below the typical range.`,
    ],
  },
  stageBalance_deep_above: {
    metric: [
      (pct: number) => `Deep sleep was ${pct}% of your night — above the typical 13-23% range.`,
      (pct: number) => `Your deep sleep reached ${pct}%, higher than the usual 13-23% range.`,
      (pct: number) => `Deep sleep made up ${pct}% of your night — more than typically expected.`,
      (pct: number) => `You got ${pct}% deep sleep — above the typical 13-23% range.`,
      (pct: number) => `${pct}% of your night was deep sleep, exceeding the usual 13-23%.`,
      (pct: number) => `Deep sleep accounted for ${pct}% of your rest — higher than the typical range.`,
      (pct: number) => `Your deep sleep was ${pct}%, above the 13-23% range.`,
      (pct: number) => `At ${pct}%, deep sleep exceeded the typical 13-23% range.`,
      (pct: number) => `Deep sleep came in at ${pct}% — above the usual 13-23%.`,
      (pct: number) => `${pct}% of your night was deep sleep, which is higher than typical.`,
    ],
    context: [
      'Unusually high deep sleep can sometimes indicate the body is working harder to recover.',
      'This may suggest your body needed extra physical recovery.',
      'Sometimes elevated deep sleep reflects your body catching up on restoration.',
      'Extra deep sleep can be your body\'s way of recovering from recent demands.',
      'High deep sleep sometimes signals increased recovery needs.',
      'Your body may have been prioritizing physical repair.',
      'Elevated deep sleep can reflect a greater need for physical restoration.',
      'This level of deep sleep sometimes indicates your body is working to recover.',
      'Extra deep sleep may be your body\'s response to recent physical or mental strain.',
      'Your body appears to have prioritized deep restorative work.',
    ],
  },
  stageBalance_rem_below: {
    metric: [
      (pct: number) => `REM sleep was ${pct}% of your night — below the typical 20-25% range for cognitive restoration.`,
      (pct: number) => `Your REM sleep came in at ${pct}%, which is below the usual 20-25% range.`,
      (pct: number) => `REM sleep made up ${pct}% of your night — a bit lower than the typical 20-25%.`,
      (pct: number) => `You got ${pct}% REM sleep — below the 20-25% range that supports mental recovery.`,
      (pct: number) => `${pct}% of your night was REM sleep, falling short of the typical 20-25%.`,
      (pct: number) => `REM sleep accounted for ${pct}% of your rest — less than the ideal 20-25%.`,
      (pct: number) => `Your REM sleep was ${pct}%, below the 20-25% range that supports cognitive restoration.`,
      (pct: number) => `At ${pct}%, REM sleep was lower than the restorative range of 20-25%.`,
      (pct: number) => `REM sleep came in at ${pct}% — under the 20-25% that supports best mental recovery.`,
      (pct: number) => `Only ${pct}% of your night was REM sleep, which is below the typical range.`,
    ],
  },
  stageBalance_rem_above: {
    metric: [
      (pct: number) => `REM sleep was ${pct}% of your night — above the typical 20-25% range.`,
      (pct: number) => `Your REM sleep reached ${pct}%, higher than the usual 20-25% range.`,
      (pct: number) => `REM sleep made up ${pct}% of your night — more than typically expected.`,
      (pct: number) => `You got ${pct}% REM sleep — above the typical 20-25% range.`,
      (pct: number) => `${pct}% of your night was REM sleep, exceeding the usual 20-25%.`,
      (pct: number) => `REM sleep accounted for ${pct}% of your rest — higher than the typical range.`,
      (pct: number) => `Your REM sleep was ${pct}%, above the 20-25% range.`,
      (pct: number) => `At ${pct}%, REM sleep exceeded the typical 20-25% range.`,
      (pct: number) => `REM sleep came in at ${pct}% — above the usual 20-25%.`,
      (pct: number) => `${pct}% of your night was REM sleep, which is higher than typical.`,
    ],
    context: [
      'Elevated REM can sometimes reflect increased emotional processing or recovery needs.',
      'This may reflect increased REM-related recovery or processing.',
      'Sometimes extra REM sleep reflects emotional or mental processing needs.',
      'Extra REM can be your brain\'s way of processing recent experiences.',
      'High REM sleep sometimes signals increased cognitive processing.',
      'Your brain may have been prioritizing emotional or memory work.',
      'Elevated REM can reflect a greater need for mental restoration.',
      'This level of REM sleep sometimes indicates your brain is processing more.',
      'Extra REM may be your brain\'s response to recent emotional or mental demands.',
      'Your brain appears to have prioritized cognitive restoration work.',
    ],
  },
  timing: {
    metric: [
      (time: string) => `Your bedtime was ${time} — later than optimal for restorative sleep.`,
      (time: string) => `You went to bed at ${time}, which is a bit later than ideal for deep rest.`,
      (time: string) => `Your sleep started at ${time} — a later bedtime than supports your best recovery.`,
      (time: string) => `Bedtime was ${time} — later than what tends to work best for your body.`,
      (time: string) => `You fell asleep at ${time}, which is later than optimal for quality rest.`,
      (time: string) => `Your bedtime of ${time} was later than supports your body's natural rhythm.`,
      (time: string) => `Sleep began at ${time} — a bit later than ideal for full restoration.`,
      (time: string) => `At ${time}, your bedtime was later than what typically supports the best sleep.`,
      (time: string) => `Your bedtime was ${time}, later than the optimal window for restorative rest.`,
      (time: string) => `Going to bed at ${time} may have affected your sleep quality.`,
    ],
  },
  restoration_hrv: {
    metric: [
      (hrv: string, base: number) => `Heart rate variability was ${hrv} ms — lower than your baseline of ~${base} ms.`,
      (hrv: string, base: number) => `Your HRV was ${hrv} ms overnight, compared to your usual ~${base} ms.`,
      (hrv: string, base: number) => `Overnight HRV came in at ${hrv} ms — below your typical ~${base} ms.`,
      (hrv: string, base: number) => `HRV measured ${hrv} ms during sleep, lower than your baseline of ~${base} ms.`,
      (hrv: string, base: number) => `Your heart rate variability was ${hrv} ms — under your usual ~${base} ms.`,
      (hrv: string, base: number) => `At ${hrv} ms, your HRV was below your typical baseline of ~${base} ms.`,
      (hrv: string, base: number) => `Overnight HRV was ${hrv} ms, compared to your ~${base} ms baseline.`,
      (hrv: string, base: number) => `Your HRV during sleep was ${hrv} ms — lower than your usual ~${base} ms.`,
      (hrv: string, base: number) => `Heart rate variability came in at ${hrv} ms, below your baseline of ~${base} ms.`,
      (hrv: string, base: number) => `Your overnight HRV of ${hrv} ms was lower than your typical ~${base} ms.`,
    ],
    context: [
      'This suggests your nervous system may not have fully shifted into rest mode during sleep.',
      'This may indicate your body was still processing some stress or strain.',
      'Your nervous system may have had a harder time fully settling into recovery.',
      'This can happen when your body doesn\'t fully transition into parasympathetic mode.',
      'Lower HRV can reflect your nervous system staying somewhat alert during sleep.',
      'Your body may not have reached its deepest state of recovery.',
      'This suggests your autonomic nervous system was less relaxed than usual.',
      'Lower HRV overnight can indicate incomplete physiological recovery.',
      'Your body may have been processing something that affected its ability to fully rest.',
      'This level of HRV suggests your body stayed somewhat vigilant during sleep.',
    ],
  },
  restoration_hr: {
    metric: [
      (hr: string, base: number) => `Your lowest sleeping heart rate was ${hr} bpm — higher than your baseline of ~${base} bpm.`,
      (hr: string, base: number) => `Overnight, your lowest heart rate reached ${hr} bpm, above your usual ~${base} bpm.`,
      (hr: string, base: number) => `Your resting heart rate dipped to ${hr} bpm — higher than your typical ~${base} bpm.`,
      (hr: string, base: number) => `The lowest your heart rate reached was ${hr} bpm, above your baseline of ~${base} bpm.`,
      (hr: string, base: number) => `Your minimum heart rate during sleep was ${hr} bpm — above your usual ~${base} bpm.`,
      (hr: string, base: number) => `At ${hr} bpm, your lowest heart rate was higher than your typical ~${base} bpm.`,
      (hr: string, base: number) => `Your sleeping heart rate bottomed out at ${hr} bpm, compared to your ~${base} bpm baseline.`,
      (hr: string, base: number) => `Your heart rate didn't drop below ${hr} bpm — higher than your usual ~${base} bpm.`,
      (hr: string, base: number) => `The lowest heart rate recorded was ${hr} bpm, above your baseline of ~${base} bpm.`,
      (hr: string, base: number) => `Your overnight low of ${hr} bpm was higher than your typical ~${base} bpm.`,
    ],
    context: [
      'This can happen when the body is still processing stress or physical load.',
      'Your body may have been working through some lingering stress or activity.',
      'This sometimes reflects your body still recovering from recent demands.',
      'Higher resting heart rate can indicate incomplete recovery.',
      'This may suggest your body was still in a slightly elevated state.',
      'Your cardiovascular system may not have fully settled into rest mode.',
      'This can reflect recent physical or mental strain affecting recovery.',
      'Higher overnight heart rate sometimes indicates the body is working harder to restore.',
      'Your body may have been processing something that kept heart rate slightly elevated.',
      'This level suggests your body stayed somewhat activated during sleep.',
    ],
  },
};

/**
 * Get sleep secondary driver (Level 1) - looks up template by driverKey
 * Special case: Duration has two templates (undersleep vs oversleep)
 */
function getSleepSubDriver(
  driverKey: string,
  rawData?: SleepInterpretationInput['rawData'],
  userSeed: number = 0
): { copy: string; why: string; guidance: string } | null {
  // Special case: Duration has two templates
  let templateKey = driverKey;
  if (driverKey === 'duration') {
    if (rawData?.totalSleepMinutes) {
      const isOversleep = rawData.totalSleepMinutes > SLEEP_DURATION.TARGET_MINUTES;
      templateKey = isOversleep ? 'duration_over' : 'duration_under';
    } else {
      templateKey = 'duration_under';
    }
  }
  
  const template = SLEEP_SUB_DRIVER_TEMPLATES[templateKey];
  if (!template) return null;
  
  return {
    copy: selectVariant(template.copy, userSeed),
    why: selectVariant(template.why, userSeed),
    guidance: selectVariant(template.guidance, userSeed),
  };
}

/**
 * Get sleep deeper breakdown (Level 2) - generates metric-specific text with values using variant patterns
 */
function getSleepDeeperBreakdown(
  driverKey: string,
  rawData?: SleepInterpretationInput['rawData'],
  userSeed: number = 0
): { metric: string; context?: string } | null {
  if (!rawData) return null;

  switch (driverKey) {
    case 'duration': {
      if (rawData.totalSleepMinutes === undefined) return null;
      const target = SLEEP_DURATION.TARGET_MINUTES;
      const diff = Math.abs(rawData.totalSleepMinutes - target);
      const diffHours = Math.floor(diff / 60);
      const diffMins = diff % 60;
      const diffStr = diffHours > 0 ? `${diffHours}h ${diffMins}m` : `${diffMins}m`;
      const direction = rawData.totalSleepMinutes < target ? 'less' : 'more';
      const sleepHours = Math.floor(rawData.totalSleepMinutes / 60);
      const sleepMins = rawData.totalSleepMinutes % 60;
      const patternFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.duration.metric, userSeed);
      return {
        metric: patternFn(sleepHours, sleepMins, diffStr, direction),
      };
    }

    case 'efficiency': {
      if (rawData.efficiencyPercent === undefined) return null;
      const awakePercent = Math.round(100 - rawData.efficiencyPercent);
      const patternFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.efficiency.metric, userSeed);
      return {
        metric: patternFn(Math.round(rawData.efficiencyPercent), awakePercent),
      };
    }

    case 'restfulness': {
      if (rawData.awakenings === undefined || rawData.awakenings === 0) return null;
      const patternFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.restfulness.metric, userSeed);
      return {
        metric: patternFn(rawData.awakenings),
      };
    }

    case 'stageBalance': {
      const deep = rawData.deepSleepPercent;
      const rem = rawData.remSleepPercent;
      if (deep === undefined && rem === undefined) return null;

      // Compare absolute deviation from target to pick worse
      const DEEP_TARGET = 17.5;
      const REM_TARGET = 22.5;
      const deepDev = deep !== undefined ? Math.abs(deep - DEEP_TARGET) : 0;
      const remDev = rem !== undefined ? Math.abs(rem - REM_TARGET) : 0;

      // Pick whichever has larger deviation (default to deep if tied)
      if (deep !== undefined && (deepDev >= remDev || rem === undefined)) {
        const direction = deep < DEEP_TARGET ? 'below' : 'above';
        if (direction === 'below') {
          const patternFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.stageBalance_deep_below.metric, userSeed);
          return { metric: patternFn(deep) };
        } else {
          const metricFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.stageBalance_deep_above.metric, userSeed);
          const context = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.stageBalance_deep_above.context, userSeed);
          return { metric: metricFn(deep), context };
        }
      } else if (rem !== undefined) {
        const direction = rem < REM_TARGET ? 'below' : 'above';
        if (direction === 'below') {
          const patternFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.stageBalance_rem_below.metric, userSeed);
          return { metric: patternFn(rem) };
        } else {
          const metricFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.stageBalance_rem_above.metric, userSeed);
          const context = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.stageBalance_rem_above.context, userSeed);
          return { metric: metricFn(rem), context };
        }
      }
      return null;
    }

    case 'timing': {
      if (!rawData.bedtimeFormatted || rawData.bedtimeFormatted === 'N/A') return null;
      const patternFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.timing.metric, userSeed);
      return {
        metric: patternFn(rawData.bedtimeFormatted),
      };
    }

    case 'restoration': {
      const hrv = rawData.hrv;
      const hrvBase = rawData.hrvBaseline;
      const hr = rawData.lowestHR;
      const hrBase = rawData.rhrBaseline;

      // Calculate badness (positive = bad)
      const hrvBadness = (hrvBase && hrv) ? (hrvBase - hrv) : 0;
      const hrBadness = (hrBase && hr) ? (hr - hrBase) : 0;

      // Skip if both baselines missing
      if ((!hrvBase || !hrv) && (!hrBase || !hr)) return null;

      // Pick whichever has larger positive badness
      if (hrvBadness >= hrBadness && hrvBase && hrv) {
        const metricFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.restoration_hrv.metric, userSeed);
        const context = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.restoration_hrv.context, userSeed);
        return {
          metric: metricFn(hrv.toFixed(1), Math.round(hrvBase)),
          context,
        };
      } else if (hrBase && hr) {
        const metricFn = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.restoration_hr.metric, userSeed);
        const context = selectVariant(SLEEP_DEEPER_BREAKDOWN_PATTERNS.restoration_hr.context, userSeed);
        return {
          metric: metricFn(hr.toFixed(1), Math.round(hrBase)),
          context,
        };
      }
      return null;
    }

    default:
      return null;
  }
}

/**
 * Get sleep primary driver using weighted contributions
 * 
 * Weights from formula: Duration (0.375), Timing (0.175), Restoration (0.20),
 *                       Efficiency (0.15), Restfulness (0.125), StageBalance (0.10)
 * 
 * Neutral = 75 (approximation - works for relative magnitude comparison)
 */
function getSleepDriver(
  components: SleepScoreComponents,
  score?: number,
  userSeed: number = 0,
  rawData?: SleepInterpretationInput['rawData']
): { driver: string; driverKey: string; isMinor: boolean } {
  const NEUTRAL = 75;
  const MINOR_THRESHOLD = 3;
  
  const contributions: Record<string, number> = {
    duration: SLEEP_WEIGHTS.duration * (components.duration - NEUTRAL),
    efficiency: SLEEP_WEIGHTS.efficiency * (components.efficiency - NEUTRAL),
    restfulness: SLEEP_WEIGHTS.restfulness * (components.restfulness - NEUTRAL),
    stageBalance: SLEEP_WEIGHTS.stageBalance * (components.stageBalance - NEUTRAL),
    timing: SLEEP_WEIGHTS.timing * (components.timing - NEUTRAL),
    restoration: SLEEP_WEIGHTS.restoration * (components.restoration - NEUTRAL),
  };
  
  // Find component with largest absolute contribution
  let maxKey = 'duration';
  let maxAbs = 0;
  
  for (const [key, val] of Object.entries(contributions)) {
    const absVal = Math.abs(val);
    if (absVal > maxAbs) {
      maxAbs = absVal;
      maxKey = key;
    }
  }
  
  // Break ties using priority order
  const tiedKeys = Object.entries(contributions)
    .filter(([_, val]) => Math.abs(val) === maxAbs)
    .map(([key]) => key);
  
  if (tiedKeys.length > 1) {
    const priorityDriver = SLEEP_DRIVER_PRIORITY.find(p => tiedKeys.includes(p));
    if (priorityDriver) maxKey = priorityDriver;
  }
  
  const isMinor = maxAbs < MINOR_THRESHOLD;
  const isPositive = contributions[maxKey] > 0;
  
  // Get driver text with variant selection
  let driver: string;
  if (isMinor) {
    const driverName = maxKey.charAt(0).toUpperCase() + maxKey.slice(1);
    const patternFn = selectVariant(SLEEP_MINOR_DRIVER_PATTERNS, userSeed);
    driver = patternFn(driverName);
  } else if (isPositive) {
    const variants = SLEEP_DRIVER_TEXT[maxKey]?.positive;
    driver = variants ? selectVariant(variants, userSeed) : DRIVER_FALLBACKS.sleep;
  } else {
    // Added special case check for duration driver
    if (maxKey === 'duration' && rawData?.totalSleepMinutes) {
      const isOversleep = rawData.totalSleepMinutes > SLEEP_DURATION.TARGET_MINUTES;
      if (isOversleep) {
        // Use neutral text: "Duration led slightly, but all factors were near baseline"
        driver = selectVariant(SLEEP_MINOR_DRIVER_PATTERNS, userSeed)('Duration');
      } else {
        // Use specific undersleep text: "You slept less than needed"
        driver = selectVariant(SLEEP_DRIVER_TEXT.duration.negative, userSeed);
      }
    } else {
      // Default negative handling for other drivers
      const variants = SLEEP_DRIVER_TEXT[maxKey]?.negative;
      driver = variants ? selectVariant(variants, userSeed) : DRIVER_FALLBACKS.sleep;
    }
  }
  
  return { driver, driverKey: maxKey, isMinor };
}

/**
 * Format minutes as "Xh Ym" string
 */
function formatHoursMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours}h ${mins}m`;
}

export async function getSleepInterpretation(
  input: SleepInterpretationInput
): Promise<SignalInterpretation> {
  const { score, components, rawData } = input;
  const bucket = getSleepBucket(score);
  const template = SLEEP_TEMPLATES[bucket];
  
  // Load user seed for variant selection (per-user deterministic cycle)
  const userSeed = await getUserSeed();
  
  const history = await loadHistory('sleep');
  
  // Check for weekly/monthly trend narrative (replaces daily narrative if eligible)
  const trendNarrative = getTrendNarrative('sleep', history) ?? undefined;
  
  const relative = getScoreRelativeToBaseline('sleep', score, history);
  const relativeText = getRelativeText(relative);
  
  // Get driver with weighted contributions (with variant selection)
  const { driver, driverKey, isMinor } = getSleepDriver(components, score, userSeed, rawData);
  
  // Apply contradiction softening for borderline range (60-79) with negative driver
  let finalDriver = driver;
  const isBorderlineRange = score >= 60 && score < 80;
  
  // Check if driver component is below neutral
  const NEUTRAL = 75;
  const componentScore = components[driverKey as keyof SleepScoreComponents];
  const driverIsNegative = typeof componentScore === 'number' && componentScore < NEUTRAL;
  
  if (isBorderlineRange && driverIsNegative && !isMinor) {
    const driverName = driverKey.charAt(0).toUpperCase() + driverKey.slice(1);
    const patternFn = selectVariant(SLEEP_SOFTENED_DRIVER_PATTERNS, userSeed);
    finalDriver = patternFn(driverName);
  }
  
  // Build body text using rawData if available (with variant selection)
  let body: string;
  if (rawData?.totalSleepMinutes) {
    const duration = formatHoursMinutes(rawData.totalSleepMinutes);
    if (rawData.efficiencyPercent !== undefined && rawData.efficiencyPercent > 0 && isFinite(rawData.efficiencyPercent)) {
      const patternFn = selectVariant(SLEEP_BODY_PATTERNS.withEfficiency, userSeed);
      body = patternFn(duration, Math.round(rawData.efficiencyPercent), relativeText);
    } else {
      const patternFn = selectVariant(SLEEP_BODY_PATTERNS.withoutEfficiency, userSeed);
      body = patternFn(duration, relativeText);
    }
  } else {
    const patternFn = selectVariant(SLEEP_BODY_PATTERNS.fallback, userSeed);
    body = patternFn(bucket, relativeText);
  }
  
  // Calculate trend (today vs previous 7 days)
  const trend = getTrendVsRecentWeek(score, history) ?? undefined;
  
  // Get secondary driver and deeper breakdown when component is negative (with variant selection)
  let secondaryDriver: SignalInterpretation['secondaryDriver'] = undefined;
  let deeperBreakdown: SignalInterpretation['deeperBreakdown'] = undefined;
  
  if (!isMinor && driverIsNegative) {
    secondaryDriver = getSleepSubDriver(driverKey, rawData, userSeed) ?? undefined;
    deeperBreakdown = getSleepDeeperBreakdown(driverKey, rawData, userSeed) ?? undefined;
  }
  
  // Select headline and guidance variants
  const headline = selectVariant(template.headline, userSeed);
  const guidance = selectVariant(template.guidance, userSeed);
  
  // Save to history (fire-and-forget)
  saveTodayScore('sleep', score, bucket, 'active').catch(() => {});
  
  return {
    signalId: 'sleep',
    score,
    bucket,
    dataStatus: 'active',
    relativeToBaseline: relative,
    primaryDriver: finalDriver,
    secondaryDriver,
    deeperBreakdown,
    headline,
    body,
    trend,
    guidance,
    trendNarrative,
  };
}

// ============================================================================
// STRESS V1.4 INTERPRETATION
// ============================================================================

interface StressInterpretationInput {
  score: number | null;
  band: 'Restored' | 'Relaxed' | 'Engaged' | 'Stressed' | null;
  status: 'active' | 'collecting' | 'frozen_due_to_gap';
  rawBreakdown?: { h: number; v: number; tC: number };
}

const STRESS_TEMPLATES: Record<string, { headline: string; guidance: string }> = {
  Restored: { headline: 'Fully restored', guidance: 'Your nervous system is thriving. Enjoy this calm.' },
  Relaxed: { headline: 'Relaxed state', guidance: "You're handling things well. Keep doing what you're doing." },
  Engaged: { headline: 'Engaged / Active', guidance: "A little stress is natural when you're engaged in life. You're doing fine." },
  Stressed: { headline: 'Elevated stress', guidance: 'Your body could use some extra care right now. Even small breaks can help.' },
};

function getStressDriver(rawBreakdown?: { h: number; v: number; tC: number }): { driver: string; driverType: 'hrv' | 'hr' | 'temp' | 'unknown' } {
  if (!rawBreakdown) return { driver: DRIVER_FALLBACKS.stress, driverType: 'unknown' };
  
  const { h, v, tC } = rawBreakdown;
  const weights = StressServiceV1_4.STRESS_WEIGHTS;
  
  const weightedContributions = {
    hrv: weights.HRV * v,
    hr: weights.HR * h,
    temp: weights.TEMP * tC,
  };
  
  const maxEntry = Object.entries(weightedContributions).reduce((max, [key, val]) =>
    val > max[1] ? [key, val] : max
  );
  
  const driverType = maxEntry[0] as 'hrv' | 'hr' | 'temp';
  let driver: string;
  
  switch (driverType) {
    case 'hrv':
      driver = 'Your HRV is suppressed, indicating autonomic load.';
      break;
    case 'hr':
      driver = 'Your heart rate is elevated above your baseline.';
      break;
    case 'temp':
      driver = 'Your body temperature is slightly elevated.';
      break;
    default:
      driver = DRIVER_FALLBACKS.stress;
  }
  
  return { driver, driverType };
}

export async function getStressInterpretation(
  input: StressInterpretationInput
): Promise<SignalInterpretation> {
  const { score, band, status, rawBreakdown } = input;
  const dataStatus = mapStressStatus(status);
  
  // Collecting state: return minimal interpretation
  if (dataStatus === 'collecting') {
    return {
      signalId: 'stress',
      score: null,
      bucket: null,
      dataStatus: 'collecting',
      primaryDriver: DRIVER_FALLBACKS.stress,
      headline: 'Collecting data',
      body: 'We need more data to calculate your stress levels.',
      guidance: "Keep wearing your device — we're learning your patterns to support you better.",
    };
  }
  
  const template = band ? STRESS_TEMPLATES[band] : STRESS_TEMPLATES.Relaxed;
  
  const history = await loadHistory('stress');
  const relative = score !== null 
    ? getScoreRelativeToBaseline('stress', score, history)
    : 'typical';
  const relativeText = getRelativeText(relative);
  
  const { driver, driverType } = getStressDriver(rawBreakdown);
  
  // Apply driver-specific contradiction softening for "Relaxed" band with elevated driver
  let finalDriver = driver;
  const isRelaxedBand = band === 'Relaxed';
  const driverIsElevated = rawBreakdown && (
    rawBreakdown.h > 0 || rawBreakdown.v > 0 || rawBreakdown.tC > 0
  );
  
  if (isRelaxedBand && driverIsElevated && driverType !== 'unknown') {
    // Use driver-specific softening
    switch (driverType) {
      case 'hr':
        finalDriver = 'HR is slightly elevated, but HRV compensates — overall relaxed.';
        break;
      case 'hrv':
        finalDriver = 'HRV is slightly lower, but overall still relaxed.';
        break;
      case 'temp':
        finalDriver = 'Temperature is slightly elevated, but other signals remain stable.';
        break;
    }
  }
  
  // Calculate trend (today vs previous 7 days)
  const trend = getTrendVsRecentWeek(score, history) ?? undefined;
  
  // Save to history if active with valid score (fire-and-forget)
  if (dataStatus === 'active' && score !== null && band) {
    saveTodayScore('stress', score, band, dataStatus).catch(() => {});
  }
  
  return {
    signalId: 'stress',
    score,
    bucket: band,
    dataStatus,
    relativeToBaseline: relative !== 'typical' ? relative : undefined,
    primaryDriver: finalDriver,
    headline: template.headline,
    body: `Your stress level is ${band?.toLowerCase() || 'moderate'}${relativeText}.`,
    trend,
    guidance: template.guidance,
  };
}

// ============================================================================
// PHYSICAL EFFORT INTERPRETATION
// ============================================================================

interface PhysicalEffortInterpretationInput {
  todayPctOfBaseline: number;
  band: 'low' | 'light' | 'moderate' | 'high' | 'very_high';
  status: 'building_baseline' | 'baseline_stabilizing' | 'active';
  source: 'physicalEffort' | 'activeEnergy';
  rawData?: {
    activeCalories: number;         // e.g., 450
    baselineCalories: number;       // e.g., 310
  };
}

const EFFORT_TEMPLATES: Record<string, { headline: string; guidance: string }> = {
  low: { headline: 'An Easy Day to Get Moving', guidance: 'A little movement today could feel great — even a short walk counts.' },
  light: { headline: 'Below your usual effort', guidance: 'A lighter day is perfectly fine. Balance is key.' },
  moderate: { headline: 'Right on track', guidance: "You're right in your sweet spot. Nice work!" },
  high: { headline: 'High effort day', guidance: 'You challenged yourself today — that takes effort. Well done.' },
  very_high: { headline: 'Very high effort', guidance: 'Impressive effort! Make sure to give your body the recovery it deserves.' },
};

function getPhysicalEffortDriver(pct: number): string {
  if (pct < 60) return "Today's activity is well below your usual level.";
  if (pct < 85) return "Today's activity is lighter than your typical day.";
  if (pct <= 114) return "Today's activity is in line with your usual pattern.";
  if (pct <= 149) return "Today's activity is higher than your typical day.";
  return "Today's activity is significantly above your usual level.";
}

export async function getPhysicalEffortInterpretation(
  input: PhysicalEffortInterpretationInput
): Promise<SignalInterpretation> {
  const { todayPctOfBaseline, band, status, source, rawData } = input;
  const dataStatus = mapPhysicalEffortStatus(status);
  
  if (dataStatus === 'collecting') {
    return {
      signalId: 'physicalEffort',
      score: null,
      bucket: null,
      dataStatus: 'collecting',
      primaryDriver: DRIVER_FALLBACKS.physicalEffort,
      headline: 'Building baseline',
      body: 'We need more data to establish your activity baseline.',
      guidance: "Keep moving and exploring — we're building your personalized baseline.",
    };
  }
  
  const template = EFFORT_TEMPLATES[band];
  const sourceText = source === 'physicalEffort' 
    ? "Apple's Physical Effort metric" 
    : 'active calories burned';
  
  const history = await loadHistory('physicalEffort');
  const relative = dataStatus === 'active'
    ? getScoreRelativeToBaseline('physicalEffort', todayPctOfBaseline, history)
    : 'typical';
  const relativeText = getRelativeText(relative);
  
  const driver = getPhysicalEffortDriver(todayPctOfBaseline);
  
  // Build body text using rawData if available
  let body: string;
  if (rawData?.activeCalories && rawData?.baselineCalories && rawData.baselineCalories > 0) {
    const pctText = todayPctOfBaseline >= 100 
      ? `${Math.round(todayPctOfBaseline)}% of baseline`
      : `${Math.round(todayPctOfBaseline)}% of baseline`;
    body = `${Math.round(rawData.activeCalories)} active calories (${pctText})${relativeText}.`;
  } else {
    body = `Your physical effort is ${band.replace('_', ' ')}${relativeText}, based on ${sourceText}.`;
  }
  
  if (dataStatus === 'provisional') {
    body += ` ${PROVISIONAL_DISCLAIMER}`;
  }
  
  // Calculate trend (this week vs last week, show percentage)
  const trend = getTrendWeekOverWeek(history, true) ?? undefined;
  
  // Save to history if active (fire-and-forget)
  if (dataStatus === 'active') {
    saveTodayScore('physicalEffort', todayPctOfBaseline, band, dataStatus).catch(() => {});
  }
  
  return {
    signalId: 'physicalEffort',
    score: todayPctOfBaseline,
    bucket: band,
    dataStatus,
    relativeToBaseline: relative !== 'typical' ? relative : undefined,
    primaryDriver: driver,
    headline: template.headline,
    body,
    trend,
    guidance: template.guidance,
  };
}

// ============================================================================
// TRAINING LOAD INTERPRETATION
// ============================================================================

interface TrainingLoadInterpretationInput {
  loadRatio: number;
  acuteLoad: number;
  chronicLoad: number;
}

type TrainingLoadBucketKey = 'under' | 'optimal' | 'overreaching' | 'extreme';

function getTrainingLoadBucket(ratio: number): TrainingLoadBucketKey {
  if (ratio < 0.7) return 'under';
  if (ratio <= 1.3) return 'optimal';
  if (ratio <= 1.5) return 'overreaching';
  return 'extreme';
}

const TRAINING_LOAD_TEMPLATES: Record<TrainingLoadBucketKey, { headline: string; guidance: string }> = {
  under: { headline: 'Training load is low', guidance: "When you're ready, a bit more activity can help maintain your progress." },
  optimal: { headline: 'Training load is balanced', guidance: "You've found a great rhythm. Keep it up!" },
  overreaching: { headline: 'Training load is elevated', guidance: "You're pushing hard — just keep an eye on how you're recovering." },
  extreme: { headline: 'Training load is very high', guidance: 'Your body has been working hard. Give it some extra rest and care.' },
};

function getTrainingLoadDriver(loadRatio: number, acuteLoad: number, chronicLoad: number): string {
  if (loadRatio < 0.7) {
    if (acuteLoad < chronicLoad * 0.5) {
      return 'Your recent 7-day training volume has dropped significantly.';
    }
    return 'Your training has been lighter than your established base.';
  }
  
  if (loadRatio > 1.5) {
    if (acuteLoad > chronicLoad * 1.5) {
      return 'Your 7-day training load has spiked sharply.';
    }
    return 'Training intensity has built up faster than your body can adapt.';
  }
  
  if (loadRatio > 1.3) {
    return 'Recent training is ramping up faster than your long-term average.';
  }
  
  return 'Your acute and chronic training loads are well balanced.';
}

export async function getTrainingLoadInterpretation(
  input: TrainingLoadInterpretationInput
): Promise<SignalInterpretation> {
  const { loadRatio, acuteLoad, chronicLoad } = input;
  const bucket = getTrainingLoadBucket(loadRatio);
  const template = TRAINING_LOAD_TEMPLATES[bucket];
  
  const history = await loadHistory('trainingLoad');
  const relative = getScoreRelativeToBaseline('trainingLoad', loadRatio, history);
  const relativeText = getRelativeText(relative);
  
  const driver = getTrainingLoadDriver(loadRatio, acuteLoad, chronicLoad);
  
  // Calculate trend (this week vs last week, no percentage for ratio scale)
  const trend = getTrendWeekOverWeek(history, false) ?? undefined;
  
  // Save to history using Training Load-specific gating (fire-and-forget)
  saveTrainingLoadScore(loadRatio, bucket).catch(() => {});
  
  return {
    signalId: 'trainingLoad',
    score: loadRatio,
    bucket,
    dataStatus: 'active',
    relativeToBaseline: relative !== 'typical' ? relative : undefined,
    primaryDriver: driver,
    headline: template.headline,
    body: `Your 7-day load is ${Math.round(loadRatio * 100)}% of your typical week (last 4 weeks)${relativeText}.`,
    trend,
    guidance: template.guidance,
  };
}

// ============================================================================
// STABILITY INTERPRETATION
// ============================================================================

interface StabilityInterpretationInput {
  components: StabilityScoreComponents;
}

const STABILITY_TEMPLATES: Record<string, { headline: string; guidance: string }> = {
  Stable: { headline: 'Your signals are steady', guidance: 'Your consistency is paying off. Keep doing what works for you.' },
  Watchlist: { headline: 'Some variability detected', guidance: "A little extra attention to sleep timing can help. You've got this." },
  Variable: { headline: 'Signals are more variable', guidance: 'Life gets unpredictable sometimes. When you can, gentle routines help.' },
};

const STABILITY_DRIVER_TEXT: Record<string, string> = {
  hrvVariability: 'Your HRV has been more variable than usual.',
  rhrVariability: 'Your resting heart rate has fluctuated more.',
  seVariability: 'Your sleep efficiency has been inconsistent.',
  sleepTimingVariability: 'Your sleep timing has been irregular.',
  weekToWeekSwing: 'Your week-to-week patterns have shifted.',
  outOfRangeNights: 'More nights fell outside your normal range.',
  multiSignalDisruptions: 'Multiple signals showed disruption on the same nights.',
};

function getStabilityDriver(instabilityScores: StabilityScoreComponents['instabilityScores']): string {
  if (!instabilityScores) return DRIVER_FALLBACKS.stability;
  
  const scores: Record<string, number> = {
    hrvVariability: instabilityScores.hrvVariability,
    rhrVariability: instabilityScores.rhrVariability,
    seVariability: instabilityScores.seVariability,
    sleepTimingVariability: instabilityScores.sleepTimingVariability,
    weekToWeekSwing: instabilityScores.weekToWeekSwing,
    outOfRangeNights: instabilityScores.outOfRangeNights,
    multiSignalDisruptions: instabilityScores.multiSignalDisruptions,
  };
  
  const maxEntry = Object.entries(scores).reduce((max, [key, val]) =>
    val > max[1] ? [key, val] : max
  );
  
  return STABILITY_DRIVER_TEXT[maxEntry[0]] || DRIVER_FALLBACKS.stability;
}

export async function getStabilityInterpretation(
  input: StabilityInterpretationInput
): Promise<SignalInterpretation> {
  const { components } = input;
  const dataStatus = mapStabilityStatus(components.status);
  
  if (dataStatus === 'collecting') {
    return {
      signalId: 'stability',
      score: null,
      bucket: null,
      dataStatus: 'collecting',
      primaryDriver: DRIVER_FALLBACKS.stability,
      headline: 'Collecting data',
      body: 'We need at least 21 nights of data to calculate your stability.',
      guidance: "Keep wearing your device — we're learning what's normal for you.",
    };
  }
  
  const template = STABILITY_TEMPLATES[components.stabilityBand];
  
  const history = await loadHistory('stability');
  const relative = dataStatus === 'active'
    ? getScoreRelativeToBaseline('stability', components.stabilityScore, history)
    : 'typical';
  const relativeText = getRelativeText(relative);
  
  const driver = getStabilityDriver(components.instabilityScores);
  
  // Build body - only show score if not stable (avoid redundancy with headline)
  let body: string;
  if (components.stabilityBand === 'Stable') {
    body = `Your signals have been consistent${relativeText}.`;
  } else {
    body = `Your stability score is ${components.stabilityScore}${relativeText}.`;
  }
  
  if (dataStatus === 'provisional') {
    body += ` ${PROVISIONAL_DISCLAIMER}`;
  }
  
  // Save to history if active (fire-and-forget)
  if (dataStatus === 'active') {
    saveTodayScore('stability', components.stabilityScore, components.stabilityBand, dataStatus).catch(() => {});
  }
  
  return {
    signalId: 'stability',
    score: components.stabilityScore,
    bucket: components.stabilityBand,
    dataStatus,
    relativeToBaseline: relative !== 'typical' ? relative : undefined,
    primaryDriver: driver,
    headline: template.headline,
    body,
    guidance: template.guidance,
  };
}

// ============================================================================
// SYMPTOM RADAR INTERPRETATION
// ============================================================================

interface SymptomRadarInterpretationInput {
  radarScore: number;
  radarLevel: 'no_signs' | 'minor_signs' | 'major_signs';
  status: 'collecting' | 'calibrating' | 'provisional' | 'active' | 'insufficient_data' | 'frozen_due_to_gap';
  drivers: string[];
}

const RADAR_TEMPLATES: Record<string, { headline: string; guidance: string }> = {
  no_signs: { headline: 'No unusual signs', guidance: 'Everything looks good. Keep taking care of yourself!' },
  minor_signs: { headline: 'Minor Signs', guidance: "Your biometrics show minor signs that your body may be under increased strain today. Pay attention to how you're feeling and take things at a comfortable pace." },
  major_signs: { headline: 'Major Signs', guidance: "Your biometrics show major signs that your body may be under significant strain today. Consider prioritizing rest and recovery, and listen to what your body needs." },
};

const RADAR_DRIVER_TEXT: Record<string, string> = {
  TEMP_ELEVATED: 'Your temperature is elevated.',
  RHR_ELEVATED: 'Your resting heart rate is elevated.',
  HRV_DEPRESSED: 'Your HRV is suppressed.',
  RR_ELEVATED: 'Your respiratory rate is elevated.',
  SLEEP_DISTURBED: 'Your sleep duration is reduced.',
  INACTIVITY_HIGH: 'Your activity level has dropped.',
};

function getRadarDriver(drivers: string[], radarLevel: string): string {
  if (radarLevel === 'no_signs') {
    return 'No unusual patterns detected in your data.';
  }
  
  if (drivers.length === 0) {
    // Fallback when level is minor/major but no single driver dominates
    return 'No single signal dominates.';
  }
  
  return RADAR_DRIVER_TEXT[drivers[0]] || drivers[0];
}

export async function getSymptomRadarInterpretation(
  input: SymptomRadarInterpretationInput
): Promise<SignalInterpretation> {
  const { radarScore, radarLevel, status, drivers } = input;
  const dataStatus = mapRadarStatus(status);
  
  if (dataStatus === 'collecting') {
    return {
      signalId: 'symptomRadar',
      score: null,
      bucket: null,
      dataStatus: 'collecting',
      primaryDriver: DRIVER_FALLBACKS.symptomRadar,
      headline: 'Collecting data',
      body: 'We need at least 8 nights of data for your symptom radar.',
      guidance: "Keep wearing your device — we're building your health picture.",
    };
  }
  
  const template = RADAR_TEMPLATES[radarLevel];
  
  const history = await loadHistory('symptomRadar');
  const relative = dataStatus === 'active'
    ? getScoreRelativeToBaseline('symptomRadar', radarScore, history)
    : 'typical';
  const relativeText = getRelativeText(relative);
  
  const driver = getRadarDriver(drivers, radarLevel);
  
  // Build body text based on level and drivers
  let body: string;
  if (radarLevel === 'no_signs') {
    body = `No unusual deviations detected${relativeText}.`;
  } else if (drivers.length > 0) {
    // List top 1-2 drivers for minor/major signs
    const driverLabels = drivers.slice(0, 2).map(d => 
      (RADAR_DRIVER_TEXT[d] || d).replace(/\.$/, '')
    );
    body = `Elevated: ${driverLabels.join(', ')}${relativeText}.`;
  } else {
    body = radarLevel === 'minor_signs' 
      ? `Some signals are slightly elevated${relativeText}.`
      : `Multiple signals are significantly elevated${relativeText}.`;
  }
  
  if (dataStatus === 'provisional') {
    body += ` ${PROVISIONAL_DISCLAIMER}`;
  }
  
  // Save to history if active (fire-and-forget)
  if (dataStatus === 'active') {
    saveTodayScore('symptomRadar', radarScore, radarLevel, dataStatus).catch(() => {});
  }
  
  return {
    signalId: 'symptomRadar',
    score: radarScore,
    bucket: radarLevel,
    dataStatus,
    relativeToBaseline: relative !== 'typical' ? relative : undefined,
    primaryDriver: driver,
    headline: template.headline,
    body,
    guidance: template.guidance,
  };
}

// ============================================================================
// FITNESS INTERPRETATION
// ============================================================================

interface FitnessInterpretationInput {
  fitnessScore: number;
  vo2MaxSmoothed: number;
  acsmPercentile: number;
  fitnessBand: 'Low' | 'Fair' | 'Good' | 'Excellent';
  status: 'collecting' | 'provisional' | 'stable' | 'frozen_due_to_gap';
}

const FITNESS_TEMPLATES: Record<string, { headline: string; guidance: string }> = {
  Low: { headline: 'Fitness needs attention', guidance: 'Every step forward counts. Building fitness is a journey, not a race.' },
  Fair: { headline: 'Building fitness', guidance: "You're making progress. Consistency is the secret — keep going!" },
  Good: { headline: 'Good fitness level', guidance: "You're doing wonderfully. Keep enjoying movement!" },
  Excellent: { headline: 'Excellent fitness', guidance: 'Amazing work! Your dedication shows. Keep it up!' },
};

export async function getFitnessInterpretation(
  input: FitnessInterpretationInput
): Promise<SignalInterpretation> {
  const { fitnessScore, vo2MaxSmoothed, acsmPercentile, fitnessBand, status } = input;
  const dataStatus = mapFitnessStatus(status);
  
  if (dataStatus === 'collecting') {
    return {
      signalId: 'fitness',
      score: null,
      bucket: null,
      dataStatus: 'collecting',
      primaryDriver: DRIVER_FALLBACKS.fitness,
      headline: 'Collecting data',
      body: 'We need more workout data to estimate your VO2max.',
      guidance: "Try some outdoor walks or runs — we'll use that to understand your fitness better.",
    };
  }
  
  const template = FITNESS_TEMPLATES[fitnessBand];
  
  const history = await loadHistory('fitness');
  const relative = dataStatus === 'active'
    ? getScoreRelativeToBaseline('fitness', fitnessScore, history)
    : 'typical';
  const relativeText = getRelativeText(relative);
  
  // Primary driver is VO2max (physiological)
  const driver = `Your estimated VO2max is ${vo2MaxSmoothed.toFixed(1)} mL/kg/min.`;
  
  // Body includes percentile context
  let body = `Your fitness is ${fitnessBand.toLowerCase()}${relativeText}. `;
  body += `This places you at the ${Math.round(acsmPercentile)}th percentile for your age and sex.`;
  
  if (dataStatus === 'provisional') {
    body += ` ${PROVISIONAL_DISCLAIMER}`;
  }
  
  // Calculate trend (this week vs monthly average)
  const trend = getTrendWeekVsMonth(history) ?? undefined;
  
  // Save to history if active (fire-and-forget)
  if (dataStatus === 'active') {
    saveTodayScore('fitness', fitnessScore, fitnessBand, dataStatus).catch(() => {});
  }
  
  return {
    signalId: 'fitness',
    score: fitnessScore,
    bucket: fitnessBand,
    dataStatus,
    relativeToBaseline: relative !== 'typical' ? relative : undefined,
    primaryDriver: driver,
    headline: template.headline,
    body,
    trend,
    guidance: template.guidance,
  };
}

// ============================================================================
// MAJESTIC AGE INTERPRETATION
// ============================================================================

export type MajesticAgeBucket = 'reversing' | 'slowing' | 'balanced' | 'elevated' | 'accelerated';

interface MajesticAgeInterpretationInput {
  majesticAge: number;
  chronoAge: number;
  delta: number;                // majesticAge - chronoAge
  pace: number;                 // raw pace value
  paceLabel: string;            // 'Normal', 'Slowing', 'Reversing', 'Elevated', 'Accelerated'
  isProvisional: boolean;
  bestContributor?: { label: string; ageImpactYears: number };
  worstContributor?: { label: string; ageImpactYears: number };
}

const MAJESTIC_AGE_TEMPLATES: Record<string, { headline: string; guidance: string }> = {
  Reversing: { 
    headline: 'Reversing Aging', 
    guidance: 'Excellent trajectory — your recent behaviors are supporting long-term health and resilience.' 
  },
  Slowing: { 
    headline: 'Slowing Aging', 
    guidance: "You're doing something right — your habits are making a real difference." 
  },
  Normal: { 
    headline: 'Balanced Pace', 
    guidance: "You're in a healthy rhythm. Consistency is serving you well." 
  },
  Elevated: { 
    headline: 'Elevated Pace', 
    guidance: "A little more focus on rest and recovery can make a big difference. You've got this." 
  },
  Accelerated: { 
    headline: 'Accelerated Pace', 
    guidance: 'Your body could use some extra care. Small changes in rest and recovery can help a lot.' 
  },
};

export async function getMajesticAgeInterpretation(
  input: MajesticAgeInterpretationInput
): Promise<SignalInterpretation> {
  const { 
    majesticAge, delta, pace, paceLabel, 
    isProvisional, bestContributor, worstContributor 
  } = input;
  
  const dataStatus: DataStatus = isProvisional ? 'provisional' : 'active';
  const template = MAJESTIC_AGE_TEMPLATES[paceLabel] || MAJESTIC_AGE_TEMPLATES.Normal;
  
  // Load history for trend calculation (stores PACE, not age)
  const history = await loadHistory('majesticAge');
  
  // Calculate trend (this month's pace vs last month's pace)
  const trend = getTrendPaceMonthOverMonth(history) ?? undefined;
  
  // Build primary driver from best contributor
  let primaryDriver = 'Your health behaviors are shaping your biological age.';
  if (bestContributor && bestContributor.ageImpactYears < 0) {
    primaryDriver = `Your strongest contributor is ${bestContributor.label} (${bestContributor.ageImpactYears.toFixed(1)}y).`;
  }
  
  // Build body text
  const direction = delta < 0 ? 'younger' : 'older';
  let body = `Based on your lifestyle, your biological age may be ${Math.abs(delta).toFixed(1)} years ${direction} than your chronological age. `;
  
  if (pace < -0.1) {
    body += `Your recent behaviors are actively slowing aging.`;
  } else if (pace > 0.1) {
    body += `Recent patterns suggest room for improvement.`;
  } else {
    body += `Your pace is stable and balanced.`;
  }
  
  if (isProvisional) {
    body += ` ${PROVISIONAL_DISCLAIMER}`;
  }
  
  // Build guidance from worst contributor
  let guidance = template.guidance;
  if (worstContributor && worstContributor.ageImpactYears > 0.5) {
    guidance = `Consider improving ${worstContributor.label} (+${worstContributor.ageImpactYears.toFixed(1)}y impact).`;
  }
  
  // Save PACE to history (not age!) for future trend comparisons
  if (dataStatus === 'active') {
    saveTodayScore('majesticAge', pace, paceLabel.toLowerCase(), dataStatus).catch(() => {});
    // Persist biological age for web sync history
    const today = new Date().toISOString().split('T')[0];
    MajesticAgeHistoryService.saveEntry({ date: today, age_years: majesticAge }).catch(() => {});
  }
  
  return {
    signalId: 'majesticAge',
    score: majesticAge,
    bucket: paceLabel.toLowerCase(),
    dataStatus,
    primaryDriver,
    headline: template.headline,
    body,
    trend,
    guidance,
  };
}

