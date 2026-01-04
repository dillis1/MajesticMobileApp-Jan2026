import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
  Pressable,
} from 'react-native';
import Svg, { Rect, Line, Circle, Path, Text as SvgText } from 'react-native-svg';
import { SleepScoreHistoryService, SleepScoreHistoryEntry } from '../services/SleepScoreHistoryService';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem, ListItemWithBar } from './ui/List';
import { HealthMetrics, SleepOptionalModifiers, SleepScoreComponents } from '../types/health';
import HealthKitService from '../services/HealthKitBridge';
import InterpretationBlock from './ui/InterpretationBlock';
import { getSleepInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';
import { getSourceDetectionMessage, getDeeperInsightsPrompt, SleepSourceType } from '../utils/SleepSourceMessages';
import {
  SLEEP_SCORE_THRESHOLDS,
  COMPONENT_SCORE_THRESHOLDS,
  SLEEP_SCORE_COLORS,
  SLEEP_STAGE_COLORS,
  SLEEP_DURATION,
  DURATION_DEVIATION_THRESHOLDS,
  DURATION_SCORES,
  BEDTIME_DEVIATION_THRESHOLDS,
  BEDTIME_SCORES,
  RHR_IMPROVEMENT_THRESHOLDS,
  RHR_SCORES,
  HRV_IMPROVEMENT_THRESHOLDS,
  HRV_SCORES,
  AWAKENING_THRESHOLDS,
  AWAKENING_SCORES,
  STAGE_PERCENTAGE_TARGETS,
  SLEEP_SCORE_WEIGHTS,
  CHART_DIMENSIONS,
  CHART_DATA_RANGES,
  HISTORY_CHART_CONFIG,
  TIME_FORMAT,
  DATA_FETCH_DAYS,
  SPO2_DISPLAY,
  MOVEMENT_CHART,
} from '../constants/sleepConstants';

// Chart range configuration
const RANGE_CONFIG = [
  { key: '30d' as const, label: '30D', days: 30 },
  { key: '90d' as const, label: '90D', days: 90 },
  { key: '180d' as const, label: '180D', days: 180 },
  { key: '1y' as const, label: '1Y', days: 365 },
];

type ChartRange = '30d' | '90d' | '180d' | '1y' | 'all';

interface SelectedPoint {
  index: number;
  x: number;
  y: number;
  value: number;
  date: string;
}

interface SleepScoreDetailsScreenProps {
  sleepScoreComponents: SleepScoreComponents;
  visible: boolean;
  onClose: () => void;
  sleepMetrics?: HealthMetrics | null;
  stabilityData?: {  // Inline type matching runtime structure (not StabilityData from types)
    personalBaselines?: {
      hrvMean?: number;
      rhrMean?: number;
    };
  } | null;
}

// Helper function to calculate median (same pattern used in other services)
const calculateMedian = (values: number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
};

type SleepDetailSource = 'real' | 'missing';

interface SleepDetailData {
  source: SleepDetailSource;
  totalSleepMinutes: number;
  inBedMinutes: number;
  deepSleepMinutes: number;
  remSleepMinutes: number;
  lightSleepMinutes: number;
  awakeMinutes: number;
  awakenings: number;
  sleepStartTime: string;
  sleepEndTime: string;
  bedtime: string;
  chronotype: string;
  sleepStartDate?: string | null;
  sleepEndDate?: string | null;
  rhrMin?: number;
  rhrBaseline?: number;
  sdnn?: number;
  sdnnBaseline?: number;
  modifiers: SleepOptionalModifiers;
}

const hoursToMinutes = (hours?: number | null) =>
  typeof hours === 'number' && !Number.isNaN(hours) ? Math.max(0, Math.round(hours * SLEEP_DURATION.MINUTES_PER_HOUR)) : null;

const EMPTY_SLEEP_DETAIL_DATA: SleepDetailData = {
  source: 'missing',
  totalSleepMinutes: 0,
  inBedMinutes: 0,
  deepSleepMinutes: 0,
  remSleepMinutes: 0,
  lightSleepMinutes: 0,
  awakeMinutes: 0,
  awakenings: 0,
  sleepStartTime: 'N/A',
  sleepEndTime: 'N/A',
  sleepStartDate: null,
  sleepEndDate: null,
  bedtime: 'N/A',
  chronotype: 'N/A',
  rhrMin: undefined,
  rhrBaseline: undefined,
  sdnn: undefined,
  sdnnBaseline: undefined,
  modifiers: {},
};

const buildRealSleepDetailData = (metrics?: HealthMetrics | null): SleepDetailData | null => {
  if (!metrics) {
    return null;
  }

  const totalSleepMinutes = hoursToMinutes(metrics.sleepDuration);

  if (!totalSleepMinutes || totalSleepMinutes <= 0) {
    return null;
  }

  const deepSleepMinutes = hoursToMinutes(metrics.deepSleep) ?? 0;
  const remSleepMinutes = hoursToMinutes(metrics.remSleep) ?? 0;
  const lightSleepMinutes =
    hoursToMinutes(metrics.coreSleep) ?? Math.max(totalSleepMinutes - deepSleepMinutes - remSleepMinutes, 0);
  const inBedMinutes = hoursToMinutes(metrics.timeInBed) ?? totalSleepMinutes + (hoursToMinutes(metrics.awakeTime) ?? 0);
  const awakeMinutes = hoursToMinutes(metrics.awakeTime) ?? Math.max(inBedMinutes - totalSleepMinutes, 0);

  let sleepEndTime = metrics.sleepEndTime;
  if ((!sleepEndTime || sleepEndTime === 'N/A') && metrics.sleepStartTime) {
    const [startHour, startMin] = metrics.sleepStartTime.split(':').map(Number);
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = startMinutes + totalSleepMinutes;
    const endHour = Math.floor(endMinutes / 60) % 24;
    const endMinute = endMinutes % 60;
    sleepEndTime = `${endHour.toString().padStart(2, '0')}:${endMinute.toString().padStart(2, '0')}`;
  }

  const modifiers: SleepOptionalModifiers = {};
  if (metrics.bloodOxygen && metrics.bloodOxygen > 0) {
    modifiers.spo2 = metrics.bloodOxygen;
  }
  if (metrics.respirationRate && metrics.respirationRate > 0) {
    modifiers.respiration = metrics.respirationRate;
  }
  if (metrics.wristTemperature && metrics.wristTemperature > 0) {
    modifiers.wristTemp = metrics.wristTemperature;
    modifiers.wristTempBaseline = 36.5;
  }

  const rhrValue = metrics.restingHeartRate && metrics.restingHeartRate > 0 ? metrics.restingHeartRate : undefined;
  const sdnnValue = metrics.heartRateVariability && metrics.heartRateVariability > 0
    ? metrics.heartRateVariability
    : undefined;
  const sleepStartDate =
    metrics.sleepStartDate && metrics.sleepStartDate !== 'N/A' ? metrics.sleepStartDate : null;
  const sleepEndDate =
    metrics.sleepEndDate && metrics.sleepEndDate !== 'N/A' ? metrics.sleepEndDate : null;

  return {
    source: 'real',
    totalSleepMinutes,
    inBedMinutes,
    deepSleepMinutes,
    remSleepMinutes,
    lightSleepMinutes,
    awakeMinutes,
    awakenings: metrics.awakenings ?? 0,
    sleepStartTime: metrics.sleepStartTime ?? 'N/A',
    sleepEndTime: sleepEndTime ?? 'N/A',
    sleepStartDate,
    sleepEndDate,
    bedtime: metrics.sleepStartTime ?? 'N/A',
    chronotype: metrics.sleepStartTime ?? 'N/A',
    rhrMin: rhrValue,
    rhrBaseline: rhrValue,
    sdnn: sdnnValue,
    sdnnBaseline: sdnnValue,
    modifiers,
  };
};

const buildSleepDetailData = (metrics?: HealthMetrics | null): SleepDetailData => {
  const real = buildRealSleepDetailData(metrics);

  return real ?? EMPTY_SLEEP_DETAIL_DATA;
};

const formatTimeForDisplay = (time: string): string => {
  if (!time || time === 'N/A') {
    return 'N/A';
  }
  const [hours, minutes] = time.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return 'N/A';
  }
  const ampm = hours >= TIME_FORMAT.NOON_HOUR ? 'pm' : 'am';
  const displayHour = hours % TIME_FORMAT.NOON_HOUR || TIME_FORMAT.NOON_HOUR;
  return `${displayHour}:${minutes.toString().padStart(2, '0')} ${ampm}`;
};

const formatTimeWindow = (startTime: string, endTime: string): string | null => {
  const formattedStart = formatTimeForDisplay(startTime);
  const formattedEnd = formatTimeForDisplay(endTime);
  
  if (formattedStart === 'N/A' && formattedEnd === 'N/A') {
    return null;
  }
  
  if (formattedStart === 'N/A') {
    return `Until ${formattedEnd}`;
  }
  
  if (formattedEnd === 'N/A') {
    return `From ${formattedStart}`;
  }
  
  return `${formattedStart} - ${formattedEnd}`;
};

const { width } = Dimensions.get('window');

// ============================================================================
// Scoring Helper Functions (consistent with SleepScoreService)
// ============================================================================

/**
 * Gaussian score: 100 at target, decreasing with distance
 * Same formula as SleepScoreService.gaussianScore
 */
const gaussianScore = (value: number, target: number, sigma: number): number => {
  const deviation = Math.abs(value - target);
  return Math.exp(-(deviation * deviation) / (2 * sigma * sigma)) * CHART_DATA_RANGES.MAX_VALUE;
};

/**
 * Awakening score (rescaled for visual clarity)
 * Original formula: 0-2=95, 3-4=90, 5+=80
 * UI-friendly scale: lower awakenings = higher bar fill
 */
const awakeningScore = (count: number): number => {
  if (count === AWAKENING_THRESHOLDS.PERFECT) return AWAKENING_SCORES.PERFECT;
  if (count <= AWAKENING_THRESHOLDS.EXCELLENT) return AWAKENING_SCORES.EXCELLENT;
  if (count <= AWAKENING_THRESHOLDS.GOOD) return AWAKENING_SCORES.GOOD;
  if (count <= AWAKENING_THRESHOLDS.FAIR) return AWAKENING_SCORES.FAIR;
  return AWAKENING_SCORES.POOR; // 7+ awakenings
};

/**
 * Total Sleep score (Duration component)
 * Same thresholds as SleepScoreService.calculateDuration
 * Target: 7.75 hours (465 minutes)
 */
const totalSleepScore = (totalMinutes: number): number => {
  const targetMinutes = SLEEP_DURATION.TARGET_MINUTES;
  const deviationMinutes = Math.abs(totalMinutes - targetMinutes);
  const deviationHours = deviationMinutes / SLEEP_DURATION.MINUTES_PER_HOUR;
  
  if (deviationHours <= DURATION_DEVIATION_THRESHOLDS.EXCELLENT_HOURS) return DURATION_SCORES.EXCELLENT;
  if (deviationHours <= DURATION_DEVIATION_THRESHOLDS.GOOD_HOURS) return DURATION_SCORES.GOOD;
  if (deviationHours <= DURATION_DEVIATION_THRESHOLDS.FAIR_HOURS) return DURATION_SCORES.FAIR;
  if (deviationHours <= DURATION_DEVIATION_THRESHOLDS.POOR_HOURS) return DURATION_SCORES.POOR;
  return DURATION_SCORES.VERY_POOR;
};

