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
} from './SignalHistoryService';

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
  1: { headline: 'Full recovery needed', guidance: 'Rest and hydrate — your body needs a break.' },
  2: { headline: 'Take it very easy', guidance: 'Skip intense training today.' },
  3: { headline: 'Go easy today', guidance: 'Focus on light movement only.' },
  4: { headline: 'Pace yourself', guidance: 'Listen to your body and recover.' },
  5: { headline: 'Building back up', guidance: 'Moderate effort OK — stay mindful.' },
  6: { headline: "You're balanced", guidance: 'Listen to your body.' },
  7: { headline: 'Good to go', guidance: 'Maintain your routine.' },
  8: { headline: 'Prime condition', guidance: 'Push a bit today if you want.' },
  9: { headline: 'Peak zone', guidance: 'Go crush your goals.' },
};

function clamp(x: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, x));
}

/**
 * Get readiness primary driver
 */
function getReadinessDriver(components: ReadinessComponents, data?: ReadinessData): string {
  // Priority 1: Temperature penalty
  if (components.tempPenalty > 0) {
    return 'Your body temperature is elevated.';
  }
  
  // Priority 2: Acute activity penalty
  if (components.acuteActivity < 0) {
    return "Yesterday's high activity may still be affecting recovery.";
  }
  
  // Priority 3: Recalculate individual scores if data available
  if (data && hasValidReadinessBaselines(data)) {
    const u = (data.RHR_min - data.RHR_min_base) / (0.08 * data.RHR_min_base);
    const RHR_score = clamp(80 - 40 * Math.tanh(u), 0, 100);
    
    const z = Math.log(data.RMSSD / data.RMSSD_base);
    const HRV_score = clamp(80 + 40 * Math.tanh(z / 0.25), 0, 100);
    
    const scores = {
      rhr: RHR_score,
      hrv: HRV_score,
      sleepBalance: components.sleepBalance,
      activityBalance: components.activityBalance,
    };
    
    const minEntry = Object.entries(scores).reduce((min, [key, val]) => 
      val < min[1] ? [key, val] : min
    );
    
    switch (minEntry[0]) {
      case 'rhr':
        return 'Your resting heart rate is elevated.';
      case 'hrv':
        return 'Your heart rate variability is lower than usual.';
      case 'sleepBalance':
        return "Recent sleep hasn't fully replenished your reserves.";
      case 'activityBalance':
        return 'Your recent activity load is out of balance.';
    }
  }
  
  return DRIVER_FALLBACKS.readiness;
}

export async function getReadinessInterpretation(
  input: ReadinessInterpretationInput
): Promise<SignalInterpretation> {
  try {
    const { score, components, data } = input;
    const bucket = getReadinessBucket(score);
    const template = READINESS_TEMPLATES[bucket];
    
    // Get baseline comparison (with fallback)
    let relative: RelativePosition = 'typical';
    let relativeText = '';
    try {
      const history = await loadHistory('readiness');
      relative = getScoreRelativeToBaseline('readiness', score, history);
      relativeText = getRelativeText(relative);
    } catch (e) {
      console.warn('[Interpretation] Failed to load readiness history:', e);
    }
    
    const driver = getReadinessDriver(components, data);
    
    // Save to history (fire-and-forget)
    saveTodayScore('readiness', score, String(bucket), 'active').catch(() => {});
    
    return {
      signalId: 'readiness',
      score,
      bucket: String(bucket),
      dataStatus: 'active',
      relativeToBaseline: relative,
      primaryDriver: driver,
      headline: template.headline,
      body: `Your readiness is ${bucket <= 4 ? 'low' : bucket <= 6 ? 'moderate' : 'high'} today${relativeText}.`,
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
      guidance: 'Please try again later.',
    };
  }
}

// ============================================================================
// SLEEP INTERPRETATION
// ============================================================================

interface SleepInterpretationInput {
  score: number;
  components: SleepScoreComponents;
}

type SleepBucketKey = 'poor' | 'fair' | 'good' | 'excellent';

function getSleepBucket(score: number): SleepBucketKey {
  if (score < 40) return 'poor';
  if (score < 60) return 'fair';
  if (score < 80) return 'good';
  return 'excellent';
}

