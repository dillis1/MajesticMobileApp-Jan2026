import { useMemo } from 'react';
import { MetricCalculationService } from '../services/MetricCalculationService';

export interface UseMetricCalculationsProps {
  recovery: number;
  strain: number;
  sleep: number;
  readiness: number;
  stressScore?: number;
}

export const useMetricCalculations = ({
  recovery,
  strain,
  sleep,
  readiness,
  stressScore
}: UseMetricCalculationsProps) => {
  const calculations = useMemo(() => {
    return MetricCalculationService.calculateAllMetricStatuses(
      recovery,
      strain,
      readiness,
      stressScore,
      sleep
    );
  }, [recovery, strain, readiness, stressScore, sleep]);

  const strainProgress = useMemo(() => {
    return MetricCalculationService.getStrainProgress(strain);
  }, [strain]);

  const sleepProgress = useMemo(() => {
    return MetricCalculationService.getSleepProgress(sleep);
  }, [sleep]);

  return {
    calculations,
    strainProgress,
    sleepProgress
  };
};
