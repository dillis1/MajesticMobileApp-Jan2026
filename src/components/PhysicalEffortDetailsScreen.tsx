import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
} from 'react-native';
import Svg, { Line, Circle, Path, Rect, G, Text as SvgText } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem } from './ui/List';
import { 
  PhysicalEffortData,
  ActivitySummary,
  ACTIVITY_BAND_CONFIG,
  DailyPhysicalEffort,
} from '../types/physicalEffort';

interface PhysicalEffortDetailsScreenProps {
  data: PhysicalEffortData | null;
  activitySummary: ActivitySummary | null;
  visible: boolean;
  onClose: () => void;
}

const { width } = Dimensions.get('window');

type ChartRange = '30d' | '60d' | '90d' | '180d' | '1y' | 'all';

const PhysicalEffortDetailsScreen: React.FC<PhysicalEffortDetailsScreenProps> = ({
  data,
  activitySummary,
  visible,
  onClose,
}) => {
  const [chartRange, setChartRange] = useState<ChartRange>('30d');

  // Get band config
  const bandConfig = useMemo(() => {
    if (!data) return ACTIVITY_BAND_CONFIG.moderate;
    return ACTIVITY_BAND_CONFIG[data.band];
  }, [data]);

  // Filter history based on selected range
  const filteredHistory = useMemo(() => {
    if (!data?.history) return [];
    
    const now = new Date();
    let daysBack: number;
    
    switch (chartRange) {
      case '30d': daysBack = 30; break;
      case '60d': daysBack = 60; break;
      case '90d': daysBack = 90; break;
      case '180d': daysBack = 180; break;
      case '1y': daysBack = 365; break;
      case 'all': daysBack = 9999; break;
      default: daysBack = 30;
    }
    
    const cutoffDate = new Date(now);
    cutoffDate.setDate(cutoffDate.getDate() - daysBack);
    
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
    const chartHeight = 160;
    const padding = { top: 20, right: 16, bottom: 30, left: 40 };
    const graphWidth = chartWidth - padding.left - padding.right;
    const graphHeight = chartHeight - padding.top - padding.bottom;

    const values = aggregatedHistory.map(d => d.value);
    const maxValue = Math.max(...values, 1);
    const minValue = Math.min(...values, 0);
    const valueRange = maxValue - minValue || 1;

    // Generate path
    const points = aggregatedHistory.map((d, i) => {
      const x = padding.left + (i / Math.max(aggregatedHistory.length - 1, 1)) * graphWidth;
      const y = padding.top + (1 - (d.value - minValue) / valueRange) * graphHeight;
      return { x, y };
    });

    const pathD = points.map((p, i) => 
      `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`
    ).join(' ');

    // Baseline line
    const baselineY = data?.baseline?.mean28d 
      ? padding.top + (1 - (data.baseline.mean28d - minValue) / valueRange) * graphHeight
      : null;

    return (
      <Svg width={chartWidth} height={chartHeight}>
        {/* Y-axis labels */}
        <SvgText
          x={padding.left - 8}
          y={padding.top + 4}
          fontSize={10}
          fill={HEALTH_COLORS.text.muted}
          textAnchor="end"
        >
          {Math.round(maxValue)}
        </SvgText>
        <SvgText
          x={padding.left - 8}
          y={padding.top + graphHeight + 4}
          fontSize={10}
          fill={HEALTH_COLORS.text.muted}
          textAnchor="end"
        >
          {Math.round(minValue)}
        </SvgText>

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

        {/* Data line */}
        <Path
          d={pathD}
          stroke={bandConfig.color}
          strokeWidth={2}
          fill="none"
        />

        {/* Data points */}
        {points.map((p, i) => (
          <Circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={3}
            fill={bandConfig.color}
          />
        ))}
      </Svg>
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
              <View style={styles.todayValueContainer}>
                <Text style={styles.todayValue}>
                  {data ? Math.round(data.todayValue) : '--'}
                </Text>
                <Text style={[styles.todayBand, { color: bandConfig.color }]}>
                  {bandConfig.label}
                </Text>
              </View>
              {data && data.status === 'active' && data.todayPctOfBaseline > 0 && (
                <Text style={styles.todayPct}>
                  {data.todayPctOfBaseline}% of your usual
                </Text>
              )}
              <Text style={styles.todayHelper}>Accumulated since midnight</Text>
            </View>
          </View>

          {/* Section 2: History Chart */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>History</Text>
            
            {/* Range selector */}
            <View style={styles.rangeSelector}>
              {(['30d', '60d', '90d', '180d', '1y', 'all'] as ChartRange[]).map((range) => (
                <TouchableOpacity
                  key={range}
                  style={[
                    styles.rangeButton,
                    chartRange === range && styles.rangeButtonActive,
                  ]}
                  onPress={() => setChartRange(range)}
                >
                  <Text style={[
                    styles.rangeButtonText,
                    chartRange === range && styles.rangeButtonTextActive,
                  ]}>
                    {range === 'all' ? 'All' : range.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Chart */}
            <View style={styles.chartContainer}>
              {renderChart()}
            </View>

            {/* Data points info */}
            <Text style={styles.chartInfo}>
              {aggregatedHistory.length} data points
              {chartRange === '1y' && ' (weekly average)'}
              {chartRange === 'all' && aggregatedHistory.length < filteredHistory.length && ' (monthly average)'}
            </Text>
          </View>

          {/* Section 3: Activity Summary (Today Only) */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Activity Summary (Today)</Text>
            <ListSection>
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

            {/* Workouts */}
            {activitySummary && activitySummary.workouts.length > 0 && (
              <>
                <Text style={styles.workoutsTitle}>Today's Workouts</Text>
                <ListSection>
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
    backgroundColor: HEALTH_COLORS.background,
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
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  todayValueContainer: {
    alignItems: 'center',
    marginBottom: 8,
  },
  todayValue: {
    fontSize: 64,
    fontWeight: '200',
    color: HEALTH_COLORS.text.primary,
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
  todayHelper: {
    fontSize: 13,
    color: HEALTH_COLORS.text.muted,
    marginTop: 8,
  },
  rangeSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  rangeButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: HEALTH_COLORS.cardBackground,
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
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 12,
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
  workoutsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginTop: 16,
    marginBottom: 8,
  },
  methodologyCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
  },
  methodologyText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    marginBottom: 8,
  },
  statusCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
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




