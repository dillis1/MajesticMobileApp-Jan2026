/**
 * Healthspan v1.2 Main Service
 * 
 * Computes Majestic Age (biological age) and Pace of Aging using
 * 9 health contributors with SEM adjustment.
 */

import {
  ContributorId,
  ContributorDomain,
  ContributorResult,
  HealthspanInputs,
  HealthspanAgeResult,
  PaceOfAgingResult,
  DataWindow,
} from '../../types/healthspanV1_2';
import { clamp } from './utils';
import { semAdjustLnHr } from './semAdjust';
import { DEFAULT_SEM_CONFIG } from './semDefault';
import { HazardCurveResult } from './hazardCurves';
import * as curves from './hazardCurves';

// ============================================================================
// CONTRIBUTOR METADATA
// ============================================================================

interface ContributorMeta {
  id: ContributorId;
  label: string;
  domain: ContributorDomain;
}

const CONTRIBUTORS: ContributorMeta[] = [
  { id: "sleep_duration", label: "Sleep duration", domain: "Sleep Health" },
  { id: "sleep_consistency", label: "Sleep consistency", domain: "Sleep Health" },
  { id: "steps", label: "Daily steps", domain: "Physical Activity" },
  { id: "hrz_1_3", label: "Zone 1–3 time", domain: "Physical Activity" },
  { id: "hrz_4_5", label: "Zone 4–5 time", domain: "Physical Activity" },
  { id: "strength", label: "Strength training", domain: "Physical Activity" },
  { id: "vo2max", label: "VO₂ max", domain: "Fitness" },
  { id: "rhr", label: "Resting heart rate", domain: "Fitness" },
  { id: "lbm", label: "Lean body mass", domain: "Fitness" },
];

// ============================================================================
// WINDOW VALUE EXTRACTION
// ============================================================================

interface WindowValues {
  sleepHours?: number;
  sleepConsistencyPct?: number;
  stepsPerDay?: number;
  hrz1to3MinPerWeek?: number;   // Combined Z1+Z2+Z3, for backward compat
  hrz1MinPerWeek?: number;      // Zone 1 only (light activity)
  hrz2to3MinPerWeek?: number;   // Zone 2-3 only (moderate aerobic)
  hrz4to5MinPerWeek?: number;
  strengthMinPerWeek?: number;
  vo2Max?: number;
  rhrBpm?: number;
  lbmPct?: number;
}

/**
 * Extract input values for the specified window (30d or 180d).
 */
function getWindowValues(inputs: HealthspanInputs, window: DataWindow): WindowValues {
  if (window === '30d') {
    return {
      sleepHours: inputs.sleepHours_30d,
      sleepConsistencyPct: inputs.sleepConsistencyPct_30d,
      stepsPerDay: inputs.stepsPerDay_30d,
      hrz1MinPerWeek: inputs.hrz1MinPerWeek_30d,
      hrz2to3MinPerWeek: inputs.hrz2to3MinPerWeek_30d,
      // Backward compat: use existing combined field if present, else sum split fields
      // Note: 0 is valid - don't use || undefined
      hrz1to3MinPerWeek: inputs.hrz1to3MinPerWeek_30d ??
        (inputs.hrz1MinPerWeek_30d != null || inputs.hrz2to3MinPerWeek_30d != null
          ? (inputs.hrz1MinPerWeek_30d ?? 0) + (inputs.hrz2to3MinPerWeek_30d ?? 0)
          : undefined),
      hrz4to5MinPerWeek: inputs.hrz4to5MinPerWeek_30d,
      strengthMinPerWeek: inputs.strengthMinPerWeek_30d,
      vo2Max: inputs.vo2Max_30d,
      rhrBpm: inputs.rhrBpm_30d,
      lbmPct: inputs.lbmPct_30d,
    };
  }

  // 180d window
  return {
    sleepHours: inputs.sleepHours_180d,
    sleepConsistencyPct: inputs.sleepConsistencyPct_180d,
    stepsPerDay: inputs.stepsPerDay_180d,
    hrz1MinPerWeek: inputs.hrz1MinPerWeek_180d,
    hrz2to3MinPerWeek: inputs.hrz2to3MinPerWeek_180d,
    // Backward compat: use existing combined field if present, else sum split fields
    hrz1to3MinPerWeek: inputs.hrz1to3MinPerWeek_180d ??
      (inputs.hrz1MinPerWeek_180d != null || inputs.hrz2to3MinPerWeek_180d != null
        ? (inputs.hrz1MinPerWeek_180d ?? 0) + (inputs.hrz2to3MinPerWeek_180d ?? 0)
        : undefined),
    hrz4to5MinPerWeek: inputs.hrz4to5MinPerWeek_180d,
    strengthMinPerWeek: inputs.strengthMinPerWeek_180d,
    vo2Max: inputs.vo2Max_180d,
    rhrBpm: inputs.rhrBpm_180d,
    lbmPct: inputs.lbmPct_180d,
  };
}

