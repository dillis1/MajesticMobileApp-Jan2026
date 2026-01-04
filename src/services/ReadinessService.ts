import { ReadinessData, ReadinessComponents } from '../types/health';

// Utility function to clamp values between min and max
export function clamp(x: number, min: number, max: number): number {
  return Math.min(Math.max(x, min), max);
}

/**
 * Readiness v1.3 Calculation (Oura-aligned)
 * 
 * This is the primary readiness calculation used throughout the app.
 * Includes safeguards against division by zero and Math.log errors.
 */
export function calculateReadinessV1_3(data: ReadinessData): ReadinessComponents {
  // Safe defaults to prevent division by zero and Math.log errors
  const safeRHRBase = data.RHR_min_base > 0 ? data.RHR_min_base : 60;
  const safeRMSSDBase = data.RMSSD_base > 0 ? data.RMSSD_base : 40;
  const safeRMSSD = data.RMSSD > 0 ? data.RMSSD : safeRMSSDBase;
  const safeLoad60Avg = data.load60_avg > 0 ? data.load60_avg : 300;

  // ============================================
  // RECOVERY PILLAR (50%)
  // ============================================
  
  // RHR_score (v1.3 formula)
  const u = (data.RHR_min - safeRHRBase) / (0.08 * safeRHRBase);
  const RHR_score = clamp(80 - 40 * Math.tanh(u), 0, 100);
  
  // HRV_score (v1.3 formula - acute RMSSD)
  const z = Math.log(safeRMSSD / safeRMSSDBase);
  const HRV_score = clamp(80 + 40 * Math.tanh(z / 0.25), 0, 100);
  
  // HRVBalance_score (14d vs 60d)
  const HRV_14w = safeRMSSD; // Approximation: use current night's RMSSD
  const r_h = HRV_14w / safeRMSSDBase;
  let HRVBalance_score = 0;
  if (r_h >= 1.10) HRVBalance_score = 100;
  else if (r_h >= 1.00) HRVBalance_score = 80 + 200 * (r_h - 1.00);
  else if (r_h >= 0.95) HRVBalance_score = 65 + 300 * (r_h - 0.95);
  else if (r_h >= 0.90) HRVBalance_score = 40 + 500 * (r_h - 0.90);
  else if (r_h >= 0.80) HRVBalance_score = 10 + 300 * (r_h - 0.80);
  HRVBalance_score = clamp(HRVBalance_score, 0, 100);
  
  // RecoveryIndex_score
  const TST_night = data.sleep14; // Approximation
  const RI_hours = Math.max(TST_night - data.TTN, 0);
  let RecoveryIndex_score = 0;
  if (RI_hours >= 6.0) RecoveryIndex_score = 100;
  else if (RI_hours >= 4.0) RecoveryIndex_score = 60 + 20 * (RI_hours - 4.0);
  else if (RI_hours >= 2.0) RecoveryIndex_score = 20 + 20 * (RI_hours - 2.0);
  RecoveryIndex_score = clamp(RecoveryIndex_score, 0, 100);
  
  // Recovery_sub (v1.3 weights)
  const Recovery_sub = clamp(
    0.40 * RHR_score +
    0.20 * HRV_score +
    0.20 * HRVBalance_score +
    0.20 * RecoveryIndex_score,
    0, 100
  );

  // ============================================
  // SLEEP PILLAR (30%)
  // ============================================
  
  // Sleep Need
  const Need_base = clamp(data.sleep60_median, 7.0, 8.5);
  const r_load7 = (data.load7 / 7) / safeLoad60Avg;
  const Need = clamp(Need_base + 0.10 * data.debt7 + 0.25 * (r_load7 - 1.0), 7.0, 9.0);
  
  // Sleep_short_score (24h)
  const TST_24h = data.sleep14; // Approximation
  const r_ss = TST_24h / Need;
  let Sleep_short_score = 0;
  if (r_ss >= 1.05) Sleep_short_score = 100;
  else if (r_ss >= 1.00) Sleep_short_score = 80 + 400 * (r_ss - 1.00);
  else if (r_ss >= 0.95) Sleep_short_score = 65 + 300 * (r_ss - 0.95);
  else if (r_ss >= 0.85) Sleep_short_score = 30 + 350 * (r_ss - 0.85);
  else if (r_ss >= 0.70) Sleep_short_score = 5 + 166.67 * (r_ss - 0.70);
  Sleep_short_score = clamp(Sleep_short_score, 0, 100);
  
  // SleepBalance_score (14d weighted)
  const TS_14w = data.sleep14; // Approximation
  const r_s = TS_14w / Need;
  let SleepBalance_score = 0;
  if (r_s >= 1.05) SleepBalance_score = 100;
  else if (r_s >= 1.00) SleepBalance_score = 80 + 500 * (r_s - 1.00);
  else if (r_s >= 0.95) SleepBalance_score = 65 + 300 * (r_s - 0.95);
  else if (r_s >= 0.90) SleepBalance_score = 30 + 600 * (r_s - 0.90);
  else if (r_s >= 0.80) SleepBalance_score = 10 + 200 * (r_s - 0.80);
  SleepBalance_score = clamp(SleepBalance_score, 0, 100);
  
  // SleepRegularity_score (default approximation)
  const SleepRegularity_score = 95;
  
  // Sleep_sub (v1.3 weights)
  const Sleep_sub = clamp(
    0.45 * Sleep_short_score +
    0.35 * SleepBalance_score +
    0.20 * SleepRegularity_score,
    0, 100
  );

  // ============================================
  // ACTIVITY PILLAR (15%)
  // ============================================
  
  // ActivityBalance_score
  const Load_14w = data.load14 / 14;
  const r_a = Load_14w / safeLoad60Avg;
  // Safeguard: if r_a is very small or 0, log will be -Infinity, exp(-Infinity^2) = 0
  const safeRa = r_a > 0.01 ? r_a : 0.01;
  const ActivityBalance_score = clamp(
    80 * Math.exp(-Math.pow(Math.log(safeRa), 2) / (2 * Math.pow(0.25, 2))),
    0, 100
  );
  
  // PreviousDayActivity_score
  const r_py = data.metYesterday / safeLoad60Avg;
  const safeRpy = r_py > 0.01 ? r_py : 0.01;
  const LoadScore = 100 * Math.exp(-Math.pow(Math.log(safeRpy), 2) / (2 * Math.pow(0.35, 2)));
  const estimatedSedHours = data.metYesterday < safeLoad60Avg * 0.5 ? 10 : 7;
  let SedScore = 100;
  if (estimatedSedHours <= 7) SedScore = 100;
  else if (estimatedSedHours <= 9) SedScore = 100 - 25 * (estimatedSedHours - 7) / 2;
  else if (estimatedSedHours <= 12) SedScore = 75 - 25 * (estimatedSedHours - 9) / 3;
  else if (estimatedSedHours <= 14) SedScore = 50 - 25 * (estimatedSedHours - 12) / 2;
  else SedScore = 25 - 25 * Math.min(estimatedSedHours - 14, 4) / 4;
  SedScore = clamp(SedScore, 0, 100);
  
  const PreviousDayActivity_score = clamp(Math.min(LoadScore, SedScore), 0, 100);
  
  // Activity_sub (v1.3 weights)
  const Activity_sub = clamp(
    0.65 * ActivityBalance_score +
    0.35 * PreviousDayActivity_score,
    0, 100
  );

  // ============================================
  // TEMPERATURE (5%)
  // ============================================
  
  const DeltaT = data.tempNight - data.tempBase;
  const d = Math.abs(DeltaT);
  let Temp_score = 0;
  if (d <= 0.10) Temp_score = 90;
  else if (d <= 0.30) Temp_score = 90 - 125 * (d - 0.10);
  else if (d <= 0.70) Temp_score = 65 - 162.5 * (d - 0.30);
  Temp_score = clamp(Temp_score, 0, 100);

  // ============================================
  // FINAL COMPOSITE (v1.3 weights)
  // ============================================
  
  const RawReadiness = clamp(
    0.50 * Recovery_sub +
    0.30 * Sleep_sub +
    0.15 * Activity_sub +
    0.05 * Temp_score,
    0, 100
  );
  
  // Linear calibration
  const calibration_a = 1.05;
  const calibration_b = 3;
  const final = Math.round(clamp(calibration_a * RawReadiness + calibration_b, 0, 100));

  return {
    recovery: Recovery_sub,
    sleepBalance: Sleep_sub,
    activityBalance: Activity_sub,
    acuteActivity: 0, // v1.3 incorporates this into Activity_sub differently
    tempPenalty: 0,   // v1.3 uses Temp_score as positive weight, not penalty
    final,
  };
}

