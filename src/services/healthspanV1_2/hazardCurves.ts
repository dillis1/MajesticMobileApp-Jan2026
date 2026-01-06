/**
 * Healthspan v1.2 Hazard Curves
 * 
 * 9 hazard ratio functions for each health contributor.
 * Each function returns HR (hazard ratio), display text, and inclusion status.
 */

import { Sex } from '../../types/healthspanV1_2';
import { clamp } from './utils';
import { getVo2Target, getNeutralRhr, getLbmTarget } from './referents';

/**
 * Result type for hazard curve functions.
 */
export interface HazardCurveResult {
  hr: number;           // Hazard ratio (1.0 = neutral)
  valueText: string;    // User's value formatted for display
  referentText: string; // Target/reference description
  note?: string;        // Optional note (e.g., "Benefit capped")
  included: boolean;    // Whether this contributor is included in calculations
}

// ============================================================================
// SLEEP HEALTH DOMAIN
// ============================================================================

/**
 * Sleep Duration hazard curve.
 * Optimal: 7-9 hours/night
 * 
 * Impact range: -1y to +4.8y
 */
export function hrSleepDuration(h?: number): HazardCurveResult {
  if (h == null) {
    return { hr: 1, valueText: "—", referentText: "7–9h/night", included: false };
  }

  // Clamp input to reasonable range (3-12 hours) to avoid extreme impacts
  const hClamped = clamp(h, 3, 12);

  let ln = 0;
  if (hClamped < 7) {
    // Under-sleeping: +0.12 ln per hour under 7
    // Max: +0.12 * 4 = +0.48 → +4.8y
    ln = +0.12 * (7 - hClamped);
  } else if (hClamped <= 9) {
    // Optimal range: small benefit
    // Max: -0.05 * 2 = -0.10 → -1y
    ln = -0.05 * (hClamped - 7);
  } else {
    // Over 9h: capped benefit (no additional harm from oversleeping in this model)
    ln = -0.10;
  }

  return {
    hr: Math.exp(ln),
    valueText: `${h.toFixed(1)}h/night`,
    referentText: "Target 7–9h (no extra benefit >9h)",
    note: h > 9 ? "Benefit capped above 9h." : undefined,
    included: true,
  };
}

/**
 * Sleep Consistency hazard curve.
 * Based on circular statistics of bed/wake times.
 * 
 * Impact range: ±~3y
 */
export function hrSleepConsistency(pct?: number): HazardCurveResult {
  if (pct == null) {
    return { hr: 1, valueText: "—", referentText: "≥70%", included: false };
  }

  // Clamp for calculation only (display shows actual value)
  const p = clamp(pct, 50, 90);
  const ln = -0.015 * (p - 70);

  return {
    hr: Math.exp(ln),
    valueText: `${Math.round(pct)}%`,  // Display actual value, not clamped
    referentText: "Target ≥70% consistency",
    included: true,
  };
}

// ============================================================================
// PHYSICAL ACTIVITY DOMAIN
// ============================================================================

/**
 * Daily Steps hazard curve.
 * Includes age interaction (older people benefit more from steps).
 * 
 * Impact range: ~-3.5y (plateau at 10k steps)
 */
export function hrSteps(steps?: number, age?: number): HazardCurveResult {
  if (steps == null || age == null) {
    return { hr: 1, valueText: "—", referentText: "~8k–10k/day plateau", included: false };
  }

  // Diminishing returns above 10k
  const eff = Math.min(steps, 10000);

  // Age factor: older adults benefit more per step
  const ageFactor = 1 + 0.015 * (age - 40);

  const ln = -0.000035 * eff * ageFactor;

  return {
    hr: Math.exp(ln),
    valueText: `${Math.round(steps).toLocaleString()} /day`,
    referentText: "Diminishing returns above ~10k/day",
    included: true,
  };
}

/**
 * Zone 1-3 (moderate intensity) minutes hazard curve.
 * Light to moderate aerobic activity.
 * 
 * Impact range: ~-9y (capped at 300 min/week)
 */
export function hrHrz1to3(minPerWeek?: number): HazardCurveResult {
  if (minPerWeek == null) {
    return { hr: 1, valueText: "—", referentText: "Moderate zone minutes/week", included: false };
  }

  const m = clamp(minPerWeek, 0, 300);
  const ln = -0.003 * m;

  return {
    hr: Math.exp(ln),
    valueText: `${Math.round(minPerWeek)} min/wk`,
    referentText: "Zone 1–3 minutes/week (capped at 300)",
    included: true,
  };
}