// ============================================================================
// RAW CONTRIBUTOR COMPUTATION
// ============================================================================

/**
 * Compute raw hazard curve results for all 9 contributors.
 */
function computeRawContributors(
  inputs: HealthspanInputs,
  window: DataWindow
): ContributorResult[] {
  const v = getWindowValues(inputs, window);
  const age = inputs.chronoAgeYears;
  const sex = inputs.sex;

  // For hrz_1_3: use split fields if available, otherwise use combined field (backward compat)
  // If split fields exist, use hrHrzCombined with both; if only combined, delegate via hrHrz1to3
  const hasZ1 = v.hrz1MinPerWeek != null;
  const hasZ23 = v.hrz2to3MinPerWeek != null;
  const hrzResult = (hasZ1 || hasZ23)
    ? curves.hrHrzCombined(v.hrz1MinPerWeek, v.hrz2to3MinPerWeek)
    : curves.hrHrz1to3(v.hrz1to3MinPerWeek);

  // Call each hazard curve with appropriate parameters
  const curveResults: HazardCurveResult[] = [
    curves.hrSleepDuration(v.sleepHours),
    curves.hrSleepConsistency(v.sleepConsistencyPct),
    curves.hrSteps(v.stepsPerDay, age),
    hrzResult,
    curves.hrHrz4to5(v.hrz4to5MinPerWeek),
    curves.hrStrength(v.strengthMinPerWeek),
    curves.hrVo2(v.vo2Max, age, sex),
    curves.hrRhr(v.rhrBpm, sex),
    curves.hrLbm(v.lbmPct, age, sex),
  ];

  // Map to ContributorResult with initialized ageImpactYears = 0
  return CONTRIBUTORS.map((contrib, i) => ({
    id: contrib.id,
    domain: contrib.domain,
    label: contrib.label,
    hr: curveResults[i].hr,
    lnHr: Math.log(curveResults[i].hr),
    lnHrAdj: 0,           // Set later by applySemAndAgeImpact
    ageImpactYears: 0,    // Default 0; overwritten only if included
    valueText: curveResults[i].valueText,
    referentText: curveResults[i].referentText,
    note: curveResults[i].note,
    included: curveResults[i].included,
    displayComponents: curveResults[i].displayComponents,  // Copy for split display
  }));
}

// ============================================================================
// SEM ADJUSTMENT AND AGE IMPACT
// ============================================================================

/**
 * Apply SEM adjustment and compute age impact for each contributor.
 * Modifies contributors in place.
 */
function applySemAndAgeImpact(contributors: ContributorResult[]): void {
  const included = contributors.filter(c => c.included);
  const lnHrVec = included.map(c => c.lnHr);

  // Only apply SEM if all 9 contributors present (matrix is 9×9)
  // Otherwise, use unadjusted ln(HR) values
  const lnHrAdjVec = included.length === 9
    ? semAdjustLnHr(lnHrVec, DEFAULT_SEM_CONFIG)
    : lnHrVec;

  // Update included contributors with adjusted values
  included.forEach((c, i) => {
    c.lnHrAdj = lnHrAdjVec[i];
    // Age impact: 10 years per unit ln(HR)
    // ln(HR) = 0.1 → +1 year biological age
    c.ageImpactYears = 10 * c.lnHrAdj;
  });

  // Excluded contributors already have ageImpactYears = 0 from initialization
}

/**
 * Scale displayComponents to match SEM-adjusted ageImpactYears.
 *
 * After SEM adjustment, the contributor's ageImpactYears changes but displayComponents
 * still have pre-SEM values. This function proportionally scales them to match.
 */