// Legacy readiness calculation function (kept for reference)
export function calculateReadiness(data: ReadinessData): ReadinessComponents {
  // --- Recovery (weight = 0.45)
  const u = (data.RHR_min - data.RHR_min_base) / (0.08 * data.RHR_min_base);
  const RHR_score = clamp(75 - 50 * Math.tanh(u), 0, 100);
  
  const TTN_score = data.TTN <= data.TTN_base - 0.5 
    ? 100 
    : data.TTN <= data.TTN_base 
      ? 100 - 50 * (data.TTN - (data.TTN_base - 0.5)) / 0.5 
      : data.TTN <= data.TTN_base + 2.0 
        ? 75 - 50 * (data.TTN - data.TTN_base) / 2.0 
        : 0;
  
  const z = Math.log(data.RMSSD / data.RMSSD_base);
  const HRV_score = clamp(75 + 25 * Math.tanh(z/0.25), 0, 100);
  
  const Recovery_block = 0.7 * RHR_score + 0.3 * TTN_score;
  const Recovery_sub = 0.75 * Recovery_block + 0.25 * HRV_score;

  // --- Sleep Balance (weight = 0.30)
  const Need_base = clamp(data.sleep60_median, 7.0, 8.5);
  const r_load7 = (data.load7/7) / data.load60_avg;
  const Need = clamp(Need_base + 0.10*data.debt7 + 0.25*(r_load7 - 1.0), 7.0, 9.0);
  const r_s = data.sleep14 / Need;
  
  let SleepBalance = 0;
  if (r_s >= 1.05) SleepBalance = 100;
  else if (r_s >= 1.00) SleepBalance = 75 + 500*(r_s-1.00);
  else if (r_s >= 0.95) SleepBalance = 60 + 300*(r_s-0.95);
  else if (r_s >= 0.90) SleepBalance = 30 + 600*(r_s-0.90);
  else if (r_s >= 0.80) SleepBalance = 10 + 200*(r_s-0.80);

  // --- Activity Balance (weight = 0.20)
  const r_a = (data.load14/14) / data.load60_avg;
  const ActivityBalance = clamp(75 * Math.exp(-Math.pow(Math.log(r_a), 2) / (2 * Math.pow(0.25, 2))), 0, 100);

  // --- Acute Activity
  let AcuteActivity = 0;
  if (data.metYesterday >= 2.0 * data.load60_avg) AcuteActivity = -5;
  else if (data.metYesterday >= 1.5 * data.load60_avg) AcuteActivity = -3;
  else if (data.metYesterday >= 1.25 * data.load60_avg) AcuteActivity = -1;

  // --- Temperature Penalty
  const DeltaT = data.tempNight - data.tempBase;
  let TempPenalty = 0;
  if (DeltaT >= 0.20 && DeltaT < 0.50) TempPenalty = 5;
  else if (DeltaT >= 0.50 && DeltaT <= 1.0) TempPenalty = 10;
  else if (DeltaT > 1.0) TempPenalty = 15;

  // --- Final Readiness Score
  const readiness = 0.45*Recovery_sub + 0.30*SleepBalance + 0.20*ActivityBalance + AcuteActivity - TempPenalty;
  const final = Math.round(clamp(readiness, 0, 100));

  return {
    recovery: Recovery_sub,
    sleepBalance: SleepBalance,
    activityBalance: ActivityBalance,
    acuteActivity: AcuteActivity,
    tempPenalty: TempPenalty,
    final,
  };
}