/**
 * Bedtime deviation score
 * Same thresholds as SleepScoreService.scoreTimingDeviation
 */
const bedtimeDeviationScore = (deviationMinutes: number): number => {
  if (deviationMinutes <= BEDTIME_DEVIATION_THRESHOLDS.EXCELLENT_MINUTES) return BEDTIME_SCORES.EXCELLENT;
  if (deviationMinutes <= BEDTIME_DEVIATION_THRESHOLDS.GOOD_MINUTES) return BEDTIME_SCORES.GOOD;
  if (deviationMinutes <= BEDTIME_DEVIATION_THRESHOLDS.FAIR_MINUTES) return BEDTIME_SCORES.FAIR;
  return BEDTIME_SCORES.POOR;
};

/**
 * RHR improvement score
 * Same thresholds as SleepScoreService.scoreRHR
 * improvement = baseline - current (lower RHR is better)
 */
const rhrImprovementScore = (current: number | undefined, baseline: number | undefined): number => {
  if (current === undefined || baseline === undefined) return RHR_SCORES.NEUTRAL;
  const improvement = baseline - current;
  if (improvement >= RHR_IMPROVEMENT_THRESHOLDS.EXCELLENT) return RHR_SCORES.EXCELLENT;
  if (improvement >= RHR_IMPROVEMENT_THRESHOLDS.GOOD) return RHR_SCORES.GOOD;
  if (improvement >= RHR_IMPROVEMENT_THRESHOLDS.NEUTRAL) return RHR_SCORES.NEUTRAL;
  if (improvement >= RHR_IMPROVEMENT_THRESHOLDS.POOR) return RHR_SCORES.POOR;
  if (improvement >= RHR_IMPROVEMENT_THRESHOLDS.VERY_POOR) return RHR_SCORES.VERY_POOR;
  return RHR_SCORES.WORST;
};

/**
 * HRV (SDNN) improvement score
 * Same thresholds as SleepScoreService.scoreSDNN
 * improvement = current - baseline (higher SDNN is better)
 */
const hrvImprovementScore = (current: number | undefined, baseline: number | undefined): number => {
  if (current === undefined || baseline === undefined) return HRV_SCORES.NEUTRAL;
  const improvement = current - baseline;
  if (improvement >= HRV_IMPROVEMENT_THRESHOLDS.EXCELLENT) return HRV_SCORES.EXCELLENT;
  if (improvement >= HRV_IMPROVEMENT_THRESHOLDS.GOOD) return HRV_SCORES.GOOD;
  if (improvement >= HRV_IMPROVEMENT_THRESHOLDS.NEUTRAL) return HRV_SCORES.NEUTRAL;
  if (improvement >= HRV_IMPROVEMENT_THRESHOLDS.POOR) return HRV_SCORES.POOR;
  if (improvement >= HRV_IMPROVEMENT_THRESHOLDS.VERY_POOR) return HRV_SCORES.VERY_POOR;
  return HRV_SCORES.WORST;
};

// ============================================================================
// Movement Timeline Component
// ============================================================================

interface MovementTimelineProps {
  sleepStartMs: number;
  sleepEndMs: number;
  hrSamples: Array<{timestamp: number; value: number}>;
}

const MovementTimeline: React.FC<MovementTimelineProps> = ({
  sleepStartMs,
  sleepEndMs,
  hrSamples,
}) => {
  const GRAPH_WIDTH = width - CHART_DIMENSIONS.WIDTH_OFFSET;
  const BAR_HEIGHT = CHART_DIMENSIONS.STAGES_BAR_HEIGHT;
  
  const movementData = useMemo(() => {
    if (hrSamples.length === 0) return [];
    
    const minHR = Math.min(...hrSamples.map(s => s.value));
    const maxHR = Math.max(...hrSamples.map(s => s.value));
    const range = maxHR - minHR || 1;
    const sessionDuration = sleepEndMs - sleepStartMs || 1;
    
    return hrSamples.map(sample => ({
      x: ((sample.timestamp - sleepStartMs) / sessionDuration) * GRAPH_WIDTH,
      intensity: (sample.value - minHR) / range,
    }));
  }, [hrSamples, sleepStartMs, sleepEndMs, GRAPH_WIDTH]);
  
  if (movementData.length === 0) {
    return (
      <View style={[timelineStyles.container, timelineStyles.emptyState]}>
        <Text style={timelineStyles.emptyStateText}>No movement data</Text>
      </View>
    );
  }
  
  return (
    <View style={timelineStyles.container}>
      <View style={timelineStyles.yAxisContainer}>
        <Text style={timelineStyles.yAxisLabel}>Movement</Text>
      </View>
      <View style={timelineStyles.chartContainer}>
        <Svg width={GRAPH_WIDTH} height={MOVEMENT_CHART.HEIGHT}>
          {movementData.map((point, i) => (
            <Rect
              key={i}
              x={Math.max(0, point.x - MOVEMENT_CHART.BAR_OFFSET)}
              y={BAR_HEIGHT - (point.intensity * BAR_HEIGHT)}
              width={MOVEMENT_CHART.BAR_WIDTH}
              height={Math.max(MOVEMENT_CHART.MIN_BAR_HEIGHT, point.intensity * BAR_HEIGHT)}
              fill={`rgba(255, 255, 255, ${MOVEMENT_CHART.OPACITY})`}
              rx={1}
            />
          ))}
        </Svg>
      </View>
    </View>
  );
};

// ============================================================================
// Blood Oxygen Timeline Component
// ============================================================================

interface BloodOxygenTimelineProps {
  sleepStartMs: number;
  sleepEndMs: number;
  sleepStartTime: string;
  sleepEndTime: string;
  spo2Samples: Array<{timestamp: number; value: number}>;
}

