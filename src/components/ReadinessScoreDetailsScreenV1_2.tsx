import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
  Pressable,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem, ListItemWithBar } from './ui/List';
import { ReadinessData, ReadinessComponents } from '../types/health';
import { clamp } from '../services/ReadinessService';
import InterpretationBlock from './ui/InterpretationBlock';
import { getReadinessInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';
import { ReadinessScoreHistoryService, ReadinessScoreHistoryEntry } from '../services/ReadinessScoreHistoryService';

// Chart range configuration
const RANGE_CONFIG = [
  { key: '30d' as const, label: '30D', days: 30 },
  { key: '90d' as const, label: '90D', days: 90 },
  { key: '180d' as const, label: '180D', days: 180 },
  { key: '1y' as const, label: '1Y', days: 365 },
  { key: 'all' as const, label: 'All', days: Infinity },
];

type ChartRange = '30d' | '90d' | '180d' | '1y' | 'all';

interface SelectedPoint {
  index: number;
  x: number;
  y: number;
  value: number;
  date: string;
}

interface ReadinessScoreDetailsScreenV1_2Props {
  readinessData: ReadinessData | null;
  readinessComponents: ReadinessComponents;
  visible: boolean;
  onClose: () => void;
  isRealData?: boolean;
}

const { width } = Dimensions.get('window');

const ReadinessScoreDetailsScreenV1_2: React.FC<ReadinessScoreDetailsScreenV1_2Props> = ({
  readinessData,
  readinessComponents,
  visible,
  onClose,
  isRealData = false,
}) => {
  // State for interpretation
  const [interpretation, setInterpretation] = useState<SignalInterpretation | null>(null);

  // Load interpretation when data changes
  useEffect(() => {
    async function loadInterpretation() {
      if (readinessComponents) {
        const interp = await getReadinessInterpretation({
          score: readinessComponents.final,
          components: readinessComponents,
          data: readinessData || undefined,
        });
        setInterpretation(interp);
      }
    }
    loadInterpretation();
  }, [readinessComponents, readinessData]);

  // Chart state
  const [readinessHistory, setReadinessHistory] = useState<ReadinessScoreHistoryEntry[]>([]);
  const [chartRange, setChartRange] = useState<ChartRange>('30d');
  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Load history when modal becomes visible
  useEffect(() => {
    if (visible) {
      ReadinessScoreHistoryService.getHistory().then(setReadinessHistory);
    }
  }, [visible]);

  // Calculate available days of history
  const availableDays = readinessHistory.length;

  // Determine which range buttons to show
  const visibleRanges = useMemo(() => {
    return RANGE_CONFIG.filter(range => {
      if (range.key === 'all') return true; // Always show "All"
      return availableDays >= range.days;
    });
  }, [availableDays]);

  // Filter history based on selected range
  const filteredHistory = useMemo(() => {
    if (chartRange === 'all') {
      return readinessHistory;
    }
    const rangeConfig = RANGE_CONFIG.find(r => r.key === chartRange);
    if (!rangeConfig) return readinessHistory;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - rangeConfig.days);
    const cutoffStr = cutoffDate.toISOString().split('T')[0];

    return readinessHistory.filter(d => d.date >= cutoffStr);
  }, [readinessHistory, chartRange]);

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

    if (chartRange === 'all' && filteredHistory.length > 180) {
      // Monthly aggregation for large datasets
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

  // Render Readiness Score History Chart
  const renderReadinessChart = () => {
    // Empty state: less than 2 data points
    if (readinessHistory.length < 2) {
      return (
        <View style={styles.insufficientDataContainer}>
          <Text style={styles.insufficientDataIcon}>🕐</Text>
          <Text style={styles.insufficientDataText}>Trends start after 2 days</Text>
        </View>
      );
    }

    if (aggregatedHistory.length === 0) {
      return (
        <View style={styles.emptyChart}>
          <Text style={styles.emptyChartText}>No readiness history available</Text>
        </View>
      );
    }

    const chartWidth = width - 64;
    const chartHeight = 180;
    const padding = { top: 24, right: 16, bottom: 40, left: 40 };
    const graphWidth = chartWidth - padding.left - padding.right;
    const graphHeight = chartHeight - padding.top - padding.bottom;

    // Fixed 0-100 scale for readiness scores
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

            {/* Data line */}
            <Path
              d={pathD}
              stroke="#30D158"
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
                fill="#30D158"
              />
            ))}

            {/* Selected point highlight ring */}
            {selectedPoint && (
              <Circle
                cx={selectedPoint.x}
                cy={selectedPoint.y}
                r={8}
                fill="transparent"
                stroke="#30D158"
                strokeWidth={2}
                opacity={0.5}
              />
            )}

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
          </Svg>
        </Pressable>

        {/* Tooltip for selected point */}
        {selectedPoint && (
          <View style={styles.tooltip}>
            <Text style={styles.tooltipValue}>
              {Math.round(selectedPoint.value)}
            </Text>
            <Text style={styles.tooltipDate}>
              {formatChartDateLabel(selectedPoint.date)}
            </Text>
          </View>
        )}

        {/* Range selector */}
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
                setSelectedPoint(null); // Clear selection on range change
              }}
            >
              <Text
                style={[
                  styles.rangeButtonText,
                  chartRange === range.key && styles.rangeButtonTextActive,
                ]}
              >
                {range.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {chartRange === 'all' && availableDays > 0 && (
          <Text style={styles.rangeMicrocopy}>
            Showing all available data ({availableDays} days)
          </Text>
        )}
      </View>
    );
  };

  // Helper: Calculate 14-day recency weights (k = 0.15)
  const calculateRecencyWeights = (): number[] => {
    const k = 0.15;
    const weights: number[] = [];
    for (let i = 1; i <= 14; i++) {
      weights.push(Math.exp(-k * (i - 1)));
    }
    // Normalize
    const sum = weights.reduce((a, b) => a + b, 0);
    return weights.map(w => w / sum);
  };

  // Helper: Calculate circular standard deviation for mid-sleep times
  const calculateCircularStdDev = (values: number[]): number => {
    if (values.length === 0) return 0;
    // Convert to radians (assuming values are in hours [0, 24))
    const radians = values.map(v => (v / 24) * 2 * Math.PI);
    const n = radians.length;
    const sinMean = radians.reduce((sum, r) => sum + Math.sin(r), 0) / n;
    const cosMean = radians.reduce((sum, r) => sum + Math.cos(r), 0) / n;
    const R = Math.sqrt(sinMean * sinMean + cosMean * cosMean);
    const stdDev = Math.sqrt(-2 * Math.log(R));
    // Convert back to hours
    return (stdDev / (2 * Math.PI)) * 24;
  };

  // MAJESTIC READINESS v1.3 Calculation
  const getReadinessCalculationBreakdown = () => {
    const fallbackScore = readinessComponents.final || 0;
    
    if (!readinessData) {
      // Return simplified breakdown when detailed data is not available
      return {
        // Recovery Pillar (50%)
        RHR_score: readinessComponents.recovery || 0,
        HRV_score: 0,
        HRVBalance_score: 0,
        RecoveryIndex_score: 0,
        Recovery_sub: readinessComponents.recovery || 0,
        
        // Sleep Pillar (30%)
        Sleep_short_score: 0,
        SleepBalance_score: readinessComponents.sleepBalance || 0,
        SleepRegularity_score: 0,
        Sleep_sub: readinessComponents.sleepBalance || 0,
        
        // Activity Pillar (15%)
        ActivityBalance_score: readinessComponents.activityBalance || 0,
        PreviousDayActivity_score: 0,
        Activity_sub: readinessComponents.activityBalance || 0,
        
        // Temperature (5%)
        Temp_score: 0,
        Temp_score_cycle: 0,
        
        // Final
        RawReadiness: fallbackScore,
        final: fallbackScore,
      };
    }
    
    const data = readinessData;
    const weights = calculateRecencyWeights();
    
    // ============================================
    // 2. RECOVERY PILLAR (50%)
    // ============================================
    
    // 2.1 RHR_score (v1.3 formula)
    const u = (data.RHR_min - data.RHR_min_base) / (0.08 * data.RHR_min_base);
    const RHR_score = clamp(80 - 40 * Math.tanh(u), 0, 100);
    
    // 2.2 HRV_score (v1.3 formula - acute RMSSD)
    const z = Math.log(data.RMSSD / data.RMSSD_base);
    const HRV_score = clamp(80 + 40 * Math.tanh(z / 0.25), 0, 100);
    
    // 2.3 HRVBalance_score (14d vs 60d)
    // Approximate: use sleep14 as proxy for 14-day weighted average
    // In real implementation, this would use recency-weighted 14-day RMSSD array
    const HRV_14w = data.RMSSD; // Approximation: use current night's RMSSD
    const r_h = HRV_14w / data.RMSSD_base;
    let HRVBalance_score = 0;
    if (r_h >= 1.10) HRVBalance_score = 100;
    else if (r_h >= 1.00) HRVBalance_score = 80 + 200 * (r_h - 1.00);
    else if (r_h >= 0.95) HRVBalance_score = 65 + 300 * (r_h - 0.95);
    else if (r_h >= 0.90) HRVBalance_score = 40 + 500 * (r_h - 0.90);
    else if (r_h >= 0.80) HRVBalance_score = 10 + 300 * (r_h - 0.80);
    HRVBalance_score = clamp(HRVBalance_score, 0, 100);
    
    // 2.4 RecoveryIndex_score
    // RI_hours = max(TST_night - TTN, 0)
    // Approximate TST_night from sleep14 (assuming it's close to last night)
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
    // 3. SLEEP PILLAR (30%)
    // ============================================
    
    // 3.1 Sleep Need
    const Need_base = clamp(data.sleep60_median, 7.0, 8.5);
    const r_load7 = (data.load7 / 7) / data.load60_avg;
    const Need = clamp(Need_base + 0.10 * data.debt7 + 0.25 * (r_load7 - 1.0), 7.0, 9.0);
    
    // 3.2 Sleep_short_score (24h)
    // Approximate TST_24h from sleep14 (assuming it's close to last 24h)
    const TST_24h = data.sleep14; // Approximation
    const r_ss = TST_24h / Need;
    let Sleep_short_score = 0;
    if (r_ss >= 1.05) Sleep_short_score = 100;
    else if (r_ss >= 1.00) Sleep_short_score = 80 + 400 * (r_ss - 1.00);
    else if (r_ss >= 0.95) Sleep_short_score = 65 + 300 * (r_ss - 0.95);
    else if (r_ss >= 0.85) Sleep_short_score = 30 + 350 * (r_ss - 0.85);
    else if (r_ss >= 0.70) Sleep_short_score = 5 + 166.67 * (r_ss - 0.70);
    Sleep_short_score = clamp(Sleep_short_score, 0, 100);
    
    // 3.3 SleepBalance_score (14d)
    const TS_14w = data.sleep14; // Approximation: use 14-day average
    const r_s = TS_14w / Need;
    let SleepBalance_score = 0;
    if (r_s >= 1.05) SleepBalance_score = 100;
    else if (r_s >= 1.00) SleepBalance_score = 80 + 500 * (r_s - 1.00);
    else if (r_s >= 0.95) SleepBalance_score = 65 + 300 * (r_s - 0.95);
    else if (r_s >= 0.90) SleepBalance_score = 30 + 600 * (r_s - 0.90);
    else if (r_s >= 0.80) SleepBalance_score = 10 + 200 * (r_s - 0.80);
    SleepBalance_score = clamp(SleepBalance_score, 0, 100);
    
    // 3.4 SleepRegularity_score
    // Approximate: assume good regularity if we have consistent data
    // In real implementation, would calculate from 14-day mid-sleep times
    const midSleepTimes: number[] = []; // Would be populated from actual data
    const sigma_ms = midSleepTimes.length > 0 
      ? calculateCircularStdDev(midSleepTimes)
      : 0.5; // Default to good regularity
    let SleepRegularity_score = 0;
    if (sigma_ms <= 0.5) SleepRegularity_score = 95;
    else if (sigma_ms <= 1.0) SleepRegularity_score = 95 - 30 * (sigma_ms - 0.5) / 0.5;
    else if (sigma_ms <= 2.0) SleepRegularity_score = 65 - 35 * (sigma_ms - 1.0);
    else if (sigma_ms <= 3.0) SleepRegularity_score = 30 - 20 * (sigma_ms - 2.0);
    else SleepRegularity_score = 10;
    SleepRegularity_score = clamp(SleepRegularity_score, 0, 100);
    
    // Sleep_sub (v1.3 weights)
    const Sleep_sub = clamp(
      0.45 * Sleep_short_score +
      0.35 * SleepBalance_score +
      0.20 * SleepRegularity_score,
      0, 100
    );
    
    // ============================================
    // 4. ACTIVITY PILLAR (15%)
    // ============================================
    
    // 4.1 ActivityBalance_score (14d vs 60d)
    const Load_14w = data.load14 / 14; // Approximation: use 14-day average
    const r_a = Load_14w / data.load60_avg;
    const ActivityBalance_score = clamp(
      80 * Math.exp(-Math.pow(Math.log(r_a), 2) / (2 * Math.pow(0.25, 2))),
      0, 100
    );
    
    // 4.2 PreviousDayActivity_score
    // 4.2.1 LoadScore
    const r_py = data.metYesterday / data.load60_avg;
    const LoadScore = 100 * Math.exp(-Math.pow(Math.log(r_py), 2) / (2 * Math.pow(0.35, 2)));
    
    // 4.2.2 SedScore (approximate sedentary hours from activity)
    // Estimate: if activity is low, sedentary hours are high
    const estimatedSedHours = data.metYesterday < data.load60_avg * 0.5 ? 10 : 7;
    let SedScore = 100;
    if (estimatedSedHours <= 7) SedScore = 100;
    else if (estimatedSedHours <= 9) SedScore = 100 - 25 * (estimatedSedHours - 7) / 2;
    else if (estimatedSedHours <= 12) SedScore = 75 - 25 * (estimatedSedHours - 9) / 3;
    else if (estimatedSedHours <= 14) SedScore = 50 - 25 * (estimatedSedHours - 12) / 2;
    else SedScore = 25 - 25 * Math.min(estimatedSedHours - 14, 4) / 4;
    SedScore = clamp(SedScore, 0, 100);
    
    // 4.2.3 PreviousDayActivity_score
    const PreviousDayActivity_score = clamp(Math.min(LoadScore, SedScore), 0, 100);
    
    // Activity_sub (v1.3 weights)
    const Activity_sub = clamp(
      0.65 * ActivityBalance_score +
      0.35 * PreviousDayActivity_score,
      0, 100
    );
    
    // ============================================
    // 5. TEMPERATURE CONTRIBUTOR (5%)
    // ============================================
    const DeltaT = data.tempNight - data.tempBase;
    const d = Math.abs(DeltaT);
    let Temp_score = 0;
    if (d <= 0.10) Temp_score = 90;
    else if (d <= 0.30) Temp_score = 90 - 125 * (d - 0.10);
    else if (d <= 0.70) Temp_score = 65 - 162.5 * (d - 0.30);
    Temp_score = clamp(Temp_score, 0, 100);
    
    // 6. Optional Cycle/Pregnancy Adjustment (simplified - no cycle data available)
    const cycleTrackingOn = false;
    const cyclePhase: 'luteal_early' | 'luteal_mid' | 'luteal_late' | 'other' = 'other';
    const pregnancyMode = false;
    
    let Temp_score_cycle = Temp_score;
    const Temp_neutral = 90;
    if (cycleTrackingOn && (cyclePhase === 'luteal_early' || cyclePhase === 'luteal_mid' || cyclePhase === 'luteal_late') && !pregnancyMode) {
      Temp_score_cycle = clamp(Temp_score + 0.5 * (Temp_neutral - Temp_score), 0, 100);
    } else if (pregnancyMode) {
      Temp_score_cycle = clamp(Temp_score + 0.7 * (Temp_neutral - Temp_score) + 2, 0, 100);
    }
    
    // Optional: Pregnancy RHR softening (not applied in final composite, but calculated)
    const RHR_score_cycle = pregnancyMode 
      ? clamp(RHR_score + 0.5 * (80 - RHR_score), 0, 100)
      : RHR_score;
    
    // Use RHR_score_cycle in Recovery_sub (if pregnancy mode)
    const Recovery_sub_final = pregnancyMode
      ? clamp(
          0.40 * RHR_score_cycle +
          0.20 * HRV_score +
          0.20 * HRVBalance_score +
          0.20 * RecoveryIndex_score,
          0, 100
        )
      : Recovery_sub;
    
    // ============================================
    // 7. FINAL COMPOSITE (v1.3 weights)
    // ============================================
    const RawReadiness = clamp(
      0.50 * Recovery_sub_final +
      0.30 * Sleep_sub +
      0.15 * Activity_sub +
      0.05 * Temp_score_cycle,
      0, 100
    );
    
    // 8. Linear Calibration (simplified - would use OLS regression in production)
    // Default calibration: a ≈ 1.05, b ≈ 3
    const calibration_a = 1.05;
    const calibration_b = 3;
    const final = Math.round(clamp(calibration_a * RawReadiness + calibration_b, 0, 100));

    return {
      // Recovery Pillar (50%)
      RHR_score,
      HRV_score,
      HRVBalance_score,
      RecoveryIndex_score,
      Recovery_sub: Recovery_sub_final,
      
      // Sleep Pillar (30%)
      Sleep_short_score,
      SleepBalance_score,
      SleepRegularity_score,
      Sleep_sub,
      Need_base,
      r_load7,
      Need,
      r_ss,
      r_s,
      sigma_ms,
      
      // Activity Pillar (15%)
      ActivityBalance_score,
      PreviousDayActivity_score,
      Activity_sub,
      r_a,
      r_py,
      LoadScore,
      SedScore,
      estimatedSedHours,
      
      // Temperature (5%)
      DeltaT,
      d,
      Temp_score,
      Temp_score_cycle,
      
      // Final
      RawReadiness,
      final,
    };
  };

  const calculation = getReadinessCalculationBreakdown();

  // Normalize scores to their theoretical max for progress bar display
  const barFills = {
    rhr: calculation.RHR_score,  // max 100
    hrv: calculation.HRV_score,  // max 100
    ttn: calculation.RecoveryIndex_score,  // max 100
    sleep: calculation.Sleep_short_score,  // max 100
    activity: (calculation.ActivityBalance_score / 80) * 100,  // normalize: max is 80
    temperature: (calculation.Temp_score / 90) * 100,  // normalize: max is 90
  };

  const getReadinessColor = (value: number) => {
    if (value >= 80) return '#00FF88'; // Excellent
    if (value >= 60) return '#00D4FF'; // Good
    if (value >= 40) return '#FFB800'; // Fair
    return '#FF3B30'; // Poor
  };

  const getReadinessStatus = (value: number) => {
    if (value >= 80) return 'Excellent';
    if (value >= 60) return 'Good';
    if (value >= 40) return 'Fair';
    return 'Poor';
  };

  const getReadinessDescription = (value: number) => {
    if (value >= 80) return 'You\'re ready for high-intensity training';
    if (value >= 60) return 'Good to go for moderate activity';
    if (value >= 40) return 'Consider lighter training today';
    return 'Focus on recovery and rest';
  };

  const getComponentColor = (value: number, isPositive: boolean = true) => {
    if (value === 0) return HEALTH_COLORS.text.secondary;
    if (isPositive) {
      return value > 50 ? '#00FF88' : value > 30 ? '#FFB800' : '#FF3B30';
    }
    return value > 0 ? '#FF3B30' : '#00FF88'; // For penalties/adjustments
  };

  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const getSleepBalanceDescription = (r_s: number | null): string => {
    if (r_s === null) return 'N/A';
    if (r_s >= 1.05) return '100 (excellent)';
    if (r_s >= 1.00) return `80 + 500 × (${formatValue(r_s)} - 1.00)`;
    if (r_s >= 0.95) return `65 + 300 × (${formatValue(r_s)} - 0.95)`;
    if (r_s >= 0.90) return `30 + 600 × (${formatValue(r_s)} - 0.90)`;
    if (r_s >= 0.80) return `10 + 200 × (${formatValue(r_s)} - 0.80)`;
    return '0 (insufficient)';
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Readiness Score Details V1.3</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{calculation.final}</Text>
              <Text style={styles.scoreUnit}>/100</Text>
            </View>
            <Text style={[styles.scoreStatus, { color: '#0A84FF' }]}>
              {getReadinessStatus(calculation.final)}
            </Text>
            <Text style={[styles.scoreDescription, { color: '#0A84FF' }]}>
              {getReadinessDescription(calculation.final)}
            </Text>
            {readinessData && (
              isRealData ? (
                <View style={styles.realDataBadge}>
                  <Text style={styles.realDataText}>REAL DATA</Text>
                </View>
              ) : (
                <View style={styles.sampleDataBadge}>
                  <Text style={styles.sampleDataText}>SAMPLE DATA</Text>
                </View>
              )
            )}
          </View>

          {/* Interpretation Block */}
          {interpretation && (
            <InterpretationBlock
              interpretation={interpretation}
              accentColor={getReadinessColor(readinessComponents.final)}
            />
          )}

          {/* Contributing Factors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributing Factors</Text>
            <ListSection>
              <ListItemWithBar
                label="Resting Heart Rate (Today)"
                value={readinessData ? `${formatValue(readinessData.RHR_min)} bpm` : 'N/A'}
                barFillPercent={barFills.rhr}
              />
              <ListItemWithBar
                label="Heart Rate Variability"
                value={readinessData ? `${formatValue(readinessData.RMSSD)} ms` : 'N/A'}
                barFillPercent={barFills.hrv}
              />
              <ListItemWithBar
                label="Time to Lowest Heart Rate"
                value={readinessData ? `${formatValue(readinessData.TTN)} hrs` : 'N/A'}
                barFillPercent={barFills.ttn}
              />
              <ListItemWithBar
                label="Sleep"
                value={readinessData ? `${formatValue(readinessData.sleep14)} hrs` : 'N/A'}
                barFillPercent={barFills.sleep}
              />
              <ListItemWithBar
                label="Activity Load"
                value={readinessData ? `${formatValue(readinessData.load7)} METs` : 'N/A'}
                barFillPercent={barFills.activity}
              />
              <ListItemWithBar
                label="Temperature"
                value={readinessData ? `${formatValue(readinessData.tempNight)}°C` : 'N/A'}
                barFillPercent={barFills.temperature}
              />
            </ListSection>
          </View>

          {/* Readiness Quality Chart */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Readiness Quality</Text>
            <View style={styles.chartContainer}>
              {renderReadinessChart()}
            </View>
          </View>

          {/* Data Quality */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              <Text style={styles.qualityText}>
                ⚠️ This score uses sample data as real historical measurements are not currently available.
              </Text>
              <Text style={styles.qualityNote}>
                Readiness calculation requires 60-day historical data (sleep patterns, activity loads, heart rate baselines) which needs to be collected over time from HealthKit. Currently using sample data for demonstration purposes.
              </Text>
            </View>
          </View>

          {/* Breakdown Toggle */}
          <TouchableOpacity 
            style={styles.breakdownToggle}
            onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setShowBreakdown(!showBreakdown);
            }}
            activeOpacity={0.6}
          >
            <View style={[styles.breakdownChevron, showBreakdown && styles.breakdownChevronExpanded]} />
          </TouchableOpacity>

          {/* Collapsible Breakdown Section */}
          {showBreakdown && (
            <>
              {/* Input Data - Only show when detailed data is available */}
              {readinessData && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Input Data</Text>
              <ListSection>
                <ListItem label="RHR (Today)" value={`${formatValue(readinessData.RHR_min)} bpm`} />
                <ListItem label="Baseline RHR" value={`${formatValue(readinessData.RHR_min_base)} bpm`} />
                <ListItem label="TTN" value={`${formatValue(readinessData.TTN)} hrs`} />
                <ListItem label="TTN Base" value={`${formatValue(readinessData.TTN_base)} hrs`} />
                <ListItem label="RMSSD" value={`${formatValue(readinessData.RMSSD)} ms`} />
                <ListItem label="RMSSD Base" value={`${formatValue(readinessData.RMSSD_base)} ms`} />
                <ListItem label="Sleep (14d)" value={`${formatValue(readinessData.sleep14)} hrs`} />
                <ListItem label="Sleep (60d median)" value={`${formatValue(readinessData.sleep60_median)} hrs`} />
              </ListSection>
            </View>
          )}

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>

            {/* Summary (iOS-style grouped list) */}
            <ListSection>
              <ListItem label="Recovery Sub (50%)" value={`${formatValue(calculation.Recovery_sub)}`} />
              <ListItem label="Sleep Sub (30%)" value={`${formatValue(calculation.Sleep_sub)}`} />
              <ListItem label="Activity Sub (15%)" value={`${formatValue(calculation.Activity_sub)}`} />
              <ListItem label="Temperature (5%)" value={`${formatValue(calculation.Temp_score_cycle)}`} />
              <ListItem label="Raw Readiness" value={`${formatValue(calculation.RawReadiness)}`} />
              <ListItem label="Final Score (calibrated)" value={`${calculation.final}`} />
            </ListSection>
            
            {/* Detailed Steps - Only show when detailed data is available */}
            {readinessData && (
              <>
                {/* Recovery Component */}
                <View style={styles.componentSection}>
                  <Text style={styles.componentSectionTitle}>Recovery Pillar (50% weight)</Text>
                  
                  {/* RHR Score */}
                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>RHR Score (40%)</Text>
                      <Text style={styles.calculationFormula}>
                        clamp(80 - 40 × tanh(({formatValue(readinessData.RHR_min)} - {formatValue(readinessData.RHR_min_base)}) / (0.08 × {formatValue(readinessData.RHR_min_base)})))
                      </Text>
                      <Text style={styles.calculationDetail}>
                        Lower RHR = higher score
                      </Text>
                    </View>
                    <Text style={[
                      styles.calculationValue,
                      { color: getComponentColor(calculation.RHR_score) }
                    ]}>
                      {formatValue(calculation.RHR_score)}
                    </Text>
                  </View>

              {/* HRV Score (Acute) */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>HRV Score (20%)</Text>
                  <Text style={styles.calculationFormula}>
                    clamp(80 + 40 × tanh(ln({formatValue(readinessData.RMSSD)} / {formatValue(readinessData.RMSSD_base)}) / 0.25))
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Higher HRV = higher score
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.HRV_score) }
                ]}>
                  {formatValue(calculation.HRV_score)}
                </Text>
              </View>

              {/* HRV Balance Score */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>HRV Balance Score (20%)</Text>
                  <Text style={styles.calculationFormula}>
                    14-day weighted HRV vs 60-day baseline
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Ratio: {formatValue(calculation.HRVBalance_score > 0 ? readinessData.RMSSD / readinessData.RMSSD_base : 0)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.HRVBalance_score) }
                ]}>
                  {formatValue(calculation.HRVBalance_score)}
                </Text>
              </View>

              {/* Recovery Index Score */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Recovery Index Score (20%)</Text>
                  <Text style={styles.calculationFormula}>
                    max(TST_night - TTN, 0) = {formatValue(Math.max(readinessData.sleep14 - readinessData.TTN, 0))} hrs
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Hours after HR minimum
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.RecoveryIndex_score) }
                ]}>
                  {formatValue(calculation.RecoveryIndex_score)}
                </Text>
              </View>

              {/* Recovery Sub */}
              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Recovery Sub</Text>
                  <Text style={styles.calculationFormula}>
                    0.40 × {formatValue(calculation.RHR_score)} + 0.20 × {formatValue(calculation.HRV_score)} + 0.20 × {formatValue(calculation.HRVBalance_score)} + 0.20 × {formatValue(calculation.RecoveryIndex_score)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.Recovery_sub) }
                ]}>
                  {formatValue(calculation.Recovery_sub)}
                </Text>
              </View>
            </View>

            {/* Sleep Pillar Component */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Sleep Pillar (30% weight)</Text>
              
              {/* Sleep Need Calculation */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Need Base</Text>
                  <Text style={styles.calculationFormula}>
                    clamp({formatValue(readinessData.sleep60_median)}, 7.0, 8.5)
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.Need_base)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Load Ratio (7d)</Text>
                  <Text style={styles.calculationFormula}>
                    ({formatValue(readinessData.load7)} / 7) / {formatValue(readinessData.load60_avg)}
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.r_load7)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Need</Text>
                  <Text style={styles.calculationFormula}>
                    {formatValue(calculation.Need_base)} + 0.10 × {formatValue(readinessData.debt7)} + 0.25 × ({formatValue(calculation.r_load7)} - 1.0)
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.Need)}
                </Text>
              </View>

              {/* Sleep Short Score (24h) */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Short Score (45%)</Text>
                  <Text style={styles.calculationFormula}>
                    24h sleep ratio: {formatValue(calculation.r_ss)}
                  </Text>
                  <Text style={styles.calculationDetail}>
                    TST_24h / Need
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.Sleep_short_score) }
                ]}>
                  {formatValue(calculation.Sleep_short_score)}
                </Text>
              </View>

              {/* Sleep Balance Score (14d) */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Balance Score (35%)</Text>
                  <Text style={styles.calculationFormula}>
                    14-day weighted ratio: {formatValue(calculation.r_s)}
                  </Text>
                  <Text style={styles.calculationDetail}>
                    {getSleepBalanceDescription(calculation.r_s)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.SleepBalance_score) }
                ]}>
                  {formatValue(calculation.SleepBalance_score)}
                </Text>
              </View>

              {/* Sleep Regularity Score */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Regularity Score (20%)</Text>
                  <Text style={styles.calculationFormula}>
                    Mid-sleep std dev: {formatValue(calculation.sigma_ms)} hrs
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Lower variability = higher score
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.SleepRegularity_score) }
                ]}>
                  {formatValue(calculation.SleepRegularity_score)}
                </Text>
              </View>

              {/* Sleep Sub */}
              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Sub</Text>
                  <Text style={styles.calculationFormula}>
                    0.45 × {formatValue(calculation.Sleep_short_score)} + 0.35 × {formatValue(calculation.SleepBalance_score)} + 0.20 × {formatValue(calculation.SleepRegularity_score)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.Sleep_sub) }
                ]}>
                  {formatValue(calculation.Sleep_sub)}
                </Text>
              </View>
            </View>

            {/* Activity Pillar Component */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Activity Pillar (15% weight)</Text>
              
              {/* Activity Balance Score */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Activity Balance Score (65%)</Text>
                  <Text style={styles.calculationFormula}>
                    14-day weighted ratio: {formatValue(calculation.r_a)}
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Gaussian mapping around neutrality
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.ActivityBalance_score) }
                ]}>
                  {formatValue(calculation.ActivityBalance_score)}
                </Text>
              </View>

              {/* Previous Day Activity Score */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Previous Day Activity Score (35%)</Text>
                  <Text style={styles.calculationFormula}>
                    Load ratio: {formatValue(calculation.r_py)}
                  </Text>
                  <Text style={styles.calculationDetail}>
                    LoadScore: {formatValue(calculation.LoadScore)}, SedScore: {formatValue(calculation.SedScore)} (min)
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.PreviousDayActivity_score) }
                ]}>
                  {formatValue(calculation.PreviousDayActivity_score)}
                </Text>
              </View>

              {/* Activity Sub */}
              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Activity Sub</Text>
                  <Text style={styles.calculationFormula}>
                    0.65 × {formatValue(calculation.ActivityBalance_score)} + 0.35 × {formatValue(calculation.PreviousDayActivity_score)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.Activity_sub) }
                ]}>
                  {formatValue(calculation.Activity_sub)}
                </Text>
              </View>
            </View>

            {/* Temperature Component */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Temperature Contributor (5% weight)</Text>
              
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Temperature Score</Text>
                  <Text style={styles.calculationFormula}>
                    |ΔT|: {formatValue(calculation.d)}°C
                  </Text>
                  <Text style={styles.calculationDetail}>
                    ΔT: {formatValue(calculation.DeltaT)}°C ({formatValue(readinessData.tempNight)}°C - {formatValue(readinessData.tempBase)}°C)
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.Temp_score) }
                ]}>
                  {formatValue(calculation.Temp_score)}
                </Text>
              </View>

              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Temperature Score (Cycle-Adjusted)</Text>
                  <Text style={styles.calculationFormula}>
                    Adjusted for cycle/pregnancy effects
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.Temp_score_cycle) }
                ]}>
                  {formatValue(calculation.Temp_score_cycle)}
                </Text>
              </View>
            </View>
              </>
            )}

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Raw Readiness Score</Text>
                <Text style={styles.finalFormula}>
                  0.50 × {formatValue(calculation.Recovery_sub)} + 0.30 × {formatValue(calculation.Sleep_sub)} + 0.15 × {formatValue(calculation.Activity_sub)} + 0.05 × {formatValue(calculation.Temp_score_cycle)}
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getReadinessColor(calculation.RawReadiness) }
              ]}>
                {formatValue(calculation.RawReadiness)}
              </Text>
            </View>

            {/* Calibrated Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Readiness Score (Calibrated)</Text>
                <Text style={styles.finalFormula}>
                  1.05 × {formatValue(calculation.RawReadiness)} + 3.0
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getReadinessColor(calculation.final) }
              ]}>
                {calculation.final}
              </Text>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology (v1.3 - Oura-Aligned)</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                Majestic Readiness v1.3 outputs a daily 0–100 Readiness score designed to approximate Oura's Readiness using:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Recovery Pillar (50%):</Text> Combines RHR score (40%), acute HRV score (20%), 14-day HRV balance (20%), and Recovery Index (20%)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Sleep Pillar (30%):</Text> Combines 24h sleep score (45%), 14-day sleep balance (35%), and sleep regularity (20%)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Activity Pillar (15%):</Text> Combines 14-day activity balance (65%) and previous day activity score (35%)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Temperature (5%):</Text> Standalone contributor with optional cycle/pregnancy adjustments
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Calibration:</Text> Linear calibration applied to match Oura's numeric scale
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                All signals are relative to personal baselines (60-day medians). The score uses recency-weighted 14-day comparisons and advanced algorithms to provide personalized recommendations based on your unique physiological patterns.
              </Text>
            </View>
          </View>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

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
  },
  scoreSection: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  scoreValue: {
    fontSize: 48,
    fontWeight: '600', // Semibold per Majestic Design System
    color: HEALTH_COLORS.text.primary,
  },
  scoreUnit: {
    fontSize: 24,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginLeft: 4,
  },
  scoreStatus: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  scoreDescription: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  realDataBadge: {
    backgroundColor: HEALTH_COLORS.success,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  realDataText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
  },
  sampleDataBadge: {
    backgroundColor: HEALTH_COLORS.warning,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sampleDataText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
  },
  section: {
    paddingHorizontal: 20,
    paddingVertical: 16,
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
    width: (width - 60) / 2,
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  dataLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  dataValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  componentSection: {
    marginBottom: 20,
  },
  componentSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 8,
  },
  calculationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  subTotalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    borderRadius: 0,
    borderBottomColor: HEALTH_COLORS.text.secondary,
  },
  finalItem: {
    backgroundColor: HEALTH_COLORS.primary,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    borderRadius: 0,
    borderBottomWidth: 0,
  },
  calculationLeft: {
    flex: 1,
    paddingRight: 16,
  },
  calculationLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 2,
  },
  calculationFormula: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 2,
  },
  calculationDetail: {
    fontSize: 11,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  calculationValue: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    minWidth: 60,
    textAlign: 'right',
  },
  finalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 4,
  },
  finalFormula: {
    fontSize: 13,
    fontFamily: 'monospace',
    color: '#FFF',
    opacity: 0.9,
  },
  finalValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFF',
    minWidth: 60,
    textAlign: 'right',
  },
  methodologyContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  methodologyText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    lineHeight: 20,
  },
  methodologyList: {
    marginBottom: 12,
  },
  methodologyItem: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  methodologyBold: {
    fontWeight: '600',
  },
  methodologyNote: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  qualityContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  qualityText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  qualityNote: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 16,
  },
  // Chart styles
  chartContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  rangeSelector: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  rangeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: HEALTH_COLORS.cardBorder,
  },
  rangeButtonActive: {
    backgroundColor: '#30D158',
  },
  rangeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
  },
  rangeButtonTextActive: {
    color: '#000000',
  },
  rangeMicrocopy: {
    fontSize: 11,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 8,
  },
  tooltip: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: HEALTH_COLORS.cardBorder,
    borderRadius: 8,
    padding: 8,
    alignItems: 'flex-end',
  },
  tooltipValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  tooltipDate: {
    fontSize: 11,
    color: HEALTH_COLORS.text.secondary,
  },
  emptyChart: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyChartText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  insufficientDataContainer: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
  },
  insufficientDataIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  insufficientDataText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  breakdownToggle: {
    alignSelf: 'center',
    paddingVertical: 16,
    paddingHorizontal: 44,
  },
  breakdownChevron: {
    width: 6,
    height: 6,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#2C2C2E',
    transform: [{ rotate: '-45deg' }],
  },
  breakdownChevronExpanded: {
    transform: [{ rotate: '45deg' }],
  },
});

export default ReadinessScoreDetailsScreenV1_2;