// Helper function to generate sample readiness data for testing
export function generateSampleReadinessData(): ReadinessData {
  return {
    RHR_min: 45 + Math.random() * 10, // 45-55 bpm
    RHR_min_base: 50 + Math.random() * 5, // 50-55 bpm baseline
    TTN: 2 + Math.random() * 3, // 2-5 hours
    TTN_base: 3 + Math.random() * 1, // 3-4 hours baseline
    RMSSD: 30 + Math.random() * 20, // 30-50 ms
    RMSSD_base: 35 + Math.random() * 10, // 35-45 ms baseline
    sleep14: 7.5 + Math.random() * 1.5, // 7.5-9 hours average
    sleep60_median: 7.8 + Math.random() * 0.7, // 7.8-8.5 hours median
    debt7: Math.random() * 5, // 0-5 hours sleep debt
    load7: 2000 + Math.random() * 1000, // 2000-3000 MET-minutes
    load14: 4000 + Math.random() * 2000, // 4000-6000 MET-minutes
    load60_avg: 2500 + Math.random() * 500, // 2500-3000 MET-minutes average
    metYesterday: 2000 + Math.random() * 1000, // 2000-3000 MET-minutes yesterday
    tempNight: 36.5 + Math.random() * 0.5, // 36.5-37.0°C
    tempBase: 36.7 + Math.random() * 0.3, // 36.7-37.0°C baseline
  };
}

// Helper function to get readiness status based on score
export function getReadinessStatus(score: number): { status: string; color: string; description: string } {
  if (score >= 80) {
    return {
      status: 'Excellent',
      color: '#00FF88',
      description: 'You\'re ready for high-intensity training'
    };
  } else if (score >= 60) {
    return {
      status: 'Good',
      color: '#00D4FF',
      description: 'Good to go for moderate activity'
    };
  } else if (score >= 40) {
    return {
      status: 'Fair',
      color: '#FFB800',
      description: 'Consider lighter training today'
    };
  } else {
    return {
      status: 'Poor',
      color: '#FF3B30',
      description: 'Focus on recovery and rest'
    };
  }
}