function scaleDisplayComponents(contributors: ContributorResult[]): void {
  for (const c of contributors) {
    if (c.displayComponents?.length) {
      // Sum of raw displayComponents (pre-SEM)
      const rawTotal = c.displayComponents.reduce((sum, dc) => sum + dc.ageImpactYears, 0);

      // Scale to match SEM-adjusted total
      if (Math.abs(rawTotal) > 0.001) {
        const scale = c.ageImpactYears / rawTotal;
        c.displayComponents.forEach(dc => {
          dc.ageImpactYears *= scale;
        });
      }
    }
  }
}

/** Maximum exercise benefit: -5 years combined */
const EXERCISE_CAP_YEARS = -5;

/**
 * Apply global cap on exercise benefits (hrz_1_3 + hrz_4_5).
 * If combined benefit exceeds cap, scale both contributors proportionally.
 * Also scales displayComponents to maintain consistency.
 */
function applyExerciseCap(contributors: ContributorResult[]): void {
  const hrz13 = contributors.find(c => c.id === 'hrz_1_3');
  const hrz45 = contributors.find(c => c.id === 'hrz_4_5');

  if (!hrz13?.included && !hrz45?.included) return;

  const combined = (hrz13?.ageImpactYears ?? 0) + (hrz45?.ageImpactYears ?? 0);

  // Only apply cap if combined benefit exceeds the limit (more negative than cap)
  if (combined >= EXERCISE_CAP_YEARS) return;

  // Scale factor to bring combined to cap
  const scale = EXERCISE_CAP_YEARS / combined;

  // Apply scale to both contributors
  if (hrz13?.included) {
    hrz13.ageImpactYears *= scale;
    hrz13.lnHrAdj *= scale;
    // Also scale displayComponents
    hrz13.displayComponents?.forEach(dc => {
      dc.ageImpactYears *= scale;
    });
    hrz13.note = (hrz13.note ? hrz13.note + ' ' : '') + 'Capped with other exercise.';
  }

  if (hrz45?.included) {
    hrz45.ageImpactYears *= scale;
    hrz45.lnHrAdj *= scale;
    hrz45.note = (hrz45.note ? hrz45.note + ' ' : '') + 'Capped with other exercise.';
  }
}

// ============================================================================
// MAJESTIC AGE CALCULATION
// ============================================================================

/**
 * Compute Majestic Age (biological age) for a given time window.
 */
export function computeMajesticAge(
  inputs: HealthspanInputs,
  window: DataWindow,
  estimatedZones?: boolean
): HealthspanAgeResult {
  const contributors = computeRawContributors(inputs, window);

  // Apply adjustments in order:
  // 1. SEM adjustment to ageImpactYears
  applySemAndAgeImpact(contributors);
  // 2. Scale displayComponents to match SEM-adjusted values
  scaleDisplayComponents(contributors);
  // 3. Apply global exercise cap (scales both ageImpactYears and displayComponents if needed)
  applyExerciseCap(contributors);

  const omitted = contributors
    .filter(c => !c.included)
    .map(c => ({ id: c.id, reason: "Missing input" }));

  const chrono = inputs.chronoAgeYears;
  const delta = contributors.reduce((sum, c) => sum + c.ageImpactYears, 0);
  const ageYears = chrono + delta;

  return {
    ageYears,
    chronoAgeYears: chrono,
    deltaYears: ageYears - chrono,
    window,
    contributors,
    includedCount: contributors.filter(c => c.included).length,
    omitted,
    estimatedZones,
  };
}

// ============================================================================
// PACE OF AGING CALCULATION
// ============================================================================

const PACE_STABILIZATION_DEV = {
  enabled: __DEV__,
  missingnessGate: true,
  residualClamp: {
    enabled: true,
    maxAbsYears: 0.2,
  },
  movementLimits: {
    enabled: true,
    sleepHoursMaxDelta: 0.75,
    stepsPerDayMaxDelta: 5000,
    strengthMinPerWeekMaxDelta: 15,
    vo2MaxDelta: 2,
    rhrBpmDelta: 4,
    hrzMinutesPerWeekMaxDelta: 60,
  },
  logClamps: true,
};