const SLEEP_TEMPLATES: Record<SleepBucketKey, { headline: string; guidance: string }> = {
  poor: { headline: 'Sleep needs attention', guidance: 'Prioritize rest tonight.' },
  fair: { headline: 'Room for improvement', guidance: 'Small adjustments can help.' },
  good: { headline: 'Solid sleep', guidance: 'Keep up your sleep habits.' },
  excellent: { headline: 'Excellent sleep', guidance: 'Great recovery — well done.' },
};

const SLEEP_DRIVER_PRIORITY = ['duration', 'efficiency', 'restfulness', 'timing', 'restoration', 'stageBalance'] as const;

const SLEEP_DRIVER_TEXT: Record<string, string> = {
  duration: 'You slept less than your body needed.',
  efficiency: 'You spent more time awake in bed than usual.',
  restfulness: 'Your sleep was more fragmented than usual.',
  stageBalance: 'Your sleep stages were less balanced.',
  timing: 'Your bedtime was later than your usual pattern.',
  restoration: 'Your overnight recovery signals were weaker.',
};

function getSleepDriver(components: SleepScoreComponents): string {
  const scores: Record<string, number> = {
    duration: components.duration,
    efficiency: components.efficiency,
    restfulness: components.restfulness,
    stageBalance: components.stageBalance,
    timing: components.timing,
    restoration: components.restoration,
  };
  
  const minValue = Math.min(...Object.values(scores));
  const tiedComponents = Object.entries(scores).filter(([_, val]) => val === minValue);
  
  // Tie-breaker: use priority order
  if (tiedComponents.length === 1) {
    return SLEEP_DRIVER_TEXT[tiedComponents[0][0]] || DRIVER_FALLBACKS.sleep;
  }
  
  const driver = SLEEP_DRIVER_PRIORITY.find(key => 
    tiedComponents.some(([k]) => k === key)
  );
  
  return driver ? SLEEP_DRIVER_TEXT[driver] : DRIVER_FALLBACKS.sleep;
}

export async function getSleepInterpretation(
  input: SleepInterpretationInput
): Promise<SignalInterpretation> {
  const { score, components } = input;
  const bucket = getSleepBucket(score);
  const template = SLEEP_TEMPLATES[bucket];
  
  const history = await loadHistory('sleep');
  const relative = getScoreRelativeToBaseline('sleep', score, history);
  const relativeText = getRelativeText(relative);
  
  const driver = getSleepDriver(components);
  
  // Save to history (fire-and-forget)
  saveTodayScore('sleep', score, bucket, 'active').catch(() => {});
  
  return {
    signalId: 'sleep',
    score,
    bucket,
    dataStatus: 'active',
    relativeToBaseline: relative,
    primaryDriver: driver,
    headline: template.headline,
    body: `Your sleep was ${bucket}${relativeText}.`,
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
  Restored: { headline: 'Fully restored', guidance: 'Your nervous system is well-recovered.' },
  Relaxed: { headline: 'Relaxed state', guidance: 'Stress levels are manageable.' },
  Engaged: { headline: 'Engaged / Active', guidance: 'Some stress detected — normal for active periods.' },
  Stressed: { headline: 'Elevated stress', guidance: 'Stress is high. Consider recovery breaks.' },
};

function getStressDriver(rawBreakdown?: { h: number; v: number; tC: number }): string {
  if (!rawBreakdown) return DRIVER_FALLBACKS.stress;
  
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
  
  switch (maxEntry[0]) {
    case 'hrv':
      return 'Your HRV is suppressed, indicating autonomic load.';
    case 'hr':
      return 'Your heart rate is elevated above your baseline.';
    case 'temp':
      return 'Your body temperature is slightly elevated.';
    default:
      return DRIVER_FALLBACKS.stress;
  }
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
      guidance: 'Wear your device consistently for accurate readings.',
    };
  }
  
  const template = band ? STRESS_TEMPLATES[band] : STRESS_TEMPLATES.Relaxed;
  
  const history = await loadHistory('stress');
  const relative = score !== null 
    ? getScoreRelativeToBaseline('stress', score, history)
    : 'typical';
  const relativeText = getRelativeText(relative);
  
  const driver = getStressDriver(rawBreakdown);
  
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
    primaryDriver: driver,
    headline: template.headline,
    body: `Your stress level is ${band?.toLowerCase() || 'moderate'}${relativeText}.`,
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
}

