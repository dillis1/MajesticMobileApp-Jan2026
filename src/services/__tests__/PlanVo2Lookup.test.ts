import { getSystemSuggestedTargets, getVo2BucketKey } from '../PlanVo2Lookup';
import { PLAN_Z45_CAP, ZERO_MINUTES } from '../../types/plan';
import type { WeeklyTargets, CompletedMinutes, PlanId } from '../../types/plan';

// ---------------------------------------------------------------------------
// deriveDailyTargets is module-private in usePlan.ts — replicate the pure
// derivation logic here so we can validate the math independently.
// ---------------------------------------------------------------------------

const READINESS_LOW = 40;
const READINESS_ADJUST = 0.6;

function deriveDailyTargets(
  weeklyTargets: WeeklyTargets,
  thisWeekCompleted: CompletedMinutes,
  readinessScore: number | null,
  planId: PlanId,
  remainingDays: number,
): CompletedMinutes {
  if (remainingDays <= 0) return { ...ZERO_MINUTES };

  const rem = (target: number, completed: number) =>
    Math.max(0, target - completed);

  let base = {
    zone1: rem(weeklyTargets.zone1, thisWeekCompleted.zone1) / remainingDays,
    zones2to3: rem(weeklyTargets.zones2to3, thisWeekCompleted.zones2to3) / remainingDays,
    zones4to5: rem(weeklyTargets.zones4to5, thisWeekCompleted.zones4to5) / remainingDays,
    strength: rem(weeklyTargets.strength, thisWeekCompleted.strength) / remainingDays,
  };

  if (readinessScore !== null && readinessScore < READINESS_LOW) {
    base = {
      zone1: base.zone1 * READINESS_ADJUST,
      zones2to3: base.zones2to3 * READINESS_ADJUST,
      zones4to5: base.zones4to5 * READINESS_ADJUST,
      strength: base.strength * READINESS_ADJUST,
    };
  }

  const z45Cap = PLAN_Z45_CAP[planId];
  const z45MaxPerDay = z45Cap / remainingDays;
  base.zones4to5 = Math.min(base.zones4to5, z45MaxPerDay);

  return {
    zone1: Math.round(base.zone1),
    zones2to3: Math.round(base.zones2to3),
    zones4to5: Math.round(base.zones4to5),
    strength: Math.round(base.strength),
  };
}

// ===========================================================================
// Feature 13 — Daily Plan Generation
// ===========================================================================

describe('getSystemSuggestedTargets', () => {
  it('returns correct targets for VO2=45 improve_cardio (bucket 40-49)', () => {
    const targets = getSystemSuggestedTargets(45, 'improve_cardio');

    expect(targets.zone1).toBe(65);
    expect(targets.zones2to3).toBe(140);
    expect(targets.zones4to5).toBe(15);
    expect(targets.strength).toBe(80);
    expect(targets.stepsPerWeek).toBe(70_000);
  });

  it('uses no_vo2max fallback when vo2Max is null', () => {
    const targets = getSystemSuggestedTargets(null, 'improve_cardio');

    expect(targets.zone1).toBe(60);
    expect(targets.zones2to3).toBe(140);
    expect(targets.zones4to5).toBe(5);
    expect(targets.strength).toBe(70);
    expect(targets.stepsPerWeek).toBe(63_000);
  });

  it('maps boundary VO2=20 to bucket 20-29, not 0-19', () => {
    const bucket = getVo2BucketKey(20);
    expect(bucket).toBe('20-29');

    const targets = getSystemSuggestedTargets(20, 'feel_better');
    expect(targets.zone1).toBe(45);
    expect(targets.zones2to3).toBe(145);
  });
});

describe('deriveDailyTargets (logic validation)', () => {
  const weeklyTargets: WeeklyTargets = {
    zone1: 70,
    zones2to3: 140,
    zones4to5: 20,
    strength: 80,
    stepsPerWeek: 70_000,
  };

  it('splits remaining evenly across remaining days (mid-week)', () => {
    const completed: CompletedMinutes = {
      zone1: 30,
      zones2to3: 60,
      zones4to5: 5,
      strength: 20,
    };
    const result = deriveDailyTargets(weeklyTargets, completed, 75, 'improve_cardio', 4);

    expect(result.zone1).toBe(Math.round((70 - 30) / 4));
    expect(result.zones2to3).toBe(Math.round((140 - 60) / 4));
    expect(result.zones4to5).toBe(Math.round((20 - 5) / 4));
    expect(result.strength).toBe(Math.round((80 - 20) / 4));
  });

  it('returns zeros when all weekly targets already met', () => {
    const overCompleted: CompletedMinutes = {
      zone1: 100,
      zones2to3: 200,
      zones4to5: 30,
      strength: 100,
    };
    const result = deriveDailyTargets(weeklyTargets, overCompleted, 80, 'improve_cardio', 3);

    expect(result.zone1).toBe(0);
    expect(result.zones2to3).toBe(0);
    expect(result.zones4to5).toBe(0);
    expect(result.strength).toBe(0);
  });

  it('applies 0.6x readiness scaling when score < 40 and caps zones4to5', () => {
    const completed: CompletedMinutes = { zone1: 0, zones2to3: 0, zones4to5: 0, strength: 0 };
    const result = deriveDailyTargets(weeklyTargets, completed, 30, 'feel_better', 7);

    const rawZ1 = (70 / 7) * READINESS_ADJUST;
    expect(result.zone1).toBe(Math.round(rawZ1));

    // feel_better z45 cap is 15; per-day cap = 15/7 ≈ 2.14
    const rawZ45 = (20 / 7) * READINESS_ADJUST;
    const capZ45 = PLAN_Z45_CAP.feel_better / 7;
    expect(result.zones4to5).toBe(Math.round(Math.min(rawZ45, capZ45)));
  });
});