function applyMissingnessGate(
  inputs: HealthspanInputs
): { gatedInputs: HealthspanInputs; gatedContributors: ContributorId[] } {
  const values180 = getWindowValues(inputs, '180d');
  const values30 = getWindowValues(inputs, '30d');
  const gatedInputs: HealthspanInputs = { ...inputs };
  const gatedContributors: ContributorId[] = [];

  CONTRIBUTORS.forEach((c) => {
    const key = mapContributorToValueKey(c.id);
    const has180 = (values180 as any)[key] != null;
    const has30 = (values30 as any)[key] != null;
    if (has30 && !has180) {
      gatedContributors.push(c.id);
      switch (c.id) {
        case 'sleep_duration':
          gatedInputs.sleepHours_30d = gatedInputs.sleepHours_180d;
          break;
        case 'sleep_consistency':
          gatedInputs.sleepConsistencyPct_30d = gatedInputs.sleepConsistencyPct_180d;
          break;
        case 'steps':
          gatedInputs.stepsPerDay_30d = gatedInputs.stepsPerDay_180d;
          break;
        case 'hrz_1_3':
          gatedInputs.hrz1MinPerWeek_30d = gatedInputs.hrz1MinPerWeek_180d;
          gatedInputs.hrz2to3MinPerWeek_30d = gatedInputs.hrz2to3MinPerWeek_180d;
          gatedInputs.hrz1to3MinPerWeek_30d = gatedInputs.hrz1to3MinPerWeek_180d;
          break;
        case 'hrz_4_5':
          gatedInputs.hrz4to5MinPerWeek_30d = gatedInputs.hrz4to5MinPerWeek_180d;
          break;
        case 'strength':
          gatedInputs.strengthMinPerWeek_30d = gatedInputs.strengthMinPerWeek_180d;
          break;
        case 'vo2max':
          gatedInputs.vo2Max_30d = gatedInputs.vo2Max_180d;
          break;
        case 'rhr':
          gatedInputs.rhrBpm_30d = gatedInputs.rhrBpm_180d;
          break;
        case 'lbm':
          gatedInputs.lbmPct_30d = gatedInputs.lbmPct_180d;
          break;
        default:
          break;
      }
    }
  });

  return { gatedInputs, gatedContributors };
}

function computeSumSingleSwapDeltas(
  baseInputs180: HealthspanInputs,
  swapInputs30: HealthspanInputs,
  baseAgeYears: number
): number {
  const values30 = getWindowValues(swapInputs30, '30d');
  const baseInputs = { ...baseInputs180 };

  const applySwap = (id: ContributorId): HealthspanInputs => {
    const next = { ...baseInputs };
    switch (id) {
      case 'sleep_duration':
        next.sleepHours_180d = values30.sleepHours ?? next.sleepHours_180d;
        break;
      case 'sleep_consistency':
        next.sleepConsistencyPct_180d = values30.sleepConsistencyPct ?? next.sleepConsistencyPct_180d;
        break;
      case 'steps':
        next.stepsPerDay_180d = values30.stepsPerDay ?? next.stepsPerDay_180d;
        break;
      case 'hrz_1_3':
        next.hrz1MinPerWeek_180d = values30.hrz1MinPerWeek ?? next.hrz1MinPerWeek_180d;
        next.hrz2to3MinPerWeek_180d = values30.hrz2to3MinPerWeek ?? next.hrz2to3MinPerWeek_180d;
        next.hrz1to3MinPerWeek_180d = values30.hrz1to3MinPerWeek ?? next.hrz1to3MinPerWeek_180d;
        break;
      case 'hrz_4_5':
        next.hrz4to5MinPerWeek_180d = values30.hrz4to5MinPerWeek ?? next.hrz4to5MinPerWeek_180d;
        break;
      case 'strength':
        next.strengthMinPerWeek_180d = values30.strengthMinPerWeek ?? next.strengthMinPerWeek_180d;
        break;
      case 'vo2max':
        next.vo2Max_180d = values30.vo2Max ?? next.vo2Max_180d;
        break;
      case 'rhr':
        next.rhrBpm_180d = values30.rhrBpm ?? next.rhrBpm_180d;
        break;
      case 'lbm':
        next.lbmPct_180d = values30.lbmPct ?? next.lbmPct_180d;
        break;
      default:
        break;
    }
    return next;
  };

  return CONTRIBUTORS.reduce((sum, c) => {
    const swapped = applySwap(c.id);
    const result = computeMajesticAge(swapped, '180d');
    return sum + (result.ageYears - baseAgeYears);
  }, 0);
}

