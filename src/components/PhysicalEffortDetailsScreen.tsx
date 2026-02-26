import React, { useState, useMemo, useEffect } from 'react';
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
import Svg, { Line, Circle, Path, Text as SvgText } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem } from './ui/List';
import {
  PhysicalEffortData,
  PhysicalEffortPace,
  ActivitySummary,
  ACTIVITY_BAND_CONFIG,
  DailyPhysicalEffort,
  getActivityBand,
} from '../types/physicalEffort';
import InterpretationBlock from './ui/InterpretationBlock';
import { getPhysicalEffortInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';
import { WorkoutSummary as PlanWorkoutSummary } from '../services/healthspanV1_2/HealthspanAggregator';
import { CompletedMinutes } from '../types/plan';

interface PhysicalEffortDetailsScreenProps {
  data: PhysicalEffortData | null;
  activitySummary: ActivitySummary | null;
  visible: boolean;
  onClose: () => void;
  planData?: {
    score: number;
    workouts?: PlanWorkoutSummary[];
    todayCompleted: CompletedMinutes;
    fourWeekAverage: CompletedMinutes | null;
  };
  pace?: PhysicalEffortPace;
}

const { width } = Dimensions.get('window');

// Range configuration for adaptive range selector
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

const PhysicalEffortDetailsScreen: React.FC<PhysicalEffortDetailsScreenProps> = ({
  data,
  activitySummary,
  visible,
  onClose,
  planData,
  pace,
}) => {
  const [chartRange, setChartRange] = useState<ChartRange>('all');
  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null);
  const [interpretation, setInterpretation] = useState<SignalInterpretation | null>(null);

  // Load interpretation when data or effective band changes.
  // When pace is available: use pace.timeNormalizedPct as the percentage (consistent with
  // the big number on screen) and omit rawData to avoid showing a conflicting "X% of baseline"
  // body text. effectiveBand ensures this only re-runs on band threshold crossings, not every
  // 60s tick.
  useEffect(() => {
    async function loadInterpretation() {
      if (data) {
        const usePace = pace != null;
        const interp = await getPhysicalEffortInterpretation({
          todayPctOfBaseline: usePace ? pace.timeNormalizedPct : data.todayPctOfBaseline,
          band: usePace ? getActivityBand(pace.timeNormalizedPct) : data.band,
          status: data.status,
          source: data.source,
          rawData: usePace ? undefined : (data.baseline ? {
            activeCalories: data.todayValue,
            baselineCalories: data.baseline.mean28d,
          } : undefined),
        });
        setInterpretation(interp);
      }
    }
    loadInterpretation();
  }, [data, effectiveBand]); // effectiveBand changes only on band threshold crossings, not every tick

  // Get band config — use pace-derived band when available so subtitle label and
  // interpretation headline are both consistent with the pace metric.
  const effectiveBand = pace ? getActivityBand(pace.timeNormalizedPct) : data?.band;
  const bandConfig = useMemo(() => {
    if (!data) return ACTIVITY_BAND_CONFIG.moderate;
    const band = pace ? getActivityBand(pace.timeNormalizedPct) : data.band;
    return ACTIVITY_BAND_CONFIG[band];
  }, [data, pace]);

  // Compute which range buttons to show based on available data
  const { visibleRanges, availableDays } = useMemo(() => {
    const availableDays = data?.history?.length ?? 0;
    
    // Show range only if availableDays >= range.days * 1.1
    // This ensures the range is meaningful (not near-redundant with "All")
    const validRanges = RANGE_CONFIG.filter(range => 
      availableDays >= range.days * 1.1
    );
    
    return { visibleRanges: validRanges, availableDays };
  }, [data?.history?.length]);

  // Reset to 'all' if current range is no longer valid
  useEffect(() => {
    if (chartRange !== 'all' && !visibleRanges.find(r => r.key === chartRange)) {
      setChartRange('all');
    }
  }, [visibleRanges, chartRange]);

  // Filter history based on selected range
  const filteredHistory = useMemo(() => {
    if (!data?.history) return [];
    
    if (chartRange === 'all') {
      return data.history;
    }
    
    const rangeConfig = RANGE_CONFIG.find(r => r.key === chartRange);
    if (!rangeConfig) return data.history;
    
    const now = new Date();
    const cutoffDate = new Date(now);
    cutoffDate.setDate(cutoffDate.getDate() - rangeConfig.days);
    
    return data.history.filter(d => new Date(d.date) >= cutoffDate);
  }, [data?.history, chartRange]);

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
        existing.push(d.value);
        weeks.set(weekKey, existing);
      });
      
      return Array.from(weeks.entries()).map(([date, values]) => ({
        date,
        value: values.reduce((a, b) => a + b, 0) / values.length,
        source: data?.source || 'activeEnergy' as const,
      })).sort((a, b) => a.date.localeCompare(b.date));
    }
    
    if (chartRange === 'all' && filteredHistory.length > 180) {
      // Monthly aggregation
      const months: Map<string, number[]> = new Map();
      filteredHistory.forEach(d => {
        const monthKey = d.date.substring(0, 7); // YYYY-MM
        const existing = months.get(monthKey) || [];
        existing.push(d.value);
        months.set(monthKey, existing);
      });
      
      return Array.from(months.entries()).map(([date, values]) => ({
        date: `${date}-01`,
        value: values.reduce((a, b) => a + b, 0) / values.length,
        source: data?.source || 'activeEnergy' as const,
      })).sort((a, b) => a.date.localeCompare(b.date));
    }
    
    return filteredHistory;
  }, [filteredHistory, chartRange, data?.source]);

  // Format date for display
  const formatDateLabel = (dateStr: string, short: boolean = false) => {
    const date = new Date(dateStr);
    if (short) {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // Get unit label based on source
  const getUnitLabel = () => {
    if (data?.source === 'activeEnergy') return 'kcal';
    return ''; // physicalEffort is unitless
  };

  // Chart rendering
  const renderChart = () => {
    if (aggregatedHistory.length === 0) {
      return (
        <View style={styles.emptyChart}>
          <Text style={styles.emptyChartText}>No data available</Text>
        </View>
      );
    }

    const chartWidth = width - 64;
    const chartHeight = 180;
    const padding = { top: 24, right: 16, bottom: 40, left: 56 };
    const graphWidth = chartWidth - padding.left - padding.right;
    const graphHeight = chartHeight - padding.top - padding.bottom;

    const values = aggregatedHistory.map(d => d.value);
    const maxValue = Math.max(...values, 1);
    const minValue = Math.min(...values, 0);
    const valueRange = maxValue - minValue || 1;

    // Generate path and points data
    const points = aggregatedHistory.map((d, i) => {
      const x = padding.left + (i / Math.max(aggregatedHistory.length - 1, 1)) * graphWidth;
      const y = padding.top + (1 - (d.value - minValue) / valueRange) * graphHeight;
      return { x, y, value: d.value, date: d.date };
    });

    const pathD = points.map((p, i) => 
      `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`
    ).join(' ');

    // Baseline line
    const baselineY = data?.baseline?.mean28d 
      ? padding.top + (1 - (data.baseline.mean28d - minValue) / valueRange) * graphHeight
      : null;

    // X-axis date labels (first, middle, last)
    const xAxisDates = [
      { index: 0, label: formatDateLabel(aggregatedHistory[0].date, true) },
      { index: Math.floor(aggregatedHistory.length / 2), label: formatDateLabel(aggregatedHistory[Math.floor(aggregatedHistory.length / 2)]?.date, true) },
      { index: aggregatedHistory.length - 1, label: formatDateLabel(aggregatedHistory[aggregatedHistory.length - 1].date, true) },
    ].filter((d, i, arr) => 
      // Remove duplicates for small datasets
      i === 0 || arr[i - 1].index !== d.index
    );

    const unit = getUnitLabel();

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
          {/* Y-axis labels - relative to baseline */}
          <SvgText
            x={padding.left - 8}
            y={padding.top + 4}
            fontSize={9}
            fill={HEALTH_COLORS.text.muted}
            textAnchor="end"
          >
            Above Avg
          </SvgText>
          {/* Only show "Your Avg" if baseline exists and won't overlap with top/bottom labels */}
          {baselineY && 
           baselineY > padding.top + 20 && 
           baselineY < padding.top + graphHeight - 16 && (
            <SvgText
              x={padding.left - 8}
              y={baselineY + 3}
              fontSize={9}
              fill={HEALTH_COLORS.text.muted}
              textAnchor="end"
            >
              Your Avg
            </SvgText>
          )}
          <SvgText
            x={padding.left - 8}
            y={padding.top + graphHeight + 4}
            fontSize={9}
            fill={HEALTH_COLORS.text.muted}
            textAnchor="end"
          >
            Below Avg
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

          {/* Baseline line */}
          {baselineY && (
            <Line
              x1={padding.left}
              y1={baselineY}
              x2={chartWidth - padding.right}
              y2={baselineY}
              stroke={HEALTH_COLORS.text.muted}
              strokeWidth={1}
              strokeDasharray="4,4"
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

          {/* Data line */}
          <Path
            d={pathD}
            stroke="#0A84FF"
            strokeWidth={2}
            fill="none"
          />

          {/* Data points - visual only, touch handled by Pressable */}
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
          <View style={styles.tooltip}>
            <Text style={styles.tooltipValue}>
              {Math.round(selectedPoint.value)}{unit ? ` ${unit}` : ''}
            </Text>
            <Text style={styles.tooltipDate}>
              {formatDateLabel(selectedPoint.date)}
            </Text>
          </View>
        )}
      </View>
    );
  };

  // Format workout type for display
  const formatWorkoutType = (type: string) => {
    return type
      .replace(/HKWorkoutActivityType/, '')
      .replace(/([A-Z])/g, ' $1')
      .trim();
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
          <Text style={styles.title}>Physical Effort</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Section 1: Today's Physical Effort */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Today's Physical Effort</Text>
            <View style={styles.todayContainer}>
              {pace ? (
                // Pace layout — time-normalized % as lead metric
                <View style={styles.todayValueContainer}>
                  <View style={styles.todayValueRow}>
                    <Text style={styles.todayValue}>{pace.timeNormalizedPct}</Text>
                    <Text style={styles.todayValueUnit}>%</Text>
                  </View>
                  <Text style={styles.todayPaceContext}>of your usual pace by now</Text>
                  <View style={styles.paceChip}>
                    <Text style={styles.paceChipText}>
                      {`${bandConfig.label}  ·  ${Math.round(Number.isFinite(data?.todayValue) ? data!.todayValue : 0)} cal`}
                    </Text>
                  </View>
                  {pace.projectedCal != null && (
                    <Text style={styles.todayHelper}>
                      {`On pace for ~${pace.projectedCal} cal${pace.projectedCal > pace.baseline * 1.15 ? ' ↑' : ''}${pace.hoursRemaining > 0 ? `  ·  ${pace.hoursRemaining}h left` : ''}`}
                    </Text>
                  )}
                </View>
              ) : (
                // Legacy layout — calories as lead metric
                <View style={styles.todayValueContainer}>
                  <View style={styles.todayValueRow}>
                    <Text style={styles.todayValue}>
                      {data ? Math.round(data.todayValue) : '--'}
                    </Text>
                    <Text style={styles.todayValueUnit}>cal</Text>
                  </View>
                  <Text style={[styles.todayBand, { color: '#0A84FF' }]}>
                    {bandConfig.label}
                  </Text>
                  {data && data.status === 'active' && data.todayPctOfBaseline > 0 && (
                    <Text style={styles.todayPct}>
                      {data.todayPctOfBaseline}% of your usual
                    </Text>
                  )}
                  <Text style={styles.todayHelper}>Accumulated since midnight</Text>
                </View>
              )}
            </View>
          </View>

          {/* Interpretation Block */}
          {interpretation && (
            <InterpretationBlock
              interpretation={interpretation}
              accentColor={bandConfig.color}
              containerStyle={{ marginTop: 24 }}
            />
          )}

          {/* Section 2: Activity Summary (Today Only) */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Activity Summary (Today)</Text>
            <ListSection containerStyle={{ backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0 }}>
              <ListItem 
                label="Steps" 
                value={activitySummary ? activitySummary.steps.toLocaleString() : '--'} 
              />
              <ListItem 
                label="Active Calories" 
                value={activitySummary ? `${activitySummary.activeCalories} kcal` : '--'} 
              />
              <ListItem 
                label="Exercise Minutes" 
                value={activitySummary ? `${activitySummary.exerciseMinutes} min` : '--'} 
              />
              <ListItem 
                label="Walking Distance" 
                value={activitySummary ? `${activitySummary.walkingDistance} km` : '--'} 
              />
            </ListSection>

            {/* Today's Workouts — plan path (all sources) */}
            {planData && (
              <>
                <Text style={styles.workoutsTitle}>Today's Workouts</Text>
                {planData.workouts === undefined ? (
                  <Text style={styles.workoutsLoading}>Workout list loading…</Text>
                ) : planData.workouts.length === 0 ? (
                  <Text style={styles.workoutsLoading}>No workouts recorded today</Text>
                ) : (
                  <ListSection containerStyle={{ backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0 }}>
                    {planData.workouts.map((workout: PlanWorkoutSummary) => {
                      const zoneStr = workout.isStrength
                        ? `${Math.round(workout.durationMin)} min strength`
                        : [
                            workout.minutes.zone1 > 0 && `Z1: ${Math.round(workout.minutes.zone1)}m`,
                            workout.minutes.zones2to3 > 0 && `Z2-3: ${Math.round(workout.minutes.zones2to3)}m`,
                            workout.minutes.zones4to5 > 0 && `Z4-5: ${Math.round(workout.minutes.zones4to5)}m`,
                          ].filter(Boolean).join(' · ') || `${Math.round(workout.durationMin)} min`;
                      return (
                        <ListItem
                          key={workout.id}
                          label={`${formatWorkoutType(workout.type)}${workout.estimated ? ' ·est' : ''}`}
                          value={zoneStr}
                        />
                      );
                    })}
                  </ListSection>
                )}

                {/* Zone Breakdown */}
                <Text style={styles.workoutsTitle}>Zone Breakdown</Text>
                <Text style={styles.zoneBreakdownSubtitle}>vs. your daily average (4-week baseline)</Text>
                {(() => {
                  const fwa = planData.fourWeekAverage;
                  const tc = planData.todayCompleted;
                  const zoneRows: { label: string; today: number; avg: number }[] = [
                    { label: 'Zone 1', today: tc.zone1, avg: fwa ? fwa.zone1 / 7 : 0 },
                    { label: 'Zones 2–3', today: tc.zones2to3, avg: fwa ? fwa.zones2to3 / 7 : 0 },
                    { label: 'Zones 4–5', today: tc.zones4to5, avg: fwa ? fwa.zones4to5 / 7 : 0 },
                    { label: 'Strength', today: tc.strength, avg: fwa ? fwa.strength / 7 : 0 },
                  ];
                  return (
                    <View style={styles.zoneBreakdownContainer}>
                      {zoneRows.map(row => {
                        const avgRounded = Math.round(row.avg);
                        const fill = avgRounded === 0 ? 0 : Math.min(row.today / row.avg, 1);
                        return (
                          <View key={row.label} style={styles.zoneRow}>
                            <Text style={styles.zoneLabel}>{row.label}</Text>
                            <View style={styles.zoneBarContainer}>
                              <View style={[styles.zoneBarFill, { flex: fill }]} />
                              <View style={{ flex: 1 - fill }} />
                            </View>
                            <Text style={styles.zoneValue}>
                              {`${Math.round(row.today)} / ${fwa ? avgRounded : '--'} min`}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  );
                })()}
              </>
            )}

            {/* Today's Workouts — HK fallback path (when no plan data) */}
            {!planData && activitySummary && activitySummary.workouts.length > 0 && (
              <>
                <Text style={styles.workoutsTitle}>Today's Workouts</Text>
                <ListSection containerStyle={{ backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0 }}>
                  {activitySummary.workouts.map((workout, index) => (
                    <ListItem
                      key={index}
                      label={formatWorkoutType(workout.type)}
                      value={`${workout.duration} min • ${workout.calories} kcal`}
                    />
                  ))}
                </ListSection>
              </>
            )}
          </View>

          {/* Section 3: History Chart */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>History</Text>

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

              {/* "All" button - always shown */}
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
            <View style={styles.chartContainer}>
              {renderChart()}
            </View>

            {/* Data points info */}
            <Text style={styles.chartInfo}>
              {chartRange === 'all' && availableDays < 180
                ? `Showing all available data (${availableDays} days)`
                : `${aggregatedHistory.length} data points`}
              {chartRange === '1y' && aggregatedHistory.length < filteredHistory.length && ' (weekly avg)'}
              {chartRange === 'all' && availableDays > 180 && aggregatedHistory.length < filteredHistory.length && ' (monthly avg)'}
            </Text>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About Physical Effort</Text>
            <View style={styles.methodologyCard}>
              <Text style={styles.methodologyText}>
                Physical Effort represents your overall daily exertion relative to your personal baseline. 
                It answers "How active was I compared to my normal?"
              </Text>
              <Text style={styles.methodologyText}>
                {data?.source === 'physicalEffort' 
                  ? 'Using Apple\'s Physical Effort metric (iOS 17+).'
                  : 'Using Active Energy as a proxy for effort.'}
              </Text>
              <Text style={styles.methodologyText}>
                Your baseline is calculated from the last 28 days of activity data.
              </Text>
            </View>
          </View>

          {/* Status info */}
          {data && data.status !== 'active' && (
            <View style={styles.section}>
              <View style={styles.statusCard}>
                <Text style={styles.statusTitle}>
                  {data.status === 'building_baseline' 
                    ? 'Building Baseline' 
                    : 'Baseline Stabilizing'}
                </Text>
                <Text style={styles.statusText}>
                  {data.status === 'building_baseline'
                    ? `Need ${7 - data.dataDays} more days of data for initial baseline.`
                    : `${28 - data.dataDays} more days until baseline is fully established.`}
                </Text>
              </View>
            </View>
          )}

          {/* Bottom padding */}
          <View style={{ height: 40 }} />
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0D0F',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  todayContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  todayValueContainer: {
    alignItems: 'center',
    marginBottom: 8,
  },
  todayValue: {
    fontSize: 64,
    fontWeight: '600', // Semibold per Majestic Design System
    color: HEALTH_COLORS.text.primary,
  },
  todayValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  todayValueUnit: {
    fontSize: 24,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.5)',
    marginLeft: 4,
  },
  todayBand: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 4,
  },
  todayPct: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    marginTop: 4,
  },
  todayPaceContext: {
    fontSize: 17,
    fontWeight: '400',
    color: HEALTH_COLORS.text.primary,
    marginTop: 4,
  },
  paceChip: {
    backgroundColor: HEALTH_COLORS.primary,
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignSelf: 'center',
    marginTop: 10,
  },
  paceChipText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
  },
  todayHelper: {
    fontSize: 13,
    color: HEALTH_COLORS.text.muted,
    marginTop: 8,
  },
  rangeSelector: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 8,
    marginBottom: 16,
  },
  rangeButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#2C2C2E',
  },
  rangeButtonActive: {
    backgroundColor: HEALTH_COLORS.primary,
  },
  rangeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
  },
  rangeButtonTextActive: {
    color: HEALTH_COLORS.text.primary,
  },
  chartContainer: {
    paddingVertical: 4,
  },
  emptyChart: {
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyChartText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.muted,
  },
  chartInfo: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 8,
  },
  tooltip: {
    backgroundColor: '#2C2C2E',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  tooltipValue: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  tooltipDate: {
    fontSize: 13,
    color: HEALTH_COLORS.text.secondary,
    marginTop: 2,
  },
  workoutsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginTop: 16,
    marginBottom: 8,
  },
  workoutsLoading: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
  },
  zoneBreakdownSubtitle: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 12,
    marginTop: -4,
  },
  zoneBreakdownContainer: {
    marginBottom: 8,
  },
  zoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  zoneLabel: {
    fontSize: 13,
    color: HEALTH_COLORS.text.secondary,
    width: 72,
  },
  zoneBarContainer: {
    flex: 1,
    height: 6,
    backgroundColor: '#3A3A3C',
    borderRadius: 3,
    flexDirection: 'row',
    overflow: 'hidden',
    marginHorizontal: 8,
  },
  zoneBarFill: {
    backgroundColor: '#0A84FF',
    borderRadius: 3,
  },
  zoneValue: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    width: 90,
    textAlign: 'right',
  },
  methodologyCard: {
    paddingVertical: 4,
  },
  methodologyText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    marginBottom: 8,
  },
  statusCard: {
    paddingVertical: 4,
    paddingLeft: 12,
    borderLeftWidth: 3,
    borderLeftColor: HEALTH_COLORS.warning,
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.warning,
    marginBottom: 4,
  },
  statusText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
});

export default PhysicalEffortDetailsScreen;





