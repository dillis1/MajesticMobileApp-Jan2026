/**
 * SleepFinalizationService — Progressive Loading Plan Phase 1
 *
 * Computes sleep for a date D using episode selection (merge ≤90min, longest ending on D).
 * Returns sleepSummary or NO_DATA_SENTINEL, plus finalizeAt.
 */

import HealthKitService from './HealthKitBridge';
import { HealthKitSample } from './HealthKitBridge';
import { selectMainSleepForDay } from './healthspanV1_2/SleepConsistencyService';
import {
  NO_DATA_SENTINEL,
  getFinalizeAt,
  getNoonFinalizeAt,
} from './FinalizationService';
import HealthKitDataMapper from '../utils/HealthKitDataMapper';
import { SleepScoreService } from './SleepScoreService';
import { SleepScoreComponents } from '../types/health';

export interface DetailedSleepStats {
  coreSleep: number;
  asleepSleep: number;
  deepSleep: number;
  remSleep: number;
  awakeTime: number;
  timeInBed: number;
  sleepEfficiency: number;
  sleepStartTime: string;
  sleepEndTime: string;
  sleepStartDate: string;
  sleepEndDate: string;
  awakenings: number;
  rawSamples?: HealthKitSample[];
  sleepCompleteness?: 'complete' | 'repaired' | 'incomplete';
  repairedMinutes?: number;
  sourceType?: string;
}

export interface SleepSummaryWithData {
  sleepScoreComponents: SleepScoreComponents;
  detailedSleepData: DetailedSleepStats;
}

export interface SleepFinalizationResult {
  hasData: boolean;
  episodeEnd: string | null;
  finalizeAt: string;
  sleepSummary: SleepSummaryWithData | typeof NO_DATA_SENTINEL;
}

/** Filter samples that overlap with episode [startMs, endMs]. */
function filterSamplesForEpisode(
  samples: HealthKitSample[],
  startMs: number,
  endMs: number
): HealthKitSample[] {
  return samples.filter((s) => {
    const sStart = new Date(s.startDate).getTime();
    const sEnd = new Date(s.endDate).getTime();
    return sStart < endMs && sEnd > startMs;
  });
}

/**
 * Compute sleep for date D using episode selection.
 * Uses FinalizationService for noon fallback when no episode.
 */
export async function computeSleepForDate(
  dateStr: string
): Promise<SleepFinalizationResult> {
  const date = new Date(dateStr + 'T12:00:00');
  const rawSamples = await HealthKitService.getSleepSamplesForDate(date);

  if (!rawSamples || rawSamples.length === 0) {
    return {
      hasData: false,
      episodeEnd: null,
      finalizeAt: getNoonFinalizeAt(dateStr),
      sleepSummary: NO_DATA_SENTINEL,
    };
  }

  const records = rawSamples.map((s) => ({
    startDate: s.startDate,
    endDate: s.endDate,
  }));

  const episode = selectMainSleepForDay(records, dateStr);

  if (!episode) {
    return {
      hasData: false,
      episodeEnd: null,
      finalizeAt: getNoonFinalizeAt(dateStr),
      sleepSummary: NO_DATA_SENTINEL,
    };
  }

  const filteredSamples = filterSamplesForEpisode(
    rawSamples,
    episode.startMs,
    episode.endMs
  );

  if (filteredSamples.length === 0) {
    return {
      hasData: false,
      episodeEnd: episode.endDate.toISOString(),
      finalizeAt: getFinalizeAt(episode.endMs, 3),
      sleepSummary: NO_DATA_SENTINEL,
    };
  }

  const sleepAnalysis = await HealthKitService.getSleepAnalysisFromSamples(
    filteredSamples
  );

  const totalSleepHours =
    sleepAnalysis.coreSleep +
    sleepAnalysis.asleepSleep +
    sleepAnalysis.deepSleep +
    sleepAnalysis.remSleep;

  if (totalSleepHours === 0 || sleepAnalysis.timeInBed === 0) {
    return {
      hasData: false,
      episodeEnd: episode.endDate.toISOString(),
      finalizeAt: getFinalizeAt(episode.endMs, 3),
      sleepSummary: NO_DATA_SENTINEL,
    };
  }

  const sleepScoreData = HealthKitDataMapper.mapDetailedSleepToSleepScoreData(
    sleepAnalysis
  );
  const sleepScoreComponents = SleepScoreService.calculateSleepScore(sleepScoreData);

  const detailedSleepData: DetailedSleepStats = {
    coreSleep: sleepAnalysis.coreSleep,
    asleepSleep: sleepAnalysis.asleepSleep,
    deepSleep: sleepAnalysis.deepSleep,
    remSleep: sleepAnalysis.remSleep,
    awakeTime: sleepAnalysis.awakeTime,
    timeInBed: sleepAnalysis.timeInBed,
    sleepEfficiency: sleepAnalysis.sleepEfficiency,
    sleepStartTime: sleepAnalysis.sleepStartTime,
    sleepEndTime: sleepAnalysis.sleepEndTime,
    sleepStartDate: sleepAnalysis.sleepStartDate,
    sleepEndDate: sleepAnalysis.sleepEndDate,
    awakenings: sleepAnalysis.awakenings,
    rawSamples: sleepAnalysis.rawSamples,
    sleepCompleteness: sleepAnalysis.sleepCompleteness,
    repairedMinutes: sleepAnalysis.repairedMinutes,
    sourceType: sleepAnalysis.sourceType ?? undefined,
  };

  return {
    hasData: true,
    episodeEnd: episode.endDate.toISOString(),
    finalizeAt: getFinalizeAt(episode.endMs, 3),
    sleepSummary: {
      sleepScoreComponents,
      detailedSleepData,
    },
  };
}
