// Physical Effort Types

export type PhysicalEffortSource = 'physicalEffort' | 'activeEnergy';

export type PhysicalEffortStatus = 
  | 'building_baseline'   // <7 data-days
  | 'baseline_stabilizing' // 7-27 data-days
  | 'active';             // >=28 data-days

export type ActivityBand = 
  | 'low'       // <60% of baseline
  | 'light'     // 60-85% of baseline
  | 'moderate'  // 85-115% of baseline
  | 'high'      // 115-150% of baseline
  | 'very_high'; // >150% of baseline

export interface PhysicalEffortSample {
  value: number;
  startDate: string;
  endDate: string;
  source?: string;
}

export interface DailyPhysicalEffort {
  date: string; // YYYY-MM-DD
  value: number;
  source: PhysicalEffortSource;
}

export interface PhysicalEffortBaseline {
  source: PhysicalEffortSource;
  mean28d: number;
  dataDays: number;
  lastUpdated: string; // ISO date
}

export interface PhysicalEffortData {
  // Today's data
  todayValue: number;
  todayPctOfBaseline: number;
  band: ActivityBand;
  
  // Source info
  source: PhysicalEffortSource;
  
  // Status
  status: PhysicalEffortStatus;
  dataDays: number;
  
  // Baseline
  baseline: PhysicalEffortBaseline | null;
  
  // History (for charts)
  history: DailyPhysicalEffort[];
  
  // Last calculated
  lastCalculated: string; // ISO date
}

export interface ActivitySummary {
  steps: number;
  activeCalories: number;
  exerciseMinutes: number;
  walkingDistance: number; // in km
  workouts: WorkoutSummary[];
}

export interface WorkoutSummary {
  type: string;
  duration: number; // minutes
  calories: number;
  startTime: string;
}

export type PhysicalEffortPace = {
  timeNormalizedPct: number;
  projectedCal: number | null;
  hoursRemaining: number;
  baseline: number;
};

// UI helper types
export const ACTIVITY_BAND_CONFIG: Record<ActivityBand, { 
  label: string; 
  color: string;
  range: string;
}> = {
  low: {
    label: 'Light Movement',
    color: '#8E8E93',
    range: '<60%',
  },
  light: {
    label: 'Light',
    color: '#5AC8FA',
    range: '60-85%',
  },
  moderate: {
    label: 'Moderate',
    color: '#30D158',
    range: '85-115%',
  },
  high: {
    label: 'High',
    color: '#FF9500',
    range: '115-150%',
  },
  very_high: {
    label: 'Very High',
    color: '#FF453A',
    range: '>150%',
  },
};

// Helper to get band from percentage of baseline
export function getActivityBand(pctOfBaseline: number): ActivityBand {
  if (pctOfBaseline < 60) return 'low';
  if (pctOfBaseline < 85) return 'light';
  if (pctOfBaseline < 115) return 'moderate';
  if (pctOfBaseline < 150) return 'high';
  return 'very_high';
}

// Storage keys
export const PHYSICAL_EFFORT_STORAGE_KEYS = {
  BASELINE: '@physical_effort_baseline',
  HISTORY: '@physical_effort_history',
  LAST_SOURCE: '@physical_effort_source',
} as const;