function applyMovementLimits(
  inputs: HealthspanInputs
): { limitedInputs: HealthspanInputs; clamps: Array<{ id: ContributorId; before: number; after: number }> } {
  const limits = PACE_STABILIZATION_DEV.movementLimits;
  const limitedInputs: HealthspanInputs = { ...inputs };
  const clamps: Array<{ id: ContributorId; before: number; after: number }> = [];

  const clampDelta = (base: number | undefined, value: number | undefined, maxDelta: number): number | undefined => {
    if (base == null || value == null) return value;
    const next = base + clamp(value - base, -maxDelta, maxDelta);
    return next;
  };

  const clampAndRecord = (
    id: ContributorId,
    base: number | undefined,
    current: number | undefined,
    maxDelta: number,
    apply: (next: number | undefined) => void
  ) => {
    if (base == null || current == null) return;
    const next = clampDelta(base, current, maxDelta);
    if (next != null && next !== current) {
      clamps.push({ id, before: current, after: next });
      apply(next);
    }
  };

  if (limits.enabled) {
    clampAndRecord(
      'sleep_duration',
      inputs.sleepHours_180d,
      inputs.sleepHours_30d,
      limits.sleepHoursMaxDelta,
      (next) => { limitedInputs.sleepHours_30d = next; }
    );
    clampAndRecord(
      'steps',
      inputs.stepsPerDay_180d,
      inputs.stepsPerDay_30d,
      limits.stepsPerDayMaxDelta,
      (next) => { limitedInputs.stepsPerDay_30d = next; }
    );
    clampAndRecord(
      'strength',
      inputs.strengthMinPerWeek_180d,
      inputs.strengthMinPerWeek_30d,
      limits.strengthMinPerWeekMaxDelta,
      (next) => { limitedInputs.strengthMinPerWeek_30d = next; }
    );
    clampAndRecord(
      'vo2max',
      inputs.vo2Max_180d,
      inputs.vo2Max_30d,
      limits.vo2MaxDelta,
      (next) => { limitedInputs.vo2Max_30d = next; }
    );
    clampAndRecord(
      'rhr',
      inputs.rhrBpm_180d,
      inputs.rhrBpm_30d,
      limits.rhrBpmDelta,
      (next) => { limitedInputs.rhrBpm_30d = next; }
    );

    // HR zone minutes: clamp split if present, else combined
    clampAndRecord(
      'hrz_1_3',
      inputs.hrz1MinPerWeek_180d,
      inputs.hrz1MinPerWeek_30d,
      limits.hrzMinutesPerWeekMaxDelta,
      (next) => { limitedInputs.hrz1MinPerWeek_30d = next; }
    );
    clampAndRecord(
      'hrz_1_3',
      inputs.hrz2to3MinPerWeek_180d,
      inputs.hrz2to3MinPerWeek_30d,
      limits.hrzMinutesPerWeekMaxDelta,
      (next) => { limitedInputs.hrz2to3MinPerWeek_30d = next; }
    );
    clampAndRecord(
      'hrz_1_3',
      inputs.hrz1to3MinPerWeek_180d,
      inputs.hrz1to3MinPerWeek_30d,
      limits.hrzMinutesPerWeekMaxDelta,
      (next) => { limitedInputs.hrz1to3MinPerWeek_30d = next; }
    );
    clampAndRecord(
      'hrz_4_5',
      inputs.hrz4to5MinPerWeek_180d,
      inputs.hrz4to5MinPerWeek_30d,
      limits.hrzMinutesPerWeekMaxDelta,
      (next) => { limitedInputs.hrz4to5MinPerWeek_30d = next; }
    );
  }

  return { limitedInputs, clamps };
}

