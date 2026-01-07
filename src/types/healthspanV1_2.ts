/**
 * Majestic Age & Pace of Aging v1.2 Type Definitions
 * 
 * WHOOP-style Healthspan model with 9 contributors across Sleep, Activity, and Fitness domains.
 */

export type Sex = "male" | "female";

export type ContributorId =
  | "sleep_duration"
  | "sleep_consistency"
  | "steps"
  | "hrz_1_3"
  | "hrz_4_5"
  | "strength"
  | "vo2max"
  | "rhr"
  | "lbm";

export type ContributorDomain = "Sleep Health" | "Physical Activity" | "Fitness";

export type DataWindow = "30d" | "180d";

/**
 * Input values for Majestic Age calculation.
 * Both 30-day (projected) and 180-day (current) windows are required for pace calculation.
 */
export interface HealthspanInputs {
  chronoAgeYears: number;
  sex: Sex;

  // 180d window values (Age_now - current biological age)
  sleepHours_180d?: number;          // hours/night
  sleepConsistencyPct_180d?: number; // 0..100
  stepsPerDay_180d?: number;         // steps/day
  hrz1to3MinPerWeek_180d?: number;   // minutes/week (combined Z1+Z2+Z3, for backward compat)
  hrz1MinPerWeek_180d?: number;      // Zone 1 only (light activity)
  hrz2to3MinPerWeek_180d?: number;   // Zone 2-3 only (moderate aerobic)
  hrz4to5MinPerWeek_180d?: number;   // minutes/week
  strengthMinPerWeek_180d?: number;  // minutes/week
  vo2Max_180d?: number;              // mL/kg/min
  rhrBpm_180d?: number;              // bpm (sleep RHR preferred)
  lbmPct_180d?: number;              // lean body mass %

  // 30d window values (Age_proj - projected if recent behavior continues)
  sleepHours_30d?: number;
  sleepConsistencyPct_30d?: number;
  stepsPerDay_30d?: number;
  hrz1to3MinPerWeek_30d?: number;    // combined Z1+Z2+Z3, for backward compat
  hrz1MinPerWeek_30d?: number;       // Zone 1 only
  hrz2to3MinPerWeek_30d?: number;    // Zone 2-3 only
  hrz4to5MinPerWeek_30d?: number;
  strengthMinPerWeek_30d?: number;
  vo2Max_30d?: number;
  rhrBpm_30d?: number;
  lbmPct_30d?: number;
}

/**
 * Display component for hazard curves that show multiple UI rows.
 * Used when a single contributor (e.g., hrz_1_3) needs to display
 * separate rows for Zone 1 and Zone 2-3.
 */
export interface DisplayComponent {
  label: string;
  ageImpactYears: number;
  valueText: string;
  referentText?: string;
}

/**
 * Result for a single health contributor's impact on biological age.
 */
export interface ContributorResult {
  id: ContributorId;
  domain: ContributorDomain;
  label: string;

  // Hazard & age math
  hr: number;              // hazard ratio for this contributor (proxy curve)
  lnHr: number;            // ln(hr)
  lnHrAdj: number;         // after SEM adjustment
  ageImpactYears: number;  // 10 * lnHrAdj

  // Display
  valueText: string;
  referentText: string;
  note?: string;
  included: boolean;

  // Split display for composite contributors (e.g., Zone 1 vs Zone 2-3)
  displayComponents?: DisplayComponent[];
}

/**
 * Result of Majestic Age calculation for a single time window.
 */
export interface HealthspanAgeResult {
  ageYears: number;        // Majestic Age (biological age estimate)
  chronoAgeYears: number;  // Chronological age
  deltaYears: number;      // ageYears - chronoAgeYears

  window: DataWindow;

  // Per contributor
  contributors: ContributorResult[];

  // For transparency
  includedCount: number;
  omitted: { id: ContributorId; reason: string }[];

  // True if HR zone data was estimated from workout types (vs real HR samples)
  estimatedZones?: boolean;
}

/**
 * Combined result for Pace of Aging calculation.
 * Compares 180-day (current) vs 30-day (projected) windows.
 */
export interface PaceOfAgingResult {
  ageNow: HealthspanAgeResult;   // 180d window → current biological age
  ageProj: HealthspanAgeResult;  // 30d window → projected if recent behavior continues

  /**
   * Pace of Aging: deviation from normal aging rate.
   * 
   * Formula: clamp((ageProj - ageNow) / 0.5, -1.0, 3.0)
   * 
   * Interpretation:
   *   pace =  0.0 → Aging at normal rate (1 bio year per chrono year)
   *   pace =  1.0 → Aging 1 extra bio year per chrono year (2× speed)
   *   pace =  2.0 → Aging 2 extra bio years per chrono year (3× speed)
   *   pace = -1.0 → Reverse aging 1 bio year per chrono year (getting younger)
   * 
   * The 0.5 divisor normalizes to "extra years per 6 months" → "extra years per year".
   */
  pace: number;

  deltaYearsIn6Months: number;   // ageProj.ageYears - ageNow.ageYears
  isProvisional: boolean;
  basedOnDays: { age: number; pace: number };
}

/**
 * Calculation version metadata for reproducibility.
 */
export interface CalculationVersion {
  hazard_curves_version: string;
  referents_version: string;
  sem_matrix_version: string;
}

