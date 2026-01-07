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
  const ageProj = computeMajesticAge(inputs, "30d", estimatedZones);

  const deltaYearsIn6Months = ageProj.ageYears - ageNow.ageYears;

  // Pace = extra bio years per chrono year (deviation from normal)
  // Divide by 0.5 to convert "per 6 months" → "per year"
  // pace=0 → normal aging, pace=1 → 2× aging, pace=-0.5 → 0.5× aging (floor)
  // Clamped to -0.5 minimum (0.50× multiplier) as 0× aging is biologically impossible
  const pace = clamp(deltaYearsIn6Months / 0.5, -0.5, 3.0);

  return {
    ageNow,
    ageProj,
    pace,
    deltaYearsIn6Months,
    isProvisional: basedOnDays.age < 180 || basedOnDays.pace < 30,
    basedOnDays,
  };
}