function computeStabilizedProjection(
  inputs: HealthspanInputs,
  ageNow: HealthspanAgeResult,
  estimatedZones?: boolean
) {
  const ageProjRaw = computeMajesticAge(inputs, "30d", estimatedZones);
  let projInputsFinalForPace = inputs;
  let ageProjFinalForPace = ageProjRaw;
  let gatedContributors: ContributorId[] = [];
  const movementClamps: Array<{ id: ContributorId; before: number; after: number }> = [];

  if (PACE_STABILIZATION_DEV.enabled && PACE_STABILIZATION_DEV.missingnessGate) {
    const gate = applyMissingnessGate(inputs);
    gatedContributors = gate.gatedContributors;
    if (gatedContributors.length > 0) {
      projInputsFinalForPace = gate.gatedInputs;
      ageProjFinalForPace = computeMajesticAge(projInputsFinalForPace, "30d", estimatedZones);
      if (PACE_STABILIZATION_DEV.logClamps) {
        console.log('[PaceStabilization] Missingness gating applied', {
          gatedContributors,
        });
      }
    }
  }

  if (PACE_STABILIZATION_DEV.enabled && PACE_STABILIZATION_DEV.movementLimits.enabled) {
    const limited = applyMovementLimits(projInputsFinalForPace);
    projInputsFinalForPace = limited.limitedInputs;
    movementClamps.push(...limited.clamps);
    if (limited.clamps.length > 0) {
      ageProjFinalForPace = computeMajesticAge(projInputsFinalForPace, "30d", estimatedZones);
      if (PACE_STABILIZATION_DEV.logClamps) {
        console.log('[PaceStabilization] Movement limits applied', limited.clamps);
      }
    }
  }

  let deltaFinal = ageProjFinalForPace.ageYears - ageNow.ageYears;
  let sumSingleDeltas: number | null = null;
  let interactionResidual: number | null = null;
  let clampedResidual: number | null = null;

  if (PACE_STABILIZATION_DEV.enabled && PACE_STABILIZATION_DEV.residualClamp.enabled) {
    sumSingleDeltas = computeSumSingleSwapDeltas(inputs, projInputsFinalForPace, ageNow.ageYears);
    interactionResidual = deltaFinal - sumSingleDeltas;
    const maxAbs = PACE_STABILIZATION_DEV.residualClamp.maxAbsYears;
    if (Math.abs(interactionResidual) > maxAbs) {
      clampedResidual = clamp(interactionResidual, -maxAbs, maxAbs);
      const clampedDelta = sumSingleDeltas + clampedResidual;
      if (PACE_STABILIZATION_DEV.logClamps) {
        console.log('[PaceStabilization] Interaction residual clamped', {
          before: interactionResidual,
          after: clampedResidual,
          deltaBefore: deltaFinal,
          deltaAfter: clampedDelta,
        });
      }
      deltaFinal = clampedDelta;
    }
  }

  return {
    ageProjRaw,
    ageProjFinalForPace,
    projInputsFinalForPace,
    deltaFinal,
    deltaRaw: ageProjRaw.ageYears - ageNow.ageYears,
    gatedContributors,
    movementClamps,
    sumSingleDeltas,
    interactionResidual,
    clampedResidual,
  };
}

/**
 * Compute Pace of Aging by comparing 180-day (current) and 30-day (projected) windows.
 * 
 * @param estimatedZones - If true, zone data was estimated from workout types (not real HR)
 */
export function computePaceOfAging(
  inputs: HealthspanInputs,
  basedOnDays: { age: number; pace: number },
  estimatedZones?: boolean
): PaceOfAgingResult {
  const ageNow = computeMajesticAge(inputs, "180d", estimatedZones);
  const projection = computeStabilizedProjection(inputs, ageNow, estimatedZones);
  const deltaYearsIn6MonthsRaw = projection.deltaRaw;
  const deltaYearsIn6MonthsClamped = projection.deltaFinal;

  // Pace = extra bio years per chrono year (deviation from normal)
  // Divide by 0.5 to convert "per 6 months" → "per year"
  // pace=0 → normal aging, pace=1 → 2× aging, pace=-0.5 → 0.5× aging (floor)
  // Clamped to -0.5 minimum (0.50× multiplier) as 0× aging is biologically impossible
  const paceRaw = deltaYearsIn6MonthsClamped / 0.5;
  const paceMultiplierRaw = 1 + paceRaw;
  const paceMultiplierClamped = clamp(paceMultiplierRaw, 0.8, 1.5);
  const paceClamped = paceMultiplierClamped - 1;
  const pace = paceClamped;

  return {
    ageNow,
    ageProj: projection.ageProjRaw,
    pace,
    paceRaw,
    paceClamped,
    paceMultiplierRaw,
    paceMultiplierClamped,
    deltaYearsIn6MonthsRaw,
    deltaYearsIn6Months: deltaYearsIn6MonthsClamped,
    deltaYearsIn6MonthsClamped,
    isProvisional: basedOnDays.age < 180 || basedOnDays.pace < 30,
    basedOnDays,
  };
}

