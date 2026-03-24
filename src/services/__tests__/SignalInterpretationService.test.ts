jest.mock('../SignalHistoryService', () => ({
  loadHistory: jest.fn().mockResolvedValue([]),
  saveTodayScore: jest.fn().mockResolvedValue(undefined),
  saveTrainingLoadScore: jest.fn().mockResolvedValue(undefined),
  getScoreRelativeToBaseline: jest.fn().mockReturnValue('typical'),
  getRelativeText: jest.fn().mockReturnValue(''),
  getTrendVsRecentWeek: jest.fn().mockReturnValue(null),
  getTrendWeekOverWeek: jest.fn().mockReturnValue(null),
  getTrendWeekVsMonth: jest.fn().mockReturnValue(null),
  getTrendPaceMonthOverMonth: jest.fn().mockReturnValue(null),
}));
jest.mock('../TrendNarrativeService', () => ({
  getTrendNarrative: jest.fn().mockReturnValue(null),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));

import {
  getPhysicalEffortInterpretation,
  getReadinessInterpretation,
} from '../SignalInterpretationService';
import { loadHistory } from '../SignalHistoryService';

describe('getPhysicalEffortInterpretation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns headline and score for active status with very_high band', async () => {
    const result = await getPhysicalEffortInterpretation({
      todayPctOfBaseline: 160,
      band: 'very_high',
      status: 'active',
      source: 'activeEnergy',
    });

    expect(result.signalId).toBe('physicalEffort');
    expect(result.score).toBe(160);
    expect(result.bucket).toBe('very_high');
    expect(result.dataStatus).toBe('active');
    expect(result.headline).toBeDefined();
    expect(result.headline.length).toBeGreaterThan(0);
    expect(result.primaryDriver).toBeDefined();
    expect(result.guidance).toBeDefined();
  });

  it('returns collecting state with null score when building baseline', async () => {
    const result = await getPhysicalEffortInterpretation({
      todayPctOfBaseline: 50,
      band: 'low',
      status: 'building_baseline',
      source: 'activeEnergy',
    });

    expect(result.dataStatus).toBe('collecting');
    expect(result.score).toBeNull();
    expect(result.bucket).toBeNull();
    expect(result.headline).toBe('Building baseline');
    expect(result.body).toContain('more data');
  });

  it('includes calorie breakdown in body when rawData is provided', async () => {
    const result = await getPhysicalEffortInterpretation({
      todayPctOfBaseline: 120,
      band: 'high',
      status: 'active',
      source: 'activeEnergy',
      rawData: { activeCalories: 450, baselineCalories: 375 },
    });

    expect(result.body).toContain('450');
    expect(result.body).toContain('active calories');
    expect(result.body).toContain('120%');
  });
});

describe('getReadinessInterpretation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns high readiness interpretation for score 82', async () => {
    const result = await getReadinessInterpretation({
      score: 82,
      components: {
        recovery: 85,
        sleepBalance: 88,
        activityBalance: 80,
        acuteActivity: -1,
        tempPenalty: 2,
        final: 82,
      },
    });

    expect(result.signalId).toBe('readiness');
    expect(result.score).toBe(82);
    expect(result.dataStatus).toBe('active');
    expect(result.headline).toBeDefined();
    expect(result.body).toContain('high');
    expect(result.primaryDriver).toBeDefined();
    expect(result.guidance).toBeDefined();
  });

  it('returns fallback interpretation when internal error occurs', async () => {
    (loadHistory as jest.Mock).mockRejectedValueOnce(new Error('Storage corrupt'));

    const result = await getReadinessInterpretation({
      score: 72,
      components: {
        recovery: 70,
        sleepBalance: 75,
        activityBalance: 68,
        acuteActivity: -3,
        tempPenalty: 4,
        final: 72,
      },
    });

    expect(result.signalId).toBe('readiness');
    expect(result.score).toBe(72);
    expect(result.headline).toBe('Readiness');
    expect(result.body).toContain('Unable to generate interpretation');
  });

  it('softens negative driver text for balanced-range score (60-69)', async () => {
    const result = await getReadinessInterpretation({
      score: 65,
      components: {
        recovery: 55,
        sleepBalance: 80,
        activityBalance: 75,
        acuteActivity: -2,
        tempPenalty: 3,
        final: 65,
      },
    });

    expect(result.signalId).toBe('readiness');
    expect(result.score).toBe(65);
    expect(result.primaryDriver).toContain('balanced');
  });
});