const EFFORT_TEMPLATES: Record<string, { headline: string; guidance: string }> = {
  low: { headline: 'Light day', guidance: 'Your body is getting a rest day.' },
  light: { headline: 'Below your usual effort', guidance: 'Lighter than your usual output.' },
  moderate: { headline: 'Right on track', guidance: 'Consistent with your baseline.' },
  high: { headline: 'High effort day', guidance: 'You pushed harder than usual today.' },
  very_high: { headline: 'Very high effort', guidance: 'Big effort — ensure adequate recovery.' },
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
  const { todayPctOfBaseline, band, status, source } = input;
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
      guidance: 'Keep moving — your baseline will be ready soon.',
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
  
  let body = `Your physical effort is ${band.replace('_', ' ')}${relativeText}.`;
  body += ` Based on ${sourceText}.`;
  
  if (dataStatus === 'provisional') {
    body += ` ${PROVISIONAL_DISCLAIMER}`;
  }
  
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
  under: { headline: 'Training load is low', guidance: 'Consider increasing activity to maintain fitness.' },
  optimal: { headline: 'Training load is balanced', guidance: 'Maintain current approach.' },
  overreaching: { headline: 'Training load is elevated', guidance: 'Monitor recovery closely.' },
  extreme: { headline: 'Training load is very high', guidance: 'Reduce intensity and focus on recovery.' },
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
  Stable: { headline: 'Your signals are steady', guidance: 'Keep routines consistent.' },
  Watchlist: { headline: 'Some variability detected', guidance: 'Focus on sleep timing and recovery.' },
  Variable: { headline: 'Signals are more variable', guidance: 'Your patterns have been inconsistent. Prioritize routine.' },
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
      guidance: 'Keep wearing your device consistently.',
    };
  }
  
  const template = STABILITY_TEMPLATES[components.stabilityBand];
  
  const history = await loadHistory('stability');
  const relative = dataStatus === 'active'
    ? getScoreRelativeToBaseline('stability', components.stabilityScore, history)
    : 'typical';
  const relativeText = getRelativeText(relative);
  
  const driver = getStabilityDriver(components.instabilityScores);
  
  let body = `Your stability score is ${components.stabilityScore}${relativeText}.`;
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
  no_signs: { headline: 'No unusual signs', guidance: 'Your vital signs look normal.' },
  minor_signs: { headline: 'Some strain detected', guidance: 'Monitor how you feel over the next few days.' },
  major_signs: { headline: 'Significant strain', guidance: 'Consider taking it easy and monitoring symptoms.' },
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
  if (drivers.length === 0) {
    if (radarLevel === 'no_signs') {
      return 'No unusual patterns detected in your data.';
    }
    return 'Signals inconclusive — patterns detected but specific drivers unclear.';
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
      guidance: 'Keep wearing your device consistently.',
    };
  }
  
  const template = RADAR_TEMPLATES[radarLevel];
  
  const history = await loadHistory('symptomRadar');
  const relative = dataStatus === 'active'
    ? getScoreRelativeToBaseline('symptomRadar', radarScore, history)
    : 'typical';
  const relativeText = getRelativeText(relative);
  
  const driver = getRadarDriver(drivers, radarLevel);
  
  let body = `Your symptom radar shows ${radarLevel.replace(/_/g, ' ')}${relativeText}.`;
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
  Low: { headline: 'Fitness needs attention', guidance: 'Building aerobic base will help.' },
  Fair: { headline: 'Building fitness', guidance: 'Keep consistent — progress takes time.' },
  Good: { headline: 'Good fitness level', guidance: "You're doing well — stay active." },
  Excellent: { headline: 'Excellent fitness', guidance: 'Great work — maintain your routine.' },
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
      guidance: 'Complete some outdoor walks or runs with GPS.',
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
    guidance: template.guidance,
  };
}

