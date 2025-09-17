export interface HealthMetrics {
  recovery: number;
  strain: number;
  sleep: number;
  readiness: number;
  heartRate: number;
  steps: number;
  calories: number;
  distance: number;
  weight: number;
  height: number;
  bloodPressureSystolic: number;
  bloodPressureDiastolic: number;
}

export interface MetricCardProps {
  title: string;
  value: string;
  unit: string;
  icon: string;
  type?: 'circular' | 'card';
  color?: string;
  progress?: number; // For circular progress (0-100)
}

export interface HealthDataState {
  metrics: HealthMetrics | null;
  readinessComponents: ReadinessComponents | null;
  loading: boolean;
  error: string | null;
}

export interface HealthPermissions {
  permissions: {
    read: string[];
    write: string[];
  };
}

export type HealthMetricType = keyof HealthMetrics;

// Readiness calculation types
export interface ReadinessData {
  RHR_min: number;
  RHR_min_base: number;
  TTN: number;
  TTN_base: number;
  RMSSD: number;
  RMSSD_base: number;
  sleep14: number;
  sleep60_median: number;
  debt7: number;
  load7: number;
  load14: number;
  load60_avg: number;
  metYesterday: number;
  tempNight: number;
  tempBase: number;
}

export interface ReadinessComponents {
  recovery: number;
  sleepBalance: number;
  activityBalance: number;
  acuteActivity: number;
  tempPenalty: number;
  final: number;
}