/**
 * Zone 4-5 (vigorous intensity) minutes hazard curve.
 * WHOOP-style saturating curve: big early gains, quick plateau.
 * 
 * Impact range: ~-3.5y (saturates around 30-40 min/week)
 */
export function hrHrz4to5(minPerWeek?: number): HazardCurveResult {
  if (minPerWeek == null) {
    return { hr: 1, valueText: "—", referentText: "Vigorous zone minutes/week", included: false };
  }

  const m = clamp(minPerWeek, 0, 40);

  // Saturating benefit: ~10 min/wk already captures most of the effect
  // ln(HR) ranges ~0 .. -0.35 (≈ -0 to -3.5 "years" via 10× rule)
  const ln = -0.35 * (1 - Math.exp(-m / 10));

  return {
    hr: Math.exp(ln),
    valueText: `${Math.round(minPerWeek)} min/wk`,
    referentText: "Zone 4–5 minutes/week (benefit saturates quickly)",
    included: true,
  };
}

/**
 * Strength Training minutes hazard curve.
 * Benefit maxes at ~60 min/week.
 * 
 * Impact range: ~-3.6y
 */
export function hrStrength(minPerWeek?: number): HazardCurveResult {
  if (minPerWeek == null) {
    return { hr: 1, valueText: "—", referentText: "≥40 min/wk", included: false };
  }

  const m = clamp(minPerWeek, 0, 120);

  // Linear benefit up to 60 min, then flat
  const ln = m <= 60 ? -0.006 * m : -0.36;

  return {
    hr: Math.exp(ln),
    valueText: `${Math.round(minPerWeek)} min/wk`,
    referentText: "Strength minutes/week (benefit maxes at ~60 min)",
    note: minPerWeek > 60 ? "Benefit maxes at ~60 min/week." : undefined,
    included: true,
  };
}

// ============================================================================
// FITNESS DOMAIN
// ============================================================================

/**
 * VO2 Max hazard curve.
 * Compared against age/sex-adjusted target.
 * 
 * Impact range: ±8y
 */
export function hrVo2(vo2?: number, age?: number, sex?: Sex): HazardCurveResult {
  if (vo2 == null || age == null || sex == null) {
    return { hr: 1, valueText: "—", referentText: "Age/sex target", included: false };
  }

  const target = getVo2Target(age, sex);

  // Clamp delta to ±10 to avoid extreme impacts
  const delta = clamp(vo2 - target, -10, 10);
  const ln = -0.08 * delta;

  return {
    hr: Math.exp(ln),
    valueText: `${vo2.toFixed(1)} mL/kg/min`,
    referentText: `Target ~${target.toFixed(0)} (age/sex)`,
    included: true,
  };
}

/**
 * Resting Heart Rate hazard curve.
 * Lower RHR = younger biological age.
 * 
 * Impact range: -6y to +9y
 */
export function hrRhr(rhr?: number, sex?: Sex): HazardCurveResult {
  if (rhr == null || sex == null) {
    return { hr: 1, valueText: "—", referentText: "Lower is better", included: false };
  }

  const neutral = getNeutralRhr(sex);

  // Clamp delta to avoid extreme impacts from outlier RHR values
  // -20 bpm below neutral → ~-0.6 ln → -6 years (athletic)
  // +30 bpm above neutral → ~+0.9 ln → +9 years (elevated)
  const delta = clamp(rhr - neutral, -20, 30);
  const ln = +0.03 * delta;

  return {
    hr: Math.exp(ln),
    valueText: `${Math.round(rhr)} bpm`,
    referentText: `Neutral ~${neutral} bpm`,
    included: true,
  };
}

/**
 * Lean Body Mass percentage hazard curve.
 * Optional contributor - no penalty if missing.
 * 
 * Impact range: ±4y
 */
export function hrLbm(lbmPct?: number, age?: number, sex?: Sex): HazardCurveResult {
  if (lbmPct == null || age == null || sex == null) {
    return {
      hr: 1,
      valueText: "—",
      referentText: "Optional (no penalty if missing)",
      included: false,
    };
  }

  const target = getLbmTarget(age, sex);

  // Clamp delta to ±10 to bound impact
  const delta = clamp(lbmPct - target, -10, 10);
  const ln = -0.04 * delta;

  return {
    hr: Math.exp(ln),
    valueText: `${lbmPct.toFixed(1)}%`,
    referentText: `Target ~${target.toFixed(0)}% (age/sex)`,
    included: true,
  };
}


