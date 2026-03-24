import { computeMajesticAge } from '../HealthspanServiceV1_2';
import type { HealthspanInputs, HealthspanAgeResult } from '../../../types/healthspanV1_2';

const FULL_INPUTS: HealthspanInputs = {
  chronoAgeYears: 40,
  sex: 'male',
  sleepHours_180d: 7.5,
  sleepConsistencyPct_180d: 82,
  stepsPerDay_180d: 9000,
  hrz1to3MinPerWeek_180d: 180,
  hrz4to5MinPerWeek_180d: 25,
  strengthMinPerWeek_180d: 60,
  vo2Max_180d: 42,
  rhrBpm_180d: 58,
  lbmPct_180d: 78,
  sleepHours_30d: 7.5,
  sleepConsistencyPct_30d: 82,
  stepsPerDay_30d: 9000,
  hrz1to3MinPerWeek_30d: 180,
  hrz4to5MinPerWeek_30d: 25,
  strengthMinPerWeek_30d: 60,
  vo2Max_30d: 42,
  rhrBpm_30d: 58,
  lbmPct_30d: 78,
};

describe('computeMajesticAge', () => {
  it('returns age near chronoAge with full inputs for average 40M', () => {
    const result: HealthspanAgeResult = computeMajesticAge(FULL_INPUTS, '180d');

    expect(result.chronoAgeYears).toBe(40);
    expect(typeof result.ageYears).toBe('number');
    // With decent health inputs, bio age should be lower than chrono (healthy delta)
    expect(result.ageYears).toBeGreaterThanOrEqual(25);
    expect(result.ageYears).toBeLessThanOrEqual(45);
    expect(result.window).toBe('180d');
    expect(result.includedCount).toBeGreaterThanOrEqual(7);
    expect(result.contributors.length).toBeGreaterThan(0);
  });

  it('omits most contributors when only chrono and sex provided', () => {
    const minInputs: HealthspanInputs = {
      chronoAgeYears: 40,
      sex: 'male',
    };

    const result = computeMajesticAge(minInputs, '180d');

    expect(result.chronoAgeYears).toBe(40);
    expect(result.omitted.length).toBeGreaterThan(5);
    expect(result.includedCount).toBeLessThanOrEqual(2);
    // Age should be near chrono since no contributors shift it
    expect(Math.abs(result.ageYears - 40)).toBeLessThanOrEqual(2);
  });

  it('produces negative delta (biologically younger) for very healthy inputs', () => {
    const healthyInputs: HealthspanInputs = {
      ...FULL_INPUTS,
      sleepHours_180d: 8.0,
      sleepConsistencyPct_180d: 95,
      stepsPerDay_180d: 12000,
      hrz1to3MinPerWeek_180d: 250,
      hrz4to5MinPerWeek_180d: 40,
      strengthMinPerWeek_180d: 90,
      vo2Max_180d: 52,
      rhrBpm_180d: 50,
      lbmPct_180d: 82,
      sleepHours_30d: 8.0,
      sleepConsistencyPct_30d: 95,
      stepsPerDay_30d: 12000,
      hrz1to3MinPerWeek_30d: 250,
      hrz4to5MinPerWeek_30d: 40,
      strengthMinPerWeek_30d: 90,
      vo2Max_30d: 52,
      rhrBpm_30d: 50,
      lbmPct_30d: 82,
    };

    const result = computeMajesticAge(healthyInputs, '180d');

    expect(result.deltaYears).toBeLessThan(0);
    expect(result.ageYears).toBeLessThan(40);
  });
});