// ============================================================================
// DEV-ONLY FULL AUDIT
// ============================================================================

export interface MajesticAgeAuditResult {
  chronologicalAge: number;
  ageNow: number;
  ageProj: number;
  totalDelta: number;
  paceNow: number;
  paceProj: number;
  differenceInPace: number;
  contributors: Record<ContributorId, { value180d?: number; value30d?: number; deltaYears: number }>;
  vo2Overrides: Record<string, { age: number; deltaYears: number; pace: number }>;
  sumSingleDeltas: number;
  interactionResidual: number;
  ranking: Array<{ id: ContributorId; deltaYears: number; pctOfTotal: number; cumulativePct: number }>;
}

export function runMajesticAgeFullAudit(inputs: HealthspanInputs): MajesticAgeAuditResult | null {
  if (!__DEV__) return null;

  console.log('[MajesticAgeAudit] Inputs Snapshot', inputs);

  const ageNowResult = computeMajesticAge(inputs, '180d');
  const ageProjResult = computeMajesticAge(inputs, '30d');

  const chronologicalAge = ageNowResult.chronoAgeYears;
  const ageNow = ageNowResult.ageYears;
  const ageProj = ageProjResult.ageYears;
  const totalDelta = ageProj - ageNow;
  const paceNow = (ageNow - chronologicalAge) / chronologicalAge;
  const paceProj = totalDelta / 0.5;

  const values180 = getWindowValues(inputs, '180d');
  const values30 = getWindowValues(inputs, '30d');

  const baseInputs = { ...inputs };

  const applySwap = (id: ContributorId): HealthspanInputs => {
    const next = { ...baseInputs };
    switch (id) {
      case 'sleep_duration':
        next.sleepHours_180d = values30.sleepHours ?? next.sleepHours_180d;
        break;
      case 'sleep_consistency':
        next.sleepConsistencyPct_180d = values30.sleepConsistencyPct ?? next.sleepConsistencyPct_180d;
        break;
      case 'steps':
        next.stepsPerDay_180d = values30.stepsPerDay ?? next.stepsPerDay_180d;
        break;
      case 'hrz_1_3':
        next.hrz1MinPerWeek_180d = values30.hrz1MinPerWeek ?? next.hrz1MinPerWeek_180d;
        next.hrz2to3MinPerWeek_180d = values30.hrz2to3MinPerWeek ?? next.hrz2to3MinPerWeek_180d;
        next.hrz1to3MinPerWeek_180d = values30.hrz1to3MinPerWeek ?? next.hrz1to3MinPerWeek_180d;
        break;
      case 'hrz_4_5':
        next.hrz4to5MinPerWeek_180d = values30.hrz4to5MinPerWeek ?? next.hrz4to5MinPerWeek_180d;
        break;
      case 'strength':
        next.strengthMinPerWeek_180d = values30.strengthMinPerWeek ?? next.strengthMinPerWeek_180d;
        break;
      case 'vo2max':
        next.vo2Max_180d = values30.vo2Max ?? next.vo2Max_180d;
        break;
      case 'rhr':
        next.rhrBpm_180d = values30.rhrBpm ?? next.rhrBpm_180d;
        break;
      case 'lbm':
        next.lbmPct_180d = values30.lbmPct ?? next.lbmPct_180d;
        break;
      default:
        break;
    }
    return next;
  };

  const contributors: MajesticAgeAuditResult['contributors'] = {} as any;
  const singleDeltas: Array<{ id: ContributorId; deltaYears: number }> = [];

  CONTRIBUTORS.forEach((c) => {
    const swapped = applySwap(c.id);
    const result = computeMajesticAge(swapped, '180d');
    const deltaYears = result.ageYears - ageNow;
    contributors[c.id] = {
      value180d: (values180 as any)[mapContributorToValueKey(c.id)],
      value30d: (values30 as any)[mapContributorToValueKey(c.id)],
      deltaYears,
    };
    singleDeltas.push({ id: c.id, deltaYears });
  });

  const sumSingleDeltas = singleDeltas.reduce((sum, d) => sum + d.deltaYears, 0);
  const interactionResidual = totalDelta - sumSingleDeltas;

  const ranking = singleDeltas
    .slice()
    .sort((a, b) => Math.abs(b.deltaYears) - Math.abs(a.deltaYears))
    .map((entry) => ({
      id: entry.id,
      deltaYears: entry.deltaYears,
      pctOfTotal: totalDelta !== 0 ? (entry.deltaYears / totalDelta) * 100 : 0,
      cumulativePct: 0,
    }));

  let cumulative = 0;
  ranking.forEach((r) => {
    cumulative += r.pctOfTotal;
    r.cumulativePct = cumulative;
  });

  const vo2Overrides: MajesticAgeAuditResult['vo2Overrides'] = {};
  [34, 41, 43, 45].forEach((vo2) => {
    const next = { ...inputs, vo2Max_180d: vo2 };
    const res = computeMajesticAge(next, '180d');
    const deltaYears = res.ageYears - ageNow;
    vo2Overrides[String(vo2)] = {
      age: res.ageYears,
      deltaYears,
      pace: deltaYears / 0.5,
    };
  });

  const audit: MajesticAgeAuditResult = {
    chronologicalAge,
    ageNow,
    ageProj,
    totalDelta,
    paceNow,
    paceProj,
    differenceInPace: paceProj - paceNow,
    contributors,
    vo2Overrides,
    sumSingleDeltas,
    interactionResidual,
    ranking,
  };

  if (PACE_STABILIZATION_DEV.enabled) {
    const stabilized = computeStabilizedProjection(inputs, ageNowResult);
    console.log('[MajesticAgeAudit] Stabilized Projection', {
      deltaRaw: ageProj - ageNow,
      deltaFinal: stabilized.deltaFinal,
      paceRaw: paceProj,
      paceFinal: stabilized.deltaFinal / 0.5,
      gatedContributors: stabilized.gatedContributors,
      movementClamps: stabilized.movementClamps,
      interactionResidual: stabilized.interactionResidual,
      clampedResidual: stabilized.clampedResidual,
    });
  }

  console.log('[MajesticAgeAudit] Full Audit', audit);
  console.log('[MajesticAgeAudit] Contributors', audit.contributors);
  console.log('[MajesticAgeAudit] VO2 Overrides', audit.vo2Overrides);
  console.log('[MajesticAgeAudit] VO2 Overrides JSON', JSON.stringify(audit.vo2Overrides, null, 2));
  console.log('[MajesticAgeAudit] Ranking JSON', JSON.stringify(audit.ranking, null, 2));
  console.log('[MajesticAgeAudit] Summary', {
    chronologicalAge,
    ageNow,
    ageProj,
    totalDelta,
    paceNow,
    paceProj,
    differenceInPace: paceProj - paceNow,
    sumSingleDeltas,
    interactionResidual,
  });
  console.log('[MajesticAgeAudit] Top Contributors', ranking.slice(0, 3));
  console.table(
    ranking.map((r) => ({
      contributor: r.id,
      deltaYears: Number(r.deltaYears.toFixed(2)),
      pctOfTotal: Number(r.pctOfTotal.toFixed(1)),
      cumulativePct: Number(r.cumulativePct.toFixed(1)),
    }))
  );

  return audit;
}

function mapContributorToValueKey(id: ContributorId): keyof WindowValues {
  switch (id) {
    case 'sleep_duration':
      return 'sleepHours';
    case 'sleep_consistency':
      return 'sleepConsistencyPct';
    case 'steps':
      return 'stepsPerDay';
    case 'hrz_1_3':
      return 'hrz1to3MinPerWeek';
    case 'hrz_4_5':
      return 'hrz4to5MinPerWeek';
    case 'strength':
      return 'strengthMinPerWeek';
    case 'vo2max':
      return 'vo2Max';
    case 'rhr':
      return 'rhrBpm';
    case 'lbm':
      return 'lbmPct';
    default:
      return 'stepsPerDay';
  }
}