const BloodOxygenTimeline: React.FC<BloodOxygenTimelineProps> = ({
  sleepStartMs,
  sleepEndMs,
  sleepStartTime,
  sleepEndTime,
  spo2Samples,
}) => {
  const GRAPH_WIDTH = width - CHART_DIMENSIONS.WIDTH_OFFSET;
  const CHART_HEIGHT = CHART_DIMENSIONS.BLOOD_OXYGEN_HEIGHT;
  const TOP_PADDING = CHART_DIMENSIONS.BLOOD_OXYGEN_TOP_PADDING;
  
  const oxygenData = useMemo(() => {
    if (spo2Samples.length === 0) return [];
    
    const sessionDuration = sleepEndMs - sleepStartMs || 1;
    const minSpo2 = CHART_DATA_RANGES.SPO2_MIN;
    const maxSpo2 = CHART_DATA_RANGES.SPO2_MAX;
    const range = maxSpo2 - minSpo2;
    const drawableHeight = CHART_HEIGHT - TOP_PADDING;
    
    return spo2Samples.map(sample => ({
      x: ((sample.timestamp - sleepStartMs) / sessionDuration) * GRAPH_WIDTH,
      y: TOP_PADDING + drawableHeight - ((Math.min(Math.max(sample.value, minSpo2), maxSpo2) - minSpo2) / range) * drawableHeight,
      displayValue: Math.round(sample.value * CHART_DATA_RANGES.MAX_VALUE),
    }));
  }, [spo2Samples, sleepStartMs, sleepEndMs, GRAPH_WIDTH]);
  
  const formatTimeLabel = (time: string): { time: string; ampm: string } => {
    if (!time || time === 'N/A') return { time: '--:--', ampm: '' };
    const [hours, minutes] = time.split(':').map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return { time: '--:--', ampm: '' };
    const ampm = hours >= 12 ? 'pm' : 'am';
    const displayHour = hours % 12 || 12;
    return { time: `${displayHour}:${minutes.toString().padStart(2, '0')}`, ampm };
  };
  
  const startLabel = formatTimeLabel(sleepStartTime);
  const endLabel = formatTimeLabel(sleepEndTime);
  
  if (oxygenData.length === 0) {
    return (
      <View style={[timelineStyles.container, timelineStyles.emptyState]}>
        <Text style={timelineStyles.emptyStateText}>No blood oxygen data</Text>
      </View>
    );
  }
  
  return (
    <View style={timelineStyles.container}>
      {/* Dynamic height: CHART_HEIGHT + BLOOD_OXYGEN_BOTTOM_PADDING (calculated at runtime) */}
      <View style={[timelineStyles.yAxisContainer, { height: CHART_HEIGHT + CHART_DIMENSIONS.BLOOD_OXYGEN_BOTTOM_PADDING }]}>
        <Text style={timelineStyles.yAxisLabel}>{SPO2_DISPLAY.LABEL_100}</Text>
        <Text style={timelineStyles.yAxisLabel}>{SPO2_DISPLAY.LABEL_95}</Text>
        <Text style={timelineStyles.yAxisLabel}>{SPO2_DISPLAY.LABEL_90}</Text>
      </View>
      <View style={timelineStyles.chartContainer}>
        <View style={timelineStyles.chartWrapper}>
          <Svg width={GRAPH_WIDTH} height={CHART_HEIGHT + CHART_DIMENSIONS.BLOOD_OXYGEN_BOTTOM_PADDING}>
            {/* Reference lines */}
            <Line x1={0} y1={TOP_PADDING} x2={GRAPH_WIDTH} y2={TOP_PADDING} stroke="#333" strokeWidth={1} />
            <Line x1={0} y1={CHART_HEIGHT} x2={GRAPH_WIDTH} y2={CHART_HEIGHT} stroke="#333" strokeWidth={1} />
            
            {/* Data points */}
            {oxygenData.map((point, i) => (
              <Circle
                key={i}
                cx={point.x}
                cy={point.y}
                r={SPO2_DISPLAY.POINT_RADIUS}
                fill={SLEEP_STAGE_COLORS.REM}
              />
            ))}
          </Svg>
          
          {/* Time labels */}
          <View style={timelineStyles.timeLabelsContainer}>
            <View style={[timelineStyles.timeLabelWrapper, timelineStyles.timeLabelLeft, timelineStyles.timeLabelFirst]}>
              <Text style={timelineStyles.timeLabel}>{startLabel.time}</Text>
              <Text style={timelineStyles.timeLabelAmpm}>{startLabel.ampm}</Text>
            </View>
            <View style={[timelineStyles.timeLabelWrapper, timelineStyles.timeLabelRight, timelineStyles.timeLabelLast]}>
              <Text style={timelineStyles.timeLabel}>{endLabel.time}</Text>
              <Text style={timelineStyles.timeLabelAmpm}>{endLabel.ampm}</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const SleepScoreDetailsScreen: React.FC<SleepScoreDetailsScreenProps> = ({
  sleepScoreComponents,
  visible,
  onClose,
  sleepMetrics = null,
  stabilityData = null,
}) => {
  // State hooks FIRST (React best practice)
  const [hrSamples, setHrSamples] = useState<Array<{timestamp: number; value: number}>>([]);
  const [spo2Samples, setSpo2Samples] = useState<Array<{timestamp: number; value: number}>>([]);
  const [chartsLoading, setChartsLoading] = useState(false);
  const [sleepRhrMin, setSleepRhrMin] = useState<number | null>(null);
  const [sleepSdnn, setSleepSdnn] = useState<number | null>(null);
  const [interpretation, setInterpretation] = useState<SignalInterpretation | null>(null);
  
  // Sleep Score History Chart state
  const [sleepHistory, setSleepHistory] = useState<SleepScoreHistoryEntry[]>([]);
  const [chartRange, setChartRange] = useState<ChartRange>('all');
  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null);

  const { final: sleepScore } = sleepScoreComponents;
  console.log('Sleep Metrics >>>', sleepMetrics);
  const sleepDetailData = useMemo(() => buildSleepDetailData(sleepMetrics), [sleepMetrics]);
  
  // Get source information for display
  const sourceInfo = useMemo(() => {
    const sourceType = (sleepMetrics?.sleepSourceType ?? null) as SleepSourceType;
    const hasHealthKitEntries = (sleepMetrics?.sleepStages?.length ?? 0) > 0;
    const hasDetailedStages = (hoursToMinutes(sleepMetrics?.deepSleep) ?? 0) > 0 || 
                               (hoursToMinutes(sleepMetrics?.remSleep) ?? 0) > 0;
    
    return {
      sourceType,
      hasHealthKitEntries,
      hasDetailedStages,
      detectionMessage: hasHealthKitEntries ? getSourceDetectionMessage(sourceType) : null,
      promptMessage: hasHealthKitEntries ? getDeeperInsightsPrompt(sourceType, hasDetailedStages) : null,
    };
  }, [sleepMetrics]);

  // Load interpretation when components change
  useEffect(() => {
    async function loadInterpretation() {
      if (sleepScoreComponents) {
        // Calculate efficiency (guard against division by zero/invalid)
        const efficiencyPercent = sleepDetailData.inBedMinutes > 0
          ? (sleepDetailData.totalSleepMinutes / sleepDetailData.inBedMinutes) * CHART_DATA_RANGES.MAX_VALUE
          : undefined;
        
        const interp = await getSleepInterpretation({
          score: sleepScoreComponents.final,
          components: sleepScoreComponents,
          rawData: {
            totalSleepMinutes: sleepDetailData.totalSleepMinutes,
            inBedMinutes: sleepDetailData.inBedMinutes,
            efficiencyPercent: efficiencyPercent && isFinite(efficiencyPercent) ? efficiencyPercent : undefined,
          },
        });
        setInterpretation(interp);
      }
    }
    loadInterpretation();
  }, [sleepScoreComponents, sleepDetailData]);

  // Load interpretation when components change
  useEffect(() => {
    async function loadInterpretation() {
      if (sleepScoreComponents) {
        // Calculate efficiency (guard against division by zero/invalid)
        const efficiencyPercent = sleepDetailData.inBedMinutes > 0
          ? (sleepDetailData.totalSleepMinutes / sleepDetailData.inBedMinutes) * 100
          : undefined;
        
        const interp = await getSleepInterpretation({
          score: sleepScoreComponents.final,
          components: sleepScoreComponents,
          rawData: {
            totalSleepMinutes: sleepDetailData.totalSleepMinutes,
            inBedMinutes: sleepDetailData.inBedMinutes,
            efficiencyPercent: efficiencyPercent && isFinite(efficiencyPercent) ? efficiencyPercent : undefined,
          },
        });
        setInterpretation(interp);
      }
    }
    loadInterpretation();
  }, [sleepScoreComponents, sleepDetailData]);

  // Fetch HR and SpO2 data when modal opens
  useEffect(() => {
    if (!visible || !sleepDetailData.sleepStartDate || !sleepDetailData.sleepEndDate) {
      return;
    }
    
    const fetchChartData = async () => {
      setChartsLoading(true);
      try {
        const sleepStartMs = new Date(sleepDetailData.sleepStartDate!).getTime();
        const sleepEndMs = new Date(sleepDetailData.sleepEndDate!).getTime();
        
        // Fetch HR samples and filter to sleep window
        const allHrSamples = await HealthKitService.getHistoricalHeartRateData(DATA_FETCH_DAYS.HEART_RATE);
        const filteredHr = allHrSamples
          .map(s => ({ timestamp: new Date(s.startDate).getTime(), value: Number(s.value) }))
          .filter(s => s.timestamp >= sleepStartMs && s.timestamp <= sleepEndMs);
        setHrSamples(filteredHr);
        
        // Calculate lowest HR during sleep (RHR Min)
        const sleepHrMin = filteredHr.length > 0 
          ? Math.min(...filteredHr.map(s => s.value)) 
          : null;
        setSleepRhrMin(sleepHrMin);
        
        // Fetch HRV samples (2 days to handle cross-midnight sleep sessions)
        const allHrvSamples = await HealthKitService.getHistoricalHRVData(DATA_FETCH_DAYS.HRV);
        const filteredHrv = allHrvSamples
          .map(s => ({ timestamp: new Date(s.startDate).getTime(), value: Number(s.value) }))
          .filter(s => s.timestamp >= sleepStartMs && s.timestamp <= sleepEndMs);
        
        // Calculate median SDNN during sleep (more robust than mean for HRV)
        const sleepSdnnValue = filteredHrv.length > 0
          ? calculateMedian(filteredHrv.map(s => s.value))
          : null;
        setSleepSdnn(sleepSdnnValue);
        
        // Fetch SpO2 samples and filter to sleep window
        const allSpo2Samples = await HealthKitService.getOxygenSaturationSamples(DATA_FETCH_DAYS.OXYGEN_SATURATION);
        const filteredSpo2 = allSpo2Samples
          .map(s => ({ timestamp: new Date(s.startDate).getTime(), value: Number(s.value) }))
          .filter(s => s.timestamp >= sleepStartMs && s.timestamp <= sleepEndMs);
        setSpo2Samples(filteredSpo2);
      } catch (error) {
        console.log('[SleepDetails] Error fetching chart data:', error);
      } finally {
        setChartsLoading(false);
      }
    };
    
    fetchChartData();
  }, [visible, sleepDetailData.sleepStartDate, sleepDetailData.sleepEndDate]);

  // Load sleep score history when modal opens
  useEffect(() => {
    if (visible) {
      SleepScoreHistoryService.getHistory()
        .then(setSleepHistory)
        .catch(err => console.error('[SleepDetails] Error loading history:', err));
    }
  }, [visible]);

  // Compute which range buttons to show based on available history
  const { visibleRanges, availableDays } = useMemo(() => {
    const availableDays = sleepHistory.length;
    
    // Show range only if availableDays >= range.days * 1.1
    // This ensures the range is meaningful (not near-redundant with "All")
    const validRanges = RANGE_CONFIG.filter(range => 
      availableDays >= range.days * 1.1
    );
    
    return { visibleRanges: validRanges, availableDays };
  }, [sleepHistory.length]);

  // Reset to 'all' if current range is no longer valid
  useEffect(() => {
    if (chartRange !== 'all' && !visibleRanges.find(r => r.key === chartRange)) {
      setChartRange('all');
    }
  }, [visibleRanges, chartRange]);

  // Filter history based on selected range
  const filteredHistory = useMemo(() => {
    if (sleepHistory.length === 0) return [];
    
    if (chartRange === 'all') {
      return sleepHistory;
    }
    
    const rangeConfig = RANGE_CONFIG.find(r => r.key === chartRange);
    if (!rangeConfig) return sleepHistory;
    
    const now = new Date();
    const cutoffDate = new Date(now);
    cutoffDate.setDate(cutoffDate.getDate() - rangeConfig.days);
    const cutoffStr = cutoffDate.toISOString().split('T')[0];
    
    return sleepHistory.filter(d => d.date >= cutoffStr);
  }, [sleepHistory, chartRange]);

  // Aggregate data for weekly/monthly views
  const aggregatedHistory = useMemo(() => {
    if (chartRange === '1y') {
      // Weekly aggregation
      const weeks: Map<string, number[]> = new Map();
      filteredHistory.forEach(d => {
        const date = new Date(d.date);
        const weekStart = new Date(date);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        const weekKey = weekStart.toISOString().split('T')[0];
        const existing = weeks.get(weekKey) || [];
        existing.push(d.score);
        weeks.set(weekKey, existing);
      });
      
      return Array.from(weeks.entries()).map(([date, scores]) => ({
        date,
        score: scores.reduce((a, b) => a + b, 0) / scores.length,
      })).sort((a, b) => a.date.localeCompare(b.date));
    }
    
if (chartRange === 'all' && filteredHistory.length > CHART_DATA_RANGES.MONTHLY_AGGREGATION_THRESHOLD) {
      // Monthly aggregation
      const months: Map<string, number[]> = new Map();
      filteredHistory.forEach(d => {
        const monthKey = d.date.substring(0, 7); // YYYY-MM
        const existing = months.get(monthKey) || [];
        existing.push(d.score);
        months.set(monthKey, existing);
      });
      
      return Array.from(months.entries()).map(([date, scores]) => ({
        date: `${date}-01`,
        score: scores.reduce((a, b) => a + b, 0) / scores.length,
      })).sort((a, b) => a.date.localeCompare(b.date));
    }
    
    return filteredHistory;
  }, [filteredHistory, chartRange]);

  // Format date for chart display
  const formatChartDateLabel = (dateStr: string, short: boolean = false) => {
    const date = new Date(dateStr);
    if (short) {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // Get sleep quality color and status
  const getSleepQualityColor = (score: number): string => {
    if (score >= SLEEP_SCORE_THRESHOLDS.EXCELLENT) return SLEEP_SCORE_COLORS.EXCELLENT;
    if (score >= SLEEP_SCORE_THRESHOLDS.GOOD) return SLEEP_SCORE_COLORS.GOOD;
    if (score >= SLEEP_SCORE_THRESHOLDS.FAIR) return SLEEP_SCORE_COLORS.FAIR;
    return SLEEP_SCORE_COLORS.POOR;
  };

  const getSleepQualityStatus = (score: number): string => {
    if (score >= SLEEP_SCORE_THRESHOLDS.EXCELLENT) return 'Excellent';
    if (score >= SLEEP_SCORE_THRESHOLDS.GOOD) return 'Good';
    if (score >= SLEEP_SCORE_THRESHOLDS.FAIR) return 'Fair';
    return 'Poor';
  };

  // Format values for display
  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  const formatSleepDate = (dateString?: string | null): string | null => {
    if (!dateString || dateString === 'N/A') {
      return null;
    }

    const parsed = new Date(dateString);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }

    return parsed.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  const sleepSessionDate = useMemo(() => {
    const startLabel = formatSleepDate(sleepDetailData.sleepStartDate);
    const endLabel = formatSleepDate(sleepDetailData.sleepEndDate);

    if (startLabel && endLabel) {
      if (startLabel === endLabel) {
        return startLabel;
      }
      return `${startLabel} → ${endLabel}`;
    }

    return startLabel ?? endLabel ?? null;
  }, [sleepDetailData.sleepStartDate, sleepDetailData.sleepEndDate]);

  const sleepTimeWindow = useMemo(() => {
    return formatTimeWindow(sleepDetailData.sleepStartTime, sleepDetailData.sleepEndTime);
  }, [sleepDetailData.sleepStartTime, sleepDetailData.sleepEndTime]);

  // Format session line: "Session: Thu, Dec 25 · 12:01 am – 11:09 am"
  const formattedSessionLine = useMemo(() => {
    const datePart = sleepSessionDate;
    const timePart = sleepTimeWindow?.replace(' - ', ' – '); // Replace hyphen with en-dash
    
    if (datePart && timePart) {
      return `Session: ${datePart} · ${timePart}`;
    } else if (datePart) {
      return `Session: ${datePart}`;
    } else if (timePart) {
      return `Session: ${timePart}`;
    }
    return null;
  }, [sleepSessionDate, sleepTimeWindow]);

  // Calculate sleep stage data
  const sleepStageData = useMemo(() => {
    // inBedMinutes already includes fallback logic (timeInBed OR totalSleepMinutes + awakeTime)
    // So we can use it directly as totalDuration
    const totalDuration = sleepDetailData.inBedMinutes;
    return {
      timeAsleep: sleepDetailData.totalSleepMinutes,
      totalDuration: totalDuration,
      deepSleep: sleepDetailData.deepSleepMinutes,
      remSleep: sleepDetailData.remSleepMinutes,
      lightSleep: sleepDetailData.lightSleepMinutes,
      awakeTime: sleepDetailData.awakeMinutes,
      sleepStartTime: sleepDetailData.sleepStartTime,
      sleepEndTime: sleepDetailData.sleepEndTime,
    };
  }, [sleepDetailData]);

  // Calculate percentages
  const sleepStagePercentages = useMemo(() => {
    const total = sleepStageData.timeAsleep;
    if (total === 0) return { rem: 0, light: 0, deep: 0 };
    return {
      rem: Math.round((sleepStageData.remSleep / total) * CHART_DATA_RANGES.MAX_VALUE),
      light: Math.round((sleepStageData.lightSleep / total) * CHART_DATA_RANGES.MAX_VALUE),
      deep: Math.round((sleepStageData.deepSleep / total) * CHART_DATA_RANGES.MAX_VALUE),
    };
  }, [sleepStageData]);

  const sleepEfficiencyPercent = useMemo(() => {
    if (sleepStageData.totalDuration === 0) return 0;
    return Math.round((sleepStageData.timeAsleep / sleepStageData.totalDuration) * CHART_DATA_RANGES.MAX_VALUE);
  }, [sleepStageData]);

  // Calculate bar fill percentages for Contributing Factors
  const barFills = useMemo(() => {
    // Use sum of stages for percentage calculation (NOT sleepDuration which may differ)
    const actualTotalSleep = sleepDetailData.lightSleepMinutes + 
                             sleepDetailData.deepSleepMinutes + 
                             sleepDetailData.remSleepMinutes;
    
    // Stage percentages (relative to actual sleep stages total)
    const corePercent = actualTotalSleep > 0 ? (sleepDetailData.lightSleepMinutes / actualTotalSleep) * CHART_DATA_RANGES.MAX_VALUE : 0;
    const deepPercent = actualTotalSleep > 0 ? (sleepDetailData.deepSleepMinutes / actualTotalSleep) * CHART_DATA_RANGES.MAX_VALUE : 0;
    const remPercent = actualTotalSleep > 0 ? (sleepDetailData.remSleepMinutes / actualTotalSleep) * CHART_DATA_RANGES.MAX_VALUE : 0;
    
    // For bedtime, we'd need deviation from median/chronotype
    // Since we don't have history here, default to 100 (on-target)
    // In a real implementation, this would compare to user's typical bedtime
    const bedtimeDeviation = 0; // Placeholder - would need bedtime history
    
    // Use sleep-session RHR Min (lowest HR during sleep), fallback to general RHR
    const effectiveRhr = sleepRhrMin ?? sleepDetailData.rhrMin;
    
    // Use stability baseline ONLY if valid (> 0), else fallback to current value
    // NOTE: When baseline === current, score will be 75% (neutral). This is intentional
    // when no historical baseline exists - it indicates "no comparison available".
    const effectiveRhrBaseline = 
      (stabilityData?.personalBaselines?.rhrMean ?? 0) > 0
        ? stabilityData!.personalBaselines!.rhrMean
        : sleepDetailData.rhrMin;  // Fallback: neutral score (intentional)
    
    // Use sleep-session SDNN (median HRV during sleep), fallback to general HRV
    const effectiveSdnn = sleepSdnn ?? sleepDetailData.sdnn;
    
    // Same baseline fallback logic for HRV
    const effectiveSdnnBaseline = 
      (stabilityData?.personalBaselines?.hrvMean ?? 0) > 0
        ? stabilityData!.personalBaselines!.hrvMean
        : sleepDetailData.sdnn;  // Fallback: neutral score (intentional)
    
    return {
      totalSleep: totalSleepScore(actualTotalSleep),
      coreSleep: gaussianScore(corePercent, STAGE_PERCENTAGE_TARGETS.CORE, STAGE_PERCENTAGE_TARGETS.CORE_SIGMA),
      deepSleep: gaussianScore(deepPercent, STAGE_PERCENTAGE_TARGETS.DEEP, STAGE_PERCENTAGE_TARGETS.DEEP_SIGMA),
      remSleep: gaussianScore(remPercent, STAGE_PERCENTAGE_TARGETS.REM, STAGE_PERCENTAGE_TARGETS.REM_SIGMA),
      awakenings: awakeningScore(sleepDetailData.awakenings),
      bedtime: bedtimeDeviationScore(bedtimeDeviation),
      rhrMin: rhrImprovementScore(effectiveRhr, effectiveRhrBaseline),
      hrv: hrvImprovementScore(effectiveSdnn, effectiveSdnnBaseline),
    };
  }, [sleepDetailData, sleepRhrMin, sleepSdnn, stabilityData]);

  // Calculate stage percentages for display
  const stagePercentages = useMemo(() => {
    const actualTotalSleep = sleepDetailData.lightSleepMinutes + 
                             sleepDetailData.deepSleepMinutes + 
                             sleepDetailData.remSleepMinutes;
    if (actualTotalSleep === 0) return { core: 0, deep: 0, rem: 0 };
    return {
      core: Math.round((sleepDetailData.lightSleepMinutes / actualTotalSleep) * 100),
      deep: Math.round((sleepDetailData.deepSleepMinutes / actualTotalSleep) * 100),
      rem: Math.round((sleepDetailData.remSleepMinutes / actualTotalSleep) * 100),
    };
  }, [sleepDetailData]);

  // Calculate actual total sleep (sum of stages)
  const actualTotalSleepMinutes = sleepDetailData.lightSleepMinutes + 
                                   sleepDetailData.deepSleepMinutes + 
                                   sleepDetailData.remSleepMinutes;

  // Get component color for calculations
  const getComponentColor = (value: number): string => {
    if (value >= COMPONENT_SCORE_THRESHOLDS.HIGH) return SLEEP_SCORE_COLORS.EXCELLENT;
    if (value >= COMPONENT_SCORE_THRESHOLDS.MEDIUM) return SLEEP_SCORE_COLORS.GOOD;
    if (value >= COMPONENT_SCORE_THRESHOLDS.LOW) return SLEEP_SCORE_COLORS.FAIR;
    return SLEEP_SCORE_COLORS.POOR;
  };

  // Helper function to get calculation value style with dynamic color
  const getCalculationValueStyle = (value: number) => [
    styles.calculationValue,
    { color: getComponentColor(value) },
  ];

  // Helper function to get final value style with dynamic color
  const getFinalValueStyle = (score: number) => [
    styles.finalValue,
    { color: getSleepQualityColor(score) },
  ];

  // Render Sleep Score History Chart
  const renderSleepScoreChart = () => {
    if (aggregatedHistory.length === 0) {
      return (
        <View style={styles.emptyChart}>
          <Text style={styles.emptyChartText}>No sleep history available yet</Text>
          <Text style={styles.emptyChartSubtext}>Your sleep scores will appear here over time</Text>
        </View>
      );
    }

    const chartWidth = width - CHART_DIMENSIONS.HISTORY_CHART_WIDTH_OFFSET;
    const chartHeight = CHART_DIMENSIONS.HISTORY_CHART_HEIGHT;
    const padding = {
      top: CHART_DIMENSIONS.HISTORY_PADDING_TOP,
      right: CHART_DIMENSIONS.HISTORY_PADDING_RIGHT,
      bottom: CHART_DIMENSIONS.HISTORY_PADDING_BOTTOM,
      left: CHART_DIMENSIONS.HISTORY_PADDING_LEFT,
    };
    const graphWidth = chartWidth - padding.left - padding.right;
    const graphHeight = chartHeight - padding.top - padding.bottom;

    // Fixed 0-100 scale for sleep scores
    const minValue = CHART_DATA_RANGES.MIN_VALUE;
    const maxValue = CHART_DATA_RANGES.MAX_VALUE;
    const valueRange = maxValue - minValue;

    // Generate path and points data
    const points = aggregatedHistory.map((d, i) => {
      const x = padding.left + (i / Math.max(aggregatedHistory.length - 1, 1)) * graphWidth;
      const y = padding.top + (1 - (d.score - minValue) / valueRange) * graphHeight;
      return { x, y, value: d.score, date: d.date };
    });

    const pathD = points.map((p, i) => 
      `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`
    ).join(' ');

    // X-axis date labels (first, middle, last)
    const xAxisDates = [
      { index: 0, label: formatChartDateLabel(aggregatedHistory[0].date, true) },
      { index: Math.floor(aggregatedHistory.length / 2), label: formatChartDateLabel(aggregatedHistory[Math.floor(aggregatedHistory.length / 2)]?.date, true) },
      { index: aggregatedHistory.length - 1, label: formatChartDateLabel(aggregatedHistory[aggregatedHistory.length - 1].date, true) },
    ].filter((d, i, arr) => 
      // Remove duplicates for small datasets
      i === 0 || arr[i - 1].index !== d.index
    );

    return (
      <View>
        <Pressable
          onPress={(event) => {
            if (points.length === 0) return;
            
            const touchX = event.nativeEvent.locationX;
            
            // Find nearest point by X-axis distance
            let nearestIndex = 0;
            let minDistance = Infinity;
            points.forEach((p, i) => {
              const distance = Math.abs(p.x - touchX);
              if (distance < minDistance) {
                minDistance = distance;
                nearestIndex = i;
              }
            });
            
            const nearest = points[nearestIndex];
            setSelectedPoint(
              selectedPoint?.index === nearestIndex
                ? null
                : { index: nearestIndex, x: nearest.x, y: nearest.y, value: nearest.value, date: nearest.date }
            );
          }}
        >
          <Svg width={chartWidth} height={chartHeight}>
            {/* Y-axis labels - fixed 0-100 scale */}
            <SvgText
              x={padding.left - 8}
              y={padding.top + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              100
            </SvgText>
            <SvgText
              x={padding.left - 8}
              y={padding.top + graphHeight * 0.25 + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              75
            </SvgText>
            <SvgText
              x={padding.left - 8}
              y={padding.top + graphHeight * 0.5 + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              50
            </SvgText>
            <SvgText
              x={padding.left - 8}
              y={padding.top + graphHeight * 0.75 + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              25
            </SvgText>
            <SvgText
              x={padding.left - 8}
              y={padding.top + graphHeight + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              0
            </SvgText>

            {/* X-axis date labels */}
            {xAxisDates.map((d) => (
              <SvgText
                key={d.index}
                x={points[d.index]?.x || padding.left}
                y={chartHeight - 8}
                fontSize={10}
                fill={HEALTH_COLORS.text.muted}
                textAnchor="middle"
              >
                {d.label}
              </SvgText>
            ))}

            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => (
              <Line
                key={i}
                x1={padding.left}
                y1={padding.top + ratio * graphHeight}
                x2={chartWidth - padding.right}
                y2={padding.top + ratio * graphHeight}
                stroke={HEALTH_COLORS.cardBorder}
                strokeWidth={1}
                opacity={HISTORY_CHART_CONFIG.GRID_LINE_OPACITY}
              />
            ))}

            {/* Vertical indicator line at selected point */}
            {selectedPoint && (
              <Line
                x1={selectedPoint.x}
                y1={padding.top}
                x2={selectedPoint.x}
                y2={padding.top + graphHeight}
                stroke={HEALTH_COLORS.text.muted}
                strokeWidth={1}
                strokeDasharray="4,4"
              />
            )}

            {/* Data line */}
            <Path
              d={pathD}
              stroke={SLEEP_SCORE_COLORS.PRIMARY}
              strokeWidth={HISTORY_CHART_CONFIG.LINE_STROKE_WIDTH}
              fill="none"
            />

            {/* Data points */}
            {points.map((p, i) => (
              <Circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={selectedPoint?.index === i ? HISTORY_CHART_CONFIG.POINT_RADIUS_SELECTED : HISTORY_CHART_CONFIG.POINT_RADIUS_NORMAL}
                fill={SLEEP_SCORE_COLORS.PRIMARY}
              />
            ))}

            {/* Selected point highlight ring */}
            {selectedPoint && (
              <Circle
                cx={selectedPoint.x}
                cy={selectedPoint.y}
                r={HISTORY_CHART_CONFIG.SELECTED_RING_RADIUS}
                fill="transparent"
                stroke={SLEEP_SCORE_COLORS.PRIMARY}
                strokeWidth={HISTORY_CHART_CONFIG.LINE_STROKE_WIDTH}
                opacity={HISTORY_CHART_CONFIG.SELECTED_RING_OPACITY}
              />
            )}
          </Svg>
        </Pressable>

        {/* Tooltip for selected point */}
        {selectedPoint && (
          <View style={styles.chartTooltip}>
            <Text style={styles.chartTooltipValue}>
              {Math.round(selectedPoint.value)}
            </Text>
            <Text style={styles.chartTooltipDate}>
              {formatChartDateLabel(selectedPoint.date)}
            </Text>
          </View>
        )}

        {/* Context microcopy for limited data */}
        {chartRange === 'all' && availableDays > 0 && availableDays < 30 && (
          <Text style={styles.chartInfo}>
            Showing all available data ({availableDays} {availableDays === 1 ? 'day' : 'days'})
          </Text>
        )}
      </View>
    );
  };

  // Render Sleep Score History Chart
  const renderSleepScoreChart = () => {
    if (aggregatedHistory.length === 0) {
      return (
        <View style={styles.emptyChart}>
          <Text style={styles.emptyChartText}>No sleep history available yet</Text>
          <Text style={styles.emptyChartSubtext}>Your sleep scores will appear here over time</Text>
        </View>
      );
    }

    const chartWidth = width - 64;
    const chartHeight = 180;
    const padding = { top: 24, right: 16, bottom: 40, left: 40 };
    const graphWidth = chartWidth - padding.left - padding.right;
    const graphHeight = chartHeight - padding.top - padding.bottom;

    // Fixed 0-100 scale for sleep scores
    const minValue = 0;
    const maxValue = 100;
    const valueRange = maxValue - minValue;

    // Generate path and points data (with internal horizontal padding)
    const horizontalPadding = 16;
    const effectiveWidth = graphWidth - 2 * horizontalPadding;
    const points = aggregatedHistory.map((d, i) => {
      const x = padding.left + horizontalPadding + (i / Math.max(aggregatedHistory.length - 1, 1)) * effectiveWidth;
      const y = padding.top + (1 - (d.score - minValue) / valueRange) * graphHeight;
      return { x, y, value: d.score, date: d.date };
    });

    const pathD = points.map((p, i) => 
      `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`
    ).join(' ');

    // X-axis date labels (first, middle, last)
    const xAxisDates = [
      { index: 0, label: formatChartDateLabel(aggregatedHistory[0].date, true) },
      { index: Math.floor(aggregatedHistory.length / 2), label: formatChartDateLabel(aggregatedHistory[Math.floor(aggregatedHistory.length / 2)]?.date, true) },
      { index: aggregatedHistory.length - 1, label: formatChartDateLabel(aggregatedHistory[aggregatedHistory.length - 1].date, true) },
    ].filter((d, i, arr) => 
      // Remove duplicates for small datasets
      i === 0 || arr[i - 1].index !== d.index
    );

    return (
      <View>
        <Pressable
          onPress={(event) => {
            if (points.length === 0) return;
            
            const touchX = event.nativeEvent.locationX;
            
            // Find nearest point by X-axis distance
            let nearestIndex = 0;
            let minDistance = Infinity;
            points.forEach((p, i) => {
              const distance = Math.abs(p.x - touchX);
              if (distance < minDistance) {
                minDistance = distance;
                nearestIndex = i;
              }
            });
            
            const nearest = points[nearestIndex];
            setSelectedPoint(
              selectedPoint?.index === nearestIndex
                ? null
                : { index: nearestIndex, x: nearest.x, y: nearest.y, value: nearest.value, date: nearest.date }
            );
          }}
        >
          <Svg width={chartWidth} height={chartHeight}>
            {/* Y-axis labels - fixed 0-100 scale */}
            <SvgText
              x={padding.left - 8}
              y={padding.top + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              100
            </SvgText>
            <SvgText
              x={padding.left - 8}
              y={padding.top + graphHeight * 0.25 + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              75
            </SvgText>
            <SvgText
              x={padding.left - 8}
              y={padding.top + graphHeight * 0.5 + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              50
            </SvgText>
            <SvgText
              x={padding.left - 8}
              y={padding.top + graphHeight * 0.75 + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              25
            </SvgText>
            <SvgText
              x={padding.left - 8}
              y={padding.top + graphHeight + 4}
              fontSize={10}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              0
            </SvgText>

            {/* X-axis date labels */}
            {xAxisDates.map((d) => (
              <SvgText
                key={d.index}
                x={points[d.index]?.x || padding.left}
                y={chartHeight - 8}
                fontSize={10}
                fill={HEALTH_COLORS.text.muted}
                textAnchor="middle"
              >
                {d.label}
              </SvgText>
            ))}

            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => (
              <Line
                key={i}
                x1={padding.left}
                y1={padding.top + ratio * graphHeight}
                x2={chartWidth - padding.right}
                y2={padding.top + ratio * graphHeight}
                stroke={HEALTH_COLORS.cardBorder}
                strokeWidth={1}
                opacity={0.3}
              />
            ))}

            {/* Vertical indicator line at selected point */}
            {selectedPoint && (
              <Line
                x1={selectedPoint.x}
                y1={padding.top}
                x2={selectedPoint.x}
                y2={padding.top + graphHeight}
                stroke={HEALTH_COLORS.text.muted}
                strokeWidth={1}
                strokeDasharray="4,4"
              />
            )}

            {/* Data line */}
            <Path
              d={pathD}
              stroke="#0A84FF"
              strokeWidth={2}
              fill="none"
            />

            {/* Data points */}
            {points.map((p, i) => (
              <Circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={selectedPoint?.index === i ? 5 : 3}
                fill="#0A84FF"
              />
            ))}

            {/* Selected point highlight ring */}
            {selectedPoint && (
              <Circle
                cx={selectedPoint.x}
                cy={selectedPoint.y}
                r={8}
                fill="transparent"
                stroke="#0A84FF"
                strokeWidth={2}
                opacity={0.5}
              />
            )}
          </Svg>
        </Pressable>

        {/* Tooltip for selected point */}
        {selectedPoint && (
          <View style={styles.chartTooltip}>
            <Text style={styles.chartTooltipValue}>
              {Math.round(selectedPoint.value)}
            </Text>
            <Text style={styles.chartTooltipDate}>
              {formatChartDateLabel(selectedPoint.date)}
            </Text>
          </View>
        )}

        {/* Context microcopy for limited data */}
        {chartRange === 'all' && availableDays > 0 && availableDays < 30 && (
          <Text style={styles.chartInfo}>
            Showing all available data ({availableDays} {availableDays === 1 ? 'day' : 'days'})
          </Text>
        )}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Sleep Score Details</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Score + Status */}
          <View style={styles.scoreSection}>
            <Text style={styles.scoreValue}>{Math.round(sleepScore)}</Text>
            <Text style={[styles.scoreStatusLarge, styles.scoreStatusPrimary]}>
              {getSleepQualityStatus(sleepScore)}
            </Text>
          </View>

          {/* Interpretation Block */}
          {interpretation && (
            <InterpretationBlock
              interpretation={interpretation}
              accentColor={getSleepQualityColor(sleepScore)}
            />
          )}

          {/* Apple Watch Prompt - Prominently displayed */}
          {(!sourceInfo.hasHealthKitEntries || sourceInfo.promptMessage) && (
            <View style={styles.appleWatchPrompt}>
              <Text style={styles.appleWatchPromptIcon}>⌚</Text>
              <View style={styles.appleWatchPromptContent}>
                <Text style={styles.appleWatchPromptTitle}>
                  {!sourceInfo.hasHealthKitEntries 
                    ? 'Wear Your Apple Watch Overnight'
                    : 'Unlock Deeper Insights'}
                </Text>
                <Text style={styles.appleWatchPromptText}>
                  {!sourceInfo.hasHealthKitEntries
                    ? 'Wear your Apple Watch overnight and grant Health permissions so we can ingest real sleep durations, stages, and timing. Until then, your sleep score and details will remain at 0.'
                    : sourceInfo.promptMessage}
                </Text>
              </View>
            </View>
          )}

          {/* Contributing Factors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributing Factors</Text>
            <ListSection>
              <ListItemWithBar
                label="Total Sleep"
                value={formatTime(actualTotalSleepMinutes)}
                barFillPercent={barFills.totalSleep}
              />
              <ListItemWithBar
                label="Core Sleep"
                value={`${formatTime(sleepStageData.lightSleep)}, ${stagePercentages.core}%`}
                barFillPercent={barFills.coreSleep}
              />
              <ListItemWithBar
                label="Deep Sleep"
                value={`${formatTime(sleepStageData.deepSleep)}, ${stagePercentages.deep}%`}
                barFillPercent={barFills.deepSleep}
              />
              <ListItemWithBar
                label="REM Sleep"
                value={`${formatTime(sleepStageData.remSleep)}, ${stagePercentages.rem}%`}
                barFillPercent={barFills.remSleep}
              />
              <ListItemWithBar
                label="Awakenings"
                value={`${sleepDetailData.awakenings}`}
                barFillPercent={barFills.awakenings}
              />
              <ListItemWithBar
                label="Bedtime"
                value={formatTimeForDisplay(sleepDetailData.sleepStartTime)}
                barFillPercent={barFills.bedtime}
              />
              {/* Show placeholder while loading sleep-session data, then actual bars */}
              {chartsLoading ? (
                <ListItemWithBar
                  label="Lowest Sleeping HR"
                  value="Loading..."
                  barFillPercent={0}
                  barColor={SLEEP_SCORE_COLORS.GRAY}
                />
              ) : (
                <ListItemWithBar
                  label="Lowest Sleeping HR"
                  value={
                    (sleepRhrMin ?? sleepDetailData.rhrMin)
                      ? `${formatValue(sleepRhrMin ?? sleepDetailData.rhrMin)} bpm`
                      : 'N/A'
                  }
                  barFillPercent={barFills.rhrMin}
                />
              )}
              {chartsLoading ? (
                <ListItemWithBar
                  label="Heart Rate Variability"
                  value="Loading..."
                  barFillPercent={0}
                  barColor={SLEEP_SCORE_COLORS.GRAY}
                />
              ) : (
                <ListItemWithBar
                  label="Heart Rate Variability"
                  value={
                    (sleepSdnn ?? sleepDetailData.sdnn)
                      ? `${formatValue(sleepSdnn ?? sleepDetailData.sdnn)} ms`
                      : 'N/A'
                  }
                  barFillPercent={barFills.hrv}
                />
              )}
            </ListSection>
          </View>

          {/* Session Timing */}
          {formattedSessionLine && (
            <Text style={styles.sessionLine}>{formattedSessionLine}</Text>
          )}

          {/* Time Asleep Summary */}
          <View style={styles.timeAsleepSection}>
            <View style={styles.timeAsleepHeader}>
              <Text style={styles.timeAsleepTitle}>Time asleep</Text>
              <TouchableOpacity style={styles.infoButton}>
                <Text style={styles.infoButtonText}>ⓘ</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.timeAsleepValueContainer}>
              <Text style={styles.timeAsleepHours}>{Math.floor(sleepStageData.timeAsleep / 60)}</Text>
              <Text style={styles.timeAsleepUnit}>h</Text>
              <Text style={styles.timeAsleepMinutes}>{Math.round(sleepStageData.timeAsleep % 60)}</Text>
              <Text style={styles.timeAsleepUnit}>m</Text>
            </View>
            <Text style={styles.totalDurationText}>
              Total duration (time in bed) {formatTime(sleepStageData.totalDuration)}
            </Text>
          </View>

          {/* Sleep Stages Timeline Graph */}
          <View style={styles.stagesTimelineSection}>
            <SleepStagesTimeline
              sleepStartDate={sleepDetailData.sleepStartDate ?? null}
              sleepEndDate={sleepDetailData.sleepEndDate ?? null}
              sleepStages={sleepMetrics?.sleepStages ?? []}
              sleepStartTime={sleepStageData.sleepStartTime}
              sleepEndTime={sleepStageData.sleepEndTime}
              deepSleep={sleepStageData.deepSleep}
              remSleep={sleepStageData.remSleep}
              lightSleep={sleepStageData.lightSleep}
              awakeTime={sleepStageData.awakeTime}
              totalDuration={sleepStageData.totalDuration}
            />
          </View>

          {/* Sleep Stage Breakdown List */}
          <View style={styles.stageBreakdownSection}>
            <SleepStageBreakdown
              awakeTime={sleepStageData.awakeTime}
              remSleep={sleepStageData.remSleep}
              remPercentage={sleepStagePercentages.rem}
              lightSleep={sleepStageData.lightSleep}
              lightPercentage={sleepStagePercentages.light}
              deepSleep={sleepStageData.deepSleep}
              deepPercentage={sleepStagePercentages.deep}
            />
          </View>

          {/* Blood Oxygen Timeline */}
          {sleepDetailData.sleepStartDate && sleepDetailData.sleepEndDate && (
            <View style={styles.stagesTimelineSection}>
              <Text style={styles.timeAsleepTitle}>Blood Oxygen Saturation</Text>
              <BloodOxygenTimeline
                sleepStartMs={new Date(sleepDetailData.sleepStartDate).getTime()}
                sleepEndMs={new Date(sleepDetailData.sleepEndDate).getTime()}
                sleepStartTime={sleepDetailData.sleepStartTime}
                sleepEndTime={sleepDetailData.sleepEndTime}
                spo2Samples={spo2Samples}
              />
            </View>
          )}

          {/* Sleep Quality Chart */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Sleep Quality</Text>
            
            {/* Show chart only when there are 2+ data points */}
            {sleepHistory.length >= 2 ? (
              <>
                {/* Range selector - shows only meaningful ranges based on available data */}
                <View style={styles.rangeSelector}>
                  {visibleRanges.map((range) => (
                    <TouchableOpacity
                      key={range.key}
                      style={[
                        styles.rangeButton,
                        chartRange === range.key && styles.rangeButtonActive,
                      ]}
                      onPress={() => {
                        setChartRange(range.key);
                        setSelectedPoint(null);
                      }}
                    >
                      <Text style={[
                        styles.rangeButtonText,
                        chartRange === range.key && styles.rangeButtonTextActive,
                      ]}>
                        {range.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={[
                      styles.rangeButton,
                      chartRange === 'all' && styles.rangeButtonActive,
                    ]}
                    onPress={() => {
                      setChartRange('all');
                      setSelectedPoint(null);
                    }}
                  >
                    <Text style={[
                      styles.rangeButtonText,
                      chartRange === 'all' && styles.rangeButtonTextActive,
                    ]}>
                      All
                    </Text>
                  </TouchableOpacity>
                </View>
                
                {/* Chart */}
                {renderSleepScoreChart()}
              </>
            ) : (
              /* Insufficient data state - need 2+ nights for trends */
              <View style={styles.insufficientDataContainer}>
                <Text style={styles.insufficientDataIcon}>🕐</Text>
                <Text style={styles.insufficientDataText}>Trends start after 2 nights</Text>
              </View>
            )}
          </View>

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>
            
            {/* Duration Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Duration ({SLEEP_SCORE_WEIGHTS.DURATION * 100}%)</Text>
                <Text style={styles.calculationFormula}>
                  Sleep time vs baseline need ({SLEEP_DURATION.MIN_HOURS}-{SLEEP_DURATION.MAX_HOURS} hrs)
                </Text>
                <Text style={styles.calculationDetail}>
                  Target: {Math.floor(SLEEP_DURATION.TARGET_MINUTES / TIME_FORMAT.MINUTES_PER_HOUR)}h {SLEEP_DURATION.TARGET_MINUTES % TIME_FORMAT.MINUTES_PER_HOUR}m, Current: {formatTime(sleepStageData.timeAsleep)}
                </Text>
              </View>
              <Text style={getCalculationValueStyle((sleepScoreComponents as any).duration || 0)}>
                {Math.round((sleepScoreComponents as any).duration || 0)}
              </Text>
            </View>

            {/* Efficiency Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Efficiency ({SLEEP_SCORE_WEIGHTS.EFFICIENCY * 100}%)</Text>
                <Text style={styles.calculationFormula}>
                  asleep / inBed ratio
                </Text>
                <Text style={styles.calculationDetail}>
                  Sleep efficiency: {sleepEfficiencyPercent}%
                </Text>
              </View>
              <Text style={getCalculationValueStyle((sleepScoreComponents as any).efficiency || 0)}>
                {Math.round((sleepScoreComponents as any).efficiency || 0)}
              </Text>
            </View>

            {/* Restfulness Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Restfulness ({SLEEP_SCORE_WEIGHTS.RESTFULNESS * 100}%)</Text>
                <Text style={styles.calculationFormula}>
                  Based on wake fragmentation
                </Text>
                <Text style={styles.calculationDetail}>
                  {sleepDetailData.awakenings} awakenings, {formatTime(sleepDetailData.awakeMinutes)} wake time
                </Text>
              </View>
              <Text style={getCalculationValueStyle((sleepScoreComponents as any).restfulness || 0)}>
                {Math.round((sleepScoreComponents as any).restfulness || 0)}
              </Text>
            </View>

            {/* Stage Balance Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Stage Balance ({SLEEP_SCORE_WEIGHTS.STAGE_BALANCE * 100}%)</Text>
                <Text style={styles.calculationFormula}>
                  REM + Deep sleep percentages
                </Text>
                <Text style={styles.calculationDetail}>
                  REM: {sleepStagePercentages.rem}%, Deep: {sleepStagePercentages.deep}%
                </Text>
              </View>
              <Text style={getCalculationValueStyle((sleepScoreComponents as any).stageBalance || 0)}>
                {Math.round((sleepScoreComponents as any).stageBalance || 0)}
              </Text>
            </View>

            {/* Timing Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Timing ({SLEEP_SCORE_WEIGHTS.TIMING * 100}%)</Text>
                <Text style={styles.calculationFormula}>
                  Bedtime consistency vs chronotype
                </Text>
                <Text style={styles.calculationDetail}>
                  Bedtime: {sleepDetailData.bedtime}, Chronotype: {sleepDetailData.chronotype}
                </Text>
              </View>
              <Text style={getCalculationValueStyle(sleepScoreComponents.timing)}>
                {Math.round(sleepScoreComponents.timing)}
              </Text>
            </View>

            {/* Restoration Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Restoration (20%)</Text>
                <Text style={styles.calculationFormula}>
                  RHR + SDNN vs personal baselines
                </Text>
                <Text style={styles.calculationDetail}>
                  RHR: {sleepDetailData.rhrMin ? formatValue(sleepDetailData.rhrMin) : 'N/A'} bpm (baseline: {sleepDetailData.rhrBaseline ? formatValue(sleepDetailData.rhrBaseline) : 'N/A'}), SDNN: {sleepDetailData.sdnn ? formatValue(sleepDetailData.sdnn) : 'N/A'} ms (baseline: {sleepDetailData.sdnnBaseline ? formatValue(sleepDetailData.sdnnBaseline) : 'N/A'})
                </Text>
              </View>
              <Text style={getCalculationValueStyle(sleepScoreComponents.restoration)}>
                {Math.round(sleepScoreComponents.restoration)}
              </Text>
            </View>

            {/* Modifiers Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Modifiers (≤5%)</Text>
                <Text style={styles.calculationFormula}>
                  SpO₂, respiration, temperature penalties
                </Text>
                <Text style={styles.calculationDetail}>
                  SpO₂: {sleepDetailData.modifiers.spo2 ? formatValue(sleepDetailData.modifiers.spo2) : 'N/A'}%, Respiration: {sleepDetailData.modifiers.respiration ? formatValue(sleepDetailData.modifiers.respiration) : 'N/A'} bpm, Temp: {sleepDetailData.modifiers.wristTemp ? formatValue(sleepDetailData.modifiers.wristTemp, 1) : 'N/A'}°C
                </Text>
              </View>
              <Text style={getCalculationValueStyle(Math.abs((sleepScoreComponents as any).modifiers || 0))}>
                {((sleepScoreComponents as any).modifiers || 0) > 0 ? '+' : ''}{Math.round((sleepScoreComponents as any).modifiers || 0)}
              </Text>
            </View>

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Sleep Score</Text>
                <Text style={styles.finalFormula}>
                  {SLEEP_SCORE_WEIGHTS.DURATION} × {Math.round((sleepScoreComponents as any).duration || 0)} + {SLEEP_SCORE_WEIGHTS.EFFICIENCY} × {Math.round((sleepScoreComponents as any).efficiency || 0)} + {SLEEP_SCORE_WEIGHTS.RESTFULNESS} × {Math.round((sleepScoreComponents as any).restfulness || 0)} +{'\n'}
                  {SLEEP_SCORE_WEIGHTS.STAGE_BALANCE} × {Math.round((sleepScoreComponents as any).stageBalance || 0)} + {SLEEP_SCORE_WEIGHTS.TIMING} × {Math.round(sleepScoreComponents.timing)} + {SLEEP_SCORE_WEIGHTS.RESTORATION} × {Math.round(sleepScoreComponents.restoration)} + {Math.round((sleepScoreComponents as any).modifiers || 0)}
                </Text>
              </View>
              <Text style={getFinalValueStyle(sleepScore)}>
                {sleepScore}
              </Text>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                The sleep score is calculated using a comprehensive combination of sleep quality metrics:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Duration (37.5%):</Text> Sleep time vs baseline need (7.0-8.5 hrs optimal)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Efficiency (15%):</Text> Ratio of actual sleep to time in bed
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Restfulness (12.5%):</Text> Based on wake fragmentation and awakenings
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Stage Balance (10%):</Text> REM (20-25%) and Deep (15-20%) sleep percentages
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Timing (17.5%):</Text> Bedtime consistency vs personal chronotype
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Restoration (20%):</Text> RHR and SDNN vs personal baselines
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                Each component is weighted based on sleep science research, with duration being the most important factor for overall sleep quality.
              </Text>
            </View>
          </View>

          {/* Data Quality Note */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              {sourceInfo.hasHealthKitEntries ? (
                <>
                  {sourceInfo.detectionMessage && (
                    <Text style={styles.qualityText}>
                      ✅ {sourceInfo.detectionMessage}
                    </Text>
                  )}
                  <Text style={styles.qualityNote}>
                    We ingest the nightly sleep session (duration, stages, awakenings, timing) directly from HealthKit.
                    {sourceInfo.hasDetailedStages ? (
                      ' Your device provides detailed sleep stage data.'
                    ) : (
                      ' Some advanced metrics such as RHR baselines or SpO₂ penalties may still fall back to defaults if your device does not provide them.'
                    )}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.qualityText}>
                    ⚠️ No recent Health app sleep session was found.
                  </Text>
                  <Text style={styles.qualityNote}>
                    We ingest the nightly sleep session (duration, stages, awakenings, timing) directly from HealthKit.
                  </Text>
                </>
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

// Sleep Stages Timeline Component
interface SleepStagesTimelineProps {
  sleepStartDate: string | null;
  sleepEndDate: string | null;
  sleepStages: Array<{
    value: number | string;
    startDate: string;
    endDate: string;
  }>;
  sleepStartTime: string;
  sleepEndTime: string;
  deepSleep: number;
  remSleep: number;
  lightSleep: number;
  awakeTime: number;
  totalDuration: number;
}

// Helper to classify sleep stage values
// HealthKit numeric values: 0=INBED, 1=ASLEEP, 2=AWAKE, 3=CORE, 4=DEEP, 5=REM
const getStageType = (value: number | string): 'awake' | 'rem' | 'light' | 'deep' | null => {
  const numValue = typeof value === 'number' ? value : Number(value);
  
  // Handle numeric values (including padded strings like "03")
  if (Number.isFinite(numValue) && /^\d+$/.test(String(value).trim())) {
    if (numValue === 0) return null; // INBED - skip
    if (numValue === 1) return 'light'; // ASLEEP (generic sleep)
    if (numValue === 2) return 'awake';
    if (numValue === 3) return 'light'; // CORE
    if (numValue === 4) return 'deep';
    if (numValue === 5) return 'rem';
    return null;
  }
  
  // Handle string values
  const strValue = String(value).toUpperCase().trim();
  if (strValue === 'INBED') return null;
  if (strValue === 'AWAKE') return 'awake';
  if (strValue === 'ASLEEP' || strValue === 'CORE') return 'light';
  if (strValue === 'DEEP') return 'deep';
  if (strValue === 'REM') return 'rem';
  
  return null;
};

const SleepStagesTimeline: React.FC<SleepStagesTimelineProps> = ({
  sleepStartDate,
  sleepEndDate,
  sleepStages,
  sleepStartTime,
  sleepEndTime,
  deepSleep,
  remSleep,
  lightSleep,
  awakeTime,
  totalDuration,
}) => {
  const GRAPH_WIDTH = width - CHART_DIMENSIONS.WIDTH_OFFSET;
  const GRAPH_HEIGHT = CHART_DIMENSIONS.STAGES_HEIGHT;

  // Calculate total sleep time to check if we have any data
  const totalSleepTime = awakeTime + remSleep + lightSleep + deepSleep;
  
  // Use totalSleepTime as fallback if totalDuration is 0 but we have sleep data
  const effectiveDuration = totalDuration > 0 ? totalDuration : totalSleepTime;

  // Show empty state only if no aggregate data AND no raw samples
  if (effectiveDuration <= 0 && totalSleepTime <= 0 && sleepStages.length === 0) {
    return (
      <View style={[timelineStyles.container, timelineStyles.emptyState]}>
        <Text style={timelineStyles.emptyStateText}>No sleep stage data</Text>
      </View>
    );
  }

  const isValidTime = (time: string): boolean => {
    if (!time || time === 'N/A') return false;
    const parts = time.split(':');
    if (parts.length < 2) return false;
    return !Number.isNaN(Number(parts[0])) && !Number.isNaN(Number(parts[1]));
  };

  // Convert times to minutes from midnight
  const timeToMinutes = (time: string): number => {
    if (!isValidTime(time)) {
      return 0;
    }
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };

  const startMinutes = timeToMinutes(sleepStartTime);
  const endMinutes = timeToMinutes(sleepEndTime);
  
  // Format time for display split into time and am/pm (multi-line)
  const formatTimeForDisplay = (time: string): { time: string; ampm: string } => {
    if (!isValidTime(time)) {
      return { time: '--:--', ampm: '' };
    }
    const [hours, minutes] = time.split(':').map(Number);
    const ampm = hours >= TIME_FORMAT.NOON_HOUR ? 'pm' : 'am';
    const displayHour = hours % TIME_FORMAT.NOON_HOUR || TIME_FORMAT.NOON_HOUR;
    return {
      time: `${displayHour}:${minutes.toString().padStart(2, '0')}`,
      ampm: ampm,
    };
  };

  // Generate time labels - simplified to just start and end
  const timeLabels = useMemo(() => {
    if (effectiveDuration <= 0) {
      return [];
    }

    const labels: Array<{ time: string; ampm: string; position: number }> = [];
    
    // Start time label
    const startTimeFormatted = formatTimeForDisplay(sleepStartTime);
    labels.push({
      time: startTimeFormatted.time,
      ampm: startTimeFormatted.ampm,
      position: CHART_DATA_RANGES.MIN_VALUE,
    });
    
    // End time label
    const endTimeFormatted = formatTimeForDisplay(sleepEndTime);
    labels.push({
      time: endTimeFormatted.time,
      ampm: endTimeFormatted.ampm,
      position: CHART_DATA_RANGES.MAX_VALUE,
    });
    
    return labels;
  }, [sleepStartTime, sleepEndTime, effectiveDuration]);

  // Calculate segment positions and widths based on actual timestamps or fallback to aggregate
  const segments = useMemo(() => {
    const ROW_SPACING = GRAPH_HEIGHT / 4;
    const BAR_RENDER_HEIGHT = CHART_DIMENSIONS.BAR_RENDER_HEIGHT;
    const Y_OFFSET = CHART_DIMENSIONS.Y_OFFSET;
    const phaseYPositions: Record<string, number> = {
      awake: Y_OFFSET,
      rem: Y_OFFSET + ROW_SPACING,
      light: Y_OFFSET + ROW_SPACING * 2,
      deep: Y_OFFSET + ROW_SPACING * 3,
    };

    // Try time-based rendering with raw samples first
    const sessionStart = sleepStartDate ? new Date(sleepStartDate).getTime() : null;
    const sessionEnd = sleepEndDate ? new Date(sleepEndDate).getTime() : null;

    // Diagnostic logging for sleep stages
    const stageCounts = { awake: 0, rem: 0, light: 0, deep: 0, skipped: 0, inbed: 0 };
    const awakeSamples: Array<{start: string, end: string, value: any}> = [];
    sleepStages.forEach(s => {
      const type = getStageType(s.value);
      if (type === 'awake') {
        stageCounts.awake++;
        awakeSamples.push({ start: s.startDate, end: s.endDate, value: s.value });
      } else if (type === 'rem') stageCounts.rem++;
      else if (type === 'light') stageCounts.light++;
      else if (type === 'deep') stageCounts.deep++;
      else if (type === null && (s.value === 0 || String(s.value).toUpperCase() === 'INBED')) stageCounts.inbed++;
      else stageCounts.skipped++;
    });

    if (
      sessionStart &&
      sessionEnd &&
      Number.isFinite(sessionStart) &&
      Number.isFinite(sessionEnd) &&
      sleepStages.length > 0
    ) {
      const sessionDurationMs = sessionEnd - sessionStart;
      if (sessionDurationMs > 0) {
        const result: Array<{ type: 'awake' | 'rem' | 'light' | 'deep'; x: number; width: number; y: number; height: number }> = [];

        for (const sample of sleepStages) {
          // Skip samples with missing dates
          if (!sample.startDate || !sample.endDate) continue;

          const stageType = getStageType(sample.value);
          if (!stageType) continue; // Skip INBED and unknown

          const sampleStart = new Date(sample.startDate).getTime();
          const sampleEnd = new Date(sample.endDate).getTime();

          // Skip invalid timestamps
          if (!Number.isFinite(sampleStart) || !Number.isFinite(sampleEnd)) continue;

          // Clamp to session bounds
          const clampedStart = Math.max(sampleStart, sessionStart);
          const clampedEnd = Math.min(sampleEnd, sessionEnd);

          if (clampedEnd <= clampedStart) continue;

          const x = ((clampedStart - sessionStart) / sessionDurationMs) * GRAPH_WIDTH;
          const segmentWidth = Math.max(2, ((clampedEnd - clampedStart) / sessionDurationMs) * GRAPH_WIDTH);

          result.push({
            type: stageType,
            x,
            width: segmentWidth,
            y: phaseYPositions[stageType],
            height: BAR_RENDER_HEIGHT,
          });
        }

        if (result.length > 0) {
          return result;
        }
      }
    }

    // Fallback: aggregate sequential blocks (existing logic)
    const fallbackSegments: Array<{ type: 'awake' | 'rem' | 'light' | 'deep'; x: number; width: number; y: number; height: number }> = [];
    const totalSleepTime = awakeTime + remSleep + lightSleep + deepSleep;

    if (totalSleepTime > 0 && effectiveDuration > 0) {
      const awakeWidth = (awakeTime / effectiveDuration) * GRAPH_WIDTH;
      const remWidth = (remSleep / effectiveDuration) * GRAPH_WIDTH;
      const lightWidth = (lightSleep / effectiveDuration) * GRAPH_WIDTH;
      const deepWidth = (deepSleep / effectiveDuration) * GRAPH_WIDTH;

      let currentX = 0;

      if (awakeTime > 0 && awakeWidth > 0) {
        fallbackSegments.push({
          type: 'awake',
          x: currentX,
          width: awakeWidth,
          y: phaseYPositions.awake,
          height: BAR_RENDER_HEIGHT,
        });
        currentX += awakeWidth;
      }

      if (remSleep > 0 && remWidth > 0) {
        fallbackSegments.push({
          type: 'rem',
          x: currentX,
          width: remWidth,
          y: phaseYPositions.rem,
          height: BAR_RENDER_HEIGHT,
        });
        currentX += remWidth;
      }

      if (lightSleep > 0 && lightWidth > 0) {
        fallbackSegments.push({
          type: 'light',
          x: currentX,
          width: lightWidth,
          y: phaseYPositions.light,
          height: BAR_RENDER_HEIGHT,
        });
        currentX += lightWidth;
      }

      if (deepSleep > 0 && deepWidth > 0) {
        fallbackSegments.push({
          type: 'deep',
          x: currentX,
          width: deepWidth,
          y: phaseYPositions.deep,
          height: BAR_RENDER_HEIGHT,
        });
      }
    }

    return fallbackSegments;
  }, [sleepStartDate, sleepEndDate, sleepStages, effectiveDuration, awakeTime, remSleep, lightSleep, deepSleep, GRAPH_WIDTH, GRAPH_HEIGHT]);

  const getStageColor = (type: string): string => {
    switch (type) {
      case 'awake': return SLEEP_STAGE_COLORS.AWAKE;
      case 'rem': return SLEEP_STAGE_COLORS.REM;
      case 'light': return SLEEP_STAGE_COLORS.LIGHT;
      case 'deep': return SLEEP_STAGE_COLORS.DEEP;
      default: return SLEEP_STAGE_COLORS.AWAKE;
    }
  };

  return (
    <View style={timelineStyles.container}>
      {/* Y-axis labels for sleep phases */}
      <View style={timelineStyles.yAxisContainer}>
        <Text style={timelineStyles.yAxisLabel}>Awake</Text>
        <Text style={timelineStyles.yAxisLabel}>REM</Text>
        <Text style={timelineStyles.yAxisLabel}>Light</Text>
        <Text style={timelineStyles.yAxisLabel}>Deep</Text>
      </View>
      
      {/* Chart area */}
      <View style={timelineStyles.chartContainer}>
        <View style={timelineStyles.chartWrapper}>
          <Svg width={GRAPH_WIDTH} height={GRAPH_HEIGHT + 20}>
            {segments.map((segment, index) => (
              <Rect
                key={index}
                x={segment.x}
                y={segment.y}
                width={segment.width}
                height={segment.height}
                fill={getStageColor(segment.type)}
                rx={2}
              />
            ))}
            {/* Vertical tick marks for time labels */}
            {timeLabels.map((label, index) => {
              const xPosition = (label.position / 100) * GRAPH_WIDTH;
              return (
                <Line
                  key={`tick-${index}`}
                  x1={xPosition}
                  y1={GRAPH_HEIGHT}
                  x2={xPosition}
                  y2={GRAPH_HEIGHT + 6}
                  stroke="#666666"
                  strokeWidth={1}
                />
              );
            })}
          </Svg>
          
          {/* Time labels */}
          <View style={timelineStyles.timeLabelsContainer}>
            {timeLabels.map((label, index) => (
              <View
                key={index}
                style={[
                  timelineStyles.timeLabelWrapper,
                  // Dynamic position based on label.position (runtime data)
                  { left: `${label.position}%` },
                  index === 0 && timelineStyles.timeLabelFirst,
                  index === timeLabels.length - 1 && timelineStyles.timeLabelLast,
                ]}
              >
                <Text style={timelineStyles.timeLabel}>{label.time}</Text>
                <Text style={timelineStyles.timeLabelAmpm}>{label.ampm}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
};

// Sleep Stage Breakdown Component
interface SleepStageBreakdownProps {
  awakeTime: number;
  remSleep: number;
  remPercentage: number;
  lightSleep: number;
  lightPercentage: number;
  deepSleep: number;
  deepPercentage: number;
}

const SleepStageBreakdown: React.FC<SleepStageBreakdownProps> = ({
  awakeTime,
  remSleep,
  remPercentage,
  lightSleep,
  lightPercentage,
  deepSleep,
  deepPercentage,
}) => {
  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  const stages = [
    { name: 'Awake', time: awakeTime, percentage: 0, color: SLEEP_STAGE_COLORS.AWAKE },
    { name: 'REM', time: remSleep, percentage: remPercentage, color: SLEEP_STAGE_COLORS.REM },
    { name: 'Light', time: lightSleep, percentage: lightPercentage, color: SLEEP_STAGE_COLORS.LIGHT },
    { name: 'Deep', time: deepSleep, percentage: deepPercentage, color: SLEEP_STAGE_COLORS.DEEP },
  ];

  return (
    <View style={breakdownStyles.container}>
      {stages.map((stage, index) => (
        <View key={index} style={breakdownStyles.stageItem}>
          {/* Dynamic backgroundColor based on stage.color (runtime data) */}
          <View style={[breakdownStyles.colorSquare, { backgroundColor: stage.color }]} />
          <Text style={breakdownStyles.stageName}>{stage.name}</Text>
          <Text style={breakdownStyles.stageTime}>
            {formatTime(stage.time)}
            {stage.percentage > 0 && ` ${stage.percentage}%`}
          </Text>
        </View>
      ))}
    </View>
  );
};

const timelineStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  emptyStateText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  yAxisContainer: {
    width: 50,
    height: 140, // Match SVG height (GRAPH_HEIGHT + 20) to align labels with bars
    justifyContent: 'space-between',
    paddingRight: 8,
    paddingTop: 10,
    paddingBottom: 10,
  },
  yAxisLabel: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
    height: 20,
    textAlign: 'right',
  },
  chartContainer: {
    flex: 1,
    paddingRight: 20, // Add right margin
  },
  chartWrapper: {
    width: '100%',
  },
  timeLabelsContainer: {
    position: 'relative',
    width: '100%',
    marginTop: 8,
    height: 36,
    paddingHorizontal: 2,
  },
  timeLabelWrapper: {
    position: 'absolute',
    alignItems: 'center',
    width: 40,
    transform: [{ translateX: -20 }], // Center the label (half of width)
  },
  timeLabelFirst: {
    transform: [{ translateX: 0 }], // Align start label to left
    alignItems: 'flex-start',
  },
  timeLabelLast: {
    transform: [{ translateX: -40 }], // Align end label to right
    alignItems: 'flex-end',
  },
  timeLabelLeft: {
    left: '0%',
  },
  timeLabelRight: {
    left: '100%',
  },
  timeLabel: {
    fontSize: 9,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
    lineHeight: 11,
    textAlign: 'center',
  },
  timeLabelAmpm: {
    fontSize: 7,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '400',
    lineHeight: 9,
    textAlign: 'center',
    marginTop: -1,
  },
});

const breakdownStyles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
  },
  stageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  colorSquare: {
    width: 12,
    height: 12,
    borderRadius: 2,
    marginRight: 12,
  },
  stageName: {
    fontSize: 15,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    flex: 1,
  },
  stageTime: {
    fontSize: 15,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 18,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '600',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  placeholder: {
    width: 32,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  timeAsleepSection: {
    marginTop: 24,
    marginBottom: 16,
  },
  timeAsleepHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  timeAsleepTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
  },
  infoButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoButtonText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
  timeAsleepValueContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  timeAsleepHours: {
    fontSize: 48,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    lineHeight: 56,
  },
  timeAsleepMinutes: {
    fontSize: 48,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    lineHeight: 56,
    marginLeft: 4,
  },
  timeAsleepUnit: {
    fontSize: 24,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginLeft: 2,
    lineHeight: 32,
  },
  totalDurationText: {
    fontSize: 14,
    fontWeight: '400',
    color: SLEEP_SCORE_COLORS.LIGHT_BLUE,
    marginTop: 4,
  },
  stagesTimelineSection: {
    marginBottom: 0,
  },
  stageBreakdownSection: {
    marginTop: -16,
    marginBottom: 32,
  },
  scoreSection: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  scoreContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  scoreValue: {
    fontSize: 64,
    fontWeight: '600', // Semibold per Majestic Design System
    color: HEALTH_COLORS.text.primary,
    lineHeight: 72,
  },
  scoreUnit: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginTop: -8,
  },
  scoreStatus: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 16,
  },
  scoreStatusLarge: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 4,
  },
  scoreStatusPrimary: {
    color: SLEEP_SCORE_COLORS.PRIMARY,
  },
  sessionLine: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: 16,
  },
  dataSourceBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  dataSourceText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sessionDateContainer: {
    marginTop: 12,
    alignItems: 'center',
  },
  sessionDateLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  sessionDateValue: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  sessionDateMissing: {
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
  },
  sessionTimeWindow: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginTop: 4,
  },
  realBadge: {
    backgroundColor: '#34d399',
    borderColor: '#34d399',
  },
  missingBadge: {
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    borderColor: 'rgba(148, 163, 184, 0.5)',
  },
  realBadgeText: {
    color: SLEEP_SCORE_COLORS.SUCCESS_TEXT,
  },
  missingBadgeText: {
    color: HEALTH_COLORS.text.secondary,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  dataGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  dataItem: {
    width: '48%',
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  dataLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  dataValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  calculationItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  calculationLeft: {
    flex: 1,
    marginRight: 16,
  },
  calculationLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  calculationFormula: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  calculationDetail: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  calculationValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
    minWidth: 40,
  },
  totalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  finalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    borderBottomWidth: 0,
  },
  finalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  finalFormula: {
    fontSize: 12,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    fontFamily: 'monospace',
    lineHeight: 16,
  },
  finalValue: {
    fontSize: 24,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
  },
  methodologyContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  methodologyText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
    lineHeight: 22,
  },
  methodologyList: {
    marginBottom: 16,
  },
  methodologyItem: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  methodologyBold: {
    fontWeight: '600',
  },
  methodologyNote: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  qualityContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  qualityText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 22,
  },
  qualityNote: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
  promptText: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    marginTop: 8,
    fontStyle: 'italic',
  },
  // Sleep Score History Chart styles
  rangeSelector: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 8,
    marginBottom: 16,
  },
  rangeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
  },
  rangeButtonActive: {
    backgroundColor: SLEEP_SCORE_COLORS.PRIMARY,
  },
  rangeButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
  },
  rangeButtonTextActive: {
    color: SLEEP_SCORE_COLORS.WHITE,
  },
  emptyChart: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
  },
  emptyChartText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  emptyChartSubtext: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.muted,
  },
  chartTooltip: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  chartTooltipValue: {
    fontSize: 24,
    fontWeight: '700',
    color: SLEEP_SCORE_COLORS.PRIMARY,
  },
  chartTooltipDate: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginTop: 2,
  },
  chartInfo: {
    fontSize: 12,
    fontWeight: '400',
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 8,
  },
  insufficientDataContainer: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
  },
  insufficientDataIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  insufficientDataText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
  },
  appleWatchPrompt: {
    flexDirection: 'row',
    backgroundColor: SLEEP_SCORE_COLORS.PRIMARY,
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    marginBottom: 24,
    alignItems: 'flex-start',
  },
  appleWatchPromptIcon: {
    fontSize: 24,
    marginRight: 12,
    marginTop: 2,
  },
  appleWatchPromptContent: {
    flex: 1,
  },
  appleWatchPromptTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: SLEEP_SCORE_COLORS.WHITE,
    marginBottom: 6,
    lineHeight: 22,
  },
  appleWatchPromptText: {
    fontSize: 14,
    fontWeight: '400',
    color: SLEEP_SCORE_COLORS.WHITE,
    lineHeight: 20,
    opacity: 0.95,
  },
});

export default SleepScoreDetailsScreen;
