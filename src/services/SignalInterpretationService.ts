/**
 * Signal Interpretation Service
 * 
 * Provides Oura-style per-signal interpretations for all 8 signals.
 * Each function returns a SignalInterpretation with headline, body, driver, and guidance.
 */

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
import { SLEEP_DURATION } from '../constants/sleepConstants';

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

const SLEEP_TEMPLATES: Record<SleepBucketKey, { headline: string; guidance: string }> = {
  poor: { headline: 'Sleep needs attention', guidance: 'Tonight, give yourself the gift of early rest. You deserve it.' },
  fair: { headline: 'Room for improvement', guidance: "Small tweaks can make a big difference. You're on the right track." },
  good: { headline: 'Solid sleep', guidance: 'Your sleep routine is mostly working — a few small adjustments could help you feel more refreshed.' },
  excellent: { headline: 'Excellent sleep', guidance: 'Beautifully done. Your body recovered wonderfully.' },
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

const SLEEP_DRIVER_TEXT: Record<string, { negative: string; positive: string }> = {
  duration: {
    negative: 'You slept less than your body needed.',
    positive: 'Your sleep duration was strong.',
  },
  efficiency: {
    negative: 'You spent more time awake in bed than usual.',
    positive: 'Your sleep efficiency was excellent.',
  },
  restfulness: {
    negative: 'Your sleep was more fragmented than usual.',
    positive: 'Your sleep was very restful.',
  },
  stageBalance: {
    negative: 'Your sleep stages were less balanced.',
    positive: 'Your sleep stages were well-balanced.',
  },
  timing: {
    negative: 'Your bedtime was later than your usual pattern.',
    positive: 'Your sleep timing was consistent.',
  },
  restoration: {
    negative: 'Your overnight recovery signals were weaker.',
    positive: 'Your overnight recovery was strong.',
  },
};

// Level 1: Secondary driver templates (copy/why/guidance)
const SLEEP_SUB_DRIVER_TEMPLATES: Record<string, { copy: string; why: string; guidance: string }> = {
  duration_under: {
    copy: "You didn't get as much sleep as your body needed last night.",
    why: "Sleep is the brain and body's primary window for repair. When sleep time is shortened, essential processes—such as immune regulation, metabolic balance, and memory consolidation—have less opportunity to complete.",
    guidance: "Gently prioritizing an earlier bedtime tonight can help your body regain the full benefits of sleep.",
  },
  duration_over: {
    copy: "You slept longer than your body typically needs.",
    why: "While sleep is restorative, oversleeping can sometimes leave you feeling groggy or indicate your body is working harder to recover from accumulated strain.",
    guidance: "Maintaining a consistent wake time may help regulate your sleep cycle.",
  },
  efficiency: {
    copy: "Your sleep was less efficient than usual, with more time spent awake during the night.",
    why: "Difficulty falling or staying asleep can make it harder for the brain to sustain deeper, more restorative sleep stages, even when time in bed is sufficient.",
    guidance: "A calm, consistent wind-down routine may help your nervous system ease more smoothly into sleep.",
  },
  restfulness: {
    copy: "Your sleep was more fragmented than usual, which may have reduced how restorative it felt.",
    why: "Brief awakenings interrupt sleep cycles and can limit the brain's ability to fully benefit from deep and REM sleep.",
    guidance: "Small adjustments to your sleep environment—such as reducing light, noise, or temperature—can support more continuous rest.",
  },
  stageBalance: {
    copy: "Your balance of deep and REM sleep was lower than usual last night.",
    why: "Deep sleep supports physical repair, while REM sleep plays an important role in emotional and cognitive recovery. When either is reduced, overall restoration can be affected.",
    guidance: "Protecting consistent sleep timing and minimizing late-evening disruptions may help these stages return naturally.",
  },
  timing: {
    copy: "Your sleep timing was later or more variable than usual.",
    why: "The brain's circadian rhythm benefits from regular timing. Shifts in bedtime can subtly reduce sleep quality, even if total sleep time feels adequate.",
    guidance: "A steady bedtime—even within a small window—can help reinforce your natural sleep rhythm.",
  },
  restoration: {
    copy: "Your overnight recovery signals were slightly weaker than usual.",
    why: "Heart rate and heart-rate variability during sleep reflect how fully the nervous system settles into recovery. When this process is delayed, the body may not fully recharge overnight.",
    guidance: "Allowing yourself more time to unwind in the evening and easing late stimulation may help support deeper recovery.",
  },
};

/**
 * Get sleep secondary driver (Level 1) - looks up template by driverKey
 * Special case: Duration has two templates (undersleep vs oversleep)
 */
function getSleepSubDriver(
  driverKey: string,
  rawData?: SleepInterpretationInput['rawData']
): { copy: string; why: string; guidance: string } | null {
  // Special case: Duration has two templates
  if (driverKey === 'duration') {
    if (rawData?.totalSleepMinutes) {
      const isOversleep = rawData.totalSleepMinutes > SLEEP_DURATION.TARGET_MINUTES;
      return isOversleep
        ? SLEEP_SUB_DRIVER_TEMPLATES.duration_over
        : SLEEP_SUB_DRIVER_TEMPLATES.duration_under;
    }
    // Fallback: assume undersleep (more common) if data missing
    return SLEEP_SUB_DRIVER_TEMPLATES.duration_under;
  }
  return SLEEP_SUB_DRIVER_TEMPLATES[driverKey] ?? null;
}

/**
 * Get sleep deeper breakdown (Level 2) - generates metric-specific text with values
 */
function getSleepDeeperBreakdown(
  driverKey: string,
  rawData?: SleepInterpretationInput['rawData']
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
      return {
        metric: `You slept ${sleepHours}h ${sleepMins}m — about ${diffStr} ${direction} than the recommended 7h 45m.`,
      };
    }

    case 'efficiency': {
      if (rawData.efficiencyPercent === undefined) return null;
      const awakePercent = Math.round(100 - rawData.efficiencyPercent);
      return {
        metric: `Your sleep efficiency was ${Math.round(rawData.efficiencyPercent)}% — meaning about ${awakePercent}% of your time in bed was spent awake.`,
      };
    }

    case 'restfulness': {
      if (rawData.awakenings === undefined || rawData.awakenings === 0) return null;
      return {
        metric: `You had ${rawData.awakenings} awakenings during the night — more fragmentation than typical for restorative sleep.`,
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
          return {
            metric: `Deep sleep was ${deep}% of your night — below the typical 13-23% range for restorative sleep.`,
          };
        } else {
          return {
            metric: `Deep sleep was ${deep}% of your night — above the typical 13-23% range.`,
            context: "Unusually high deep sleep can sometimes indicate the body is working harder to recover.",
          };
        }
      } else if (rem !== undefined) {
        const direction = rem < REM_TARGET ? 'below' : 'above';
        if (direction === 'below') {
          return {
            metric: `REM sleep was ${rem}% of your night — below the typical 20-25% range for cognitive restoration.`,
          };
        } else {
          return {
            metric: `REM sleep was ${rem}% of your night — above the typical 20-25% range.`,
            context: "Elevated REM can sometimes reflect increased emotional processing or recovery needs.",
          };
        }
      }
      return null;
    }

    case 'timing': {
      if (!rawData.bedtimeFormatted || rawData.bedtimeFormatted === 'N/A') return null;
      return {
        metric: `Your bedtime was ${rawData.bedtimeFormatted} — later than optimal for restorative sleep.`,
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
        return {
          metric: `Heart rate variability was ${hrv.toFixed(1)} ms — lower than your baseline of ~${Math.round(hrvBase)} ms.`,
          context: "This suggests your nervous system may not have fully shifted into rest mode during sleep.",
        };
      } else if (hrBase && hr) {
        return {
          metric: `Your lowest sleeping heart rate was ${hr.toFixed(1)} bpm — higher than your baseline of ~${Math.round(hrBase)} bpm.`,
          context: "This can happen when the body is still processing stress or physical load.",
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
  score?: number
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
  
  // Get driver text
  let driver: string;
  if (isMinor) {
    const driverName = maxKey.charAt(0).toUpperCase() + maxKey.slice(1);
    driver = `${driverName} led slightly, but all factors were near baseline.`;
  } else if (isPositive) {
    driver = SLEEP_DRIVER_TEXT[maxKey]?.positive || DRIVER_FALLBACKS.sleep;
  } else {
    driver = SLEEP_DRIVER_TEXT[maxKey]?.negative || DRIVER_FALLBACKS.sleep;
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
  
  const history = await loadHistory('sleep');
  const relative = getScoreRelativeToBaseline('sleep', score, history);
  const relativeText = getRelativeText(relative);
  
  // Get driver with weighted contributions
  const { driver, driverKey, isMinor } = getSleepDriver(components, score);
  
  // Apply contradiction softening for borderline range (60-79) with negative driver
  let finalDriver = driver;
  const isBorderlineRange = score >= 60 && score < 80;
  
  // Check if driver component is below neutral
  const NEUTRAL = 75;
  const componentScore = components[driverKey as keyof SleepScoreComponents];
  const driverIsNegative = typeof componentScore === 'number' && componentScore < NEUTRAL;
  
  if (isBorderlineRange && driverIsNegative && !isMinor) {
    const driverName = driverKey.charAt(0).toUpperCase() + driverKey.slice(1);
    finalDriver = `${driverName} was slightly lower, but overall you slept well.`;
  }
  
  // Build body text using rawData if available
  let body: string;
  if (rawData?.totalSleepMinutes) {
    if (rawData.efficiencyPercent !== undefined && rawData.efficiencyPercent > 0 && isFinite(rawData.efficiencyPercent)) {
      body = `You slept ${formatHoursMinutes(rawData.totalSleepMinutes)} with ${Math.round(rawData.efficiencyPercent)}% efficiency${relativeText}.`;
    } else {
      body = `You slept ${formatHoursMinutes(rawData.totalSleepMinutes)}${relativeText}.`;
    }
  } else {
    body = `Your sleep was ${bucket}${relativeText}.`;
  }
  
  // Calculate trend (today vs previous 7 days)
  const trend = getTrendVsRecentWeek(score, history) ?? undefined;
  
  // Get secondary driver and deeper breakdown when component is negative
  let secondaryDriver: SignalInterpretation['secondaryDriver'] = undefined;
  let deeperBreakdown: SignalInterpretation['deeperBreakdown'] = undefined;
  
  if (!isMinor && driverIsNegative) {
    secondaryDriver = getSleepSubDriver(driverKey, rawData) ?? undefined;
    deeperBreakdown = getSleepDeeperBreakdown(driverKey, rawData) ?? undefined;
  }
  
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
    headline: template.headline,
    body,
    trend,
    guidance: template.guidance,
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
    body = `Your physical effort is ${band.replace('_', ' ')}${relativeText}. Based on ${sourceText}.`;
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
    body: `Your 7-day load is ${loadRatio.toFixed(2)}x your 28-day average${relativeText}.`,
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
    const driverLabels = drivers.slice(0, 2).map(d => RADAR_DRIVER_TEXT[d] || d);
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

