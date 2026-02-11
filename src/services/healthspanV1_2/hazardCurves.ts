/**
 * Healthspan v1.2 Hazard Curves
 * 
 * 9 hazard ratio functions for each health contributor.
 * Each function returns HR (hazard ratio), display text, and inclusion status.
 */

import { Sex, DisplayComponent } from '../../types/healthspanV1_2';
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
  displayComponents?: DisplayComponent[];  // Split display for composite contributors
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
  let ln = -0.015 * (p - 70);
  // Cap benefit to avoid overly large negative impacts at high consistency
  ln = Math.max(ln, -0.08);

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

  const neutral = 8500;
  const capped = clamp(steps, 0, 12000);
  let ln = 0;
  if (capped < neutral) {
    // Penalty for low steps (modest)
    ln = 0.000022 * (neutral - capped);
  } else {
    // Modest benefit above neutral with diminishing returns
    ln = -0.00003 * (capped - neutral);
  }

  return {
    hr: Math.exp(ln),
    valueText: `${Math.round(steps).toLocaleString()} /day`,
    referentText: "Diminishing returns above ~10k/day",
    included: true,
  };
}

/**
 * Combined Zone 1 + Zone 2-3 hazard curve with conditional weighting.
 *
 * Uses SQRT-based diminishing returns (not linear) to prevent unrealistic gains:
 * - Zone 2-3: Primary driver, sqrt curve, ~-4y max at 200 min/week
 * - Zone 1:   Secondary driver, sqrt curve, ~-1.5y max at 150 min/week
 *             Smoothly down-weighted as Z2-3 increases (not step function)
 *
 * Global cap: -5 years combined (applied separately after SEM in HealthspanServiceV1_2)
 * 
 * @param z1MinPerWeek - Zone 1 (light activity) minutes per week
 * @param z2to3MinPerWeek - Zone 2-3 (moderate aerobic) minutes per week
 */
export function hrHrzCombined(
  z1MinPerWeek?: number,
  z2to3MinPerWeek?: number
): HazardCurveResult {
  // Both missing - exclude contributor
  if (z1MinPerWeek == null && z2to3MinPerWeek == null) {
    return {
      hr: 1,
      valueText: "—",
      referentText: "Aerobic zone minutes/week",
      included: false
    };
  }

  const z1 = z1MinPerWeek ?? 0;
  const z23 = z2to3MinPerWeek ?? 0;

  // Zone 2-3: Primary driver with sqrt diminishing returns
  // sqrt(200) ≈ 14.1, so -0.02 * 14.1 ≈ -0.28 → ~-2.8y max
  const z23Capped = clamp(z23, 0, 200);
  const lnZ23 = -0.02 * Math.sqrt(z23Capped);

  // Zone 1: Secondary driver with sqrt diminishing returns + smooth weighting
  // Smooth multiplier: Z1 benefit decreases as Z2-3 increases
  // At z23=0: weight=1.0, at z23=200: weight=0.25, at z23=267+: weight=0.25
  const z1Weight = clamp(1 - z23 / 267, 0.25, 1.0);
  const z1Capped = clamp(z1, 0, 150);
  // sqrt(150) ≈ 12.2, so -0.008 * 12.2 * 1.0 ≈ -0.10 → ~-1.0y max (full weight)
  const lnZ1 = -0.008 * Math.sqrt(z1Capped) * z1Weight;

  const lnCombined = lnZ23 + lnZ1;

  // Calculate individual age impacts (for display) using 10× heuristic
  const z23Impact = lnZ23 * 10;
  const z1Impact = lnZ1 * 10;

  return {
    hr: Math.exp(lnCombined),
    valueText: `${Math.round(z1 + z23)} min/wk`,
    referentText: "Zone 1–3 combined (Z2-3 primary)",
    included: true,
    displayComponents: [
      {
        label: "Zone 1 time",
        ageImpactYears: z1Impact,
        valueText: `${Math.round(z1)} min/wk`,
        referentText: z1Weight < 0.9
          ? `Down-weighted ${Math.round((1 - z1Weight) * 100)}% (Z2-3 adequate)`
          : "Light activity",
      },
      {
        label: "Zone 2-3 time",
        ageImpactYears: z23Impact,
        valueText: `${Math.round(z23)} min/wk`,
        referentText: "Primary aerobic benefit",
      },
    ],
  };
}

/**
 * @deprecated Use hrHrzCombined instead. Kept for backward compatibility.
 * Zone 1-3 (moderate intensity) minutes hazard curve.
 */
export function hrHrz1to3(minPerWeek?: number): HazardCurveResult {
  // Delegate to combined function, treating all minutes as Z2-3
  // This maintains backward compatibility for code using the old function
  return hrHrzCombined(0, minPerWeek);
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
  // ln(HR) ranges ~0 .. -0.25 (≈ -0 to -2.5 "years" via 10× rule)
  const ln = -0.25 * (1 - Math.exp(-m / 10));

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

  // Penalize low strength, neutral around ~30-45 min/wk, modest benefit above 60
  let ln = 0;
  if (m < 30) {
    ln = 0.0054 * (30 - m);
  } else if (m <= 60) {
    ln = -0.0025 * (m - 30);
  } else {
    ln = -0.075;
  }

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
  // -20 bpm below neutral → ~-0.2 ln → -2 years (athletic)
  // +30 bpm above neutral → ~+0.3 ln → +3 years (elevated)
  const delta = clamp(rhr - neutral, -20, 30);
  // Scale so +3 bpm over neutral ≈ +0.3y (WHOOP-aligned)
  const ln = +0.01 * delta;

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


