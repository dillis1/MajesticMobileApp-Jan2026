/**
 * Stress Score Chart Component
 * Displays stress score over time with a trendline
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Svg, { Path, Line, Circle, G, Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { StressScoreHistoryEntry } from '../services/StressScoreHistoryService';
import { HEALTH_COLORS } from '../constants/healthConstants';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CHART_WIDTH = SCREEN_WIDTH - 40; // Account for padding
const CHART_HEIGHT = 200;
const CHART_PADDING_TOP = 20;
const CHART_PADDING_BOTTOM = 30;
const CHART_PADDING_LEFT = 40;
const CHART_PADDING_RIGHT = 20;

interface StressScoreChartProps {
  history: StressScoreHistoryEntry[];
  showTrendline?: boolean;
}

const StressScoreChart: React.FC<StressScoreChartProps> = ({
  history,
  showTrendline = true,
}) => {
  const chartData = useMemo(() => {
    if (history.length === 0) {
      return {
        points: [],
        trendline: null,
        minScore: 0,
        maxScore: 100,
        xScale: 1,
        yScale: 1,
      };
    }

    const scores = history.map(entry => entry.stressScore);
    const minScore = Math.max(0, Math.min(...scores) - 10);
    const maxScore = Math.min(100, Math.max(...scores) + 10);
    const scoreRange = maxScore - minScore || 100;

    const plotWidth = CHART_WIDTH - CHART_PADDING_LEFT - CHART_PADDING_RIGHT;
    const plotHeight = CHART_HEIGHT - CHART_PADDING_TOP - CHART_PADDING_BOTTOM;

    const xScale = history.length > 1 ? plotWidth / (history.length - 1) : 0;
    const yScale = plotHeight / scoreRange;

    // Calculate points
    const points = history.map((entry, index) => {
      const x = CHART_PADDING_LEFT + index * xScale;
      const y = CHART_PADDING_TOP + plotHeight - (entry.stressScore - minScore) * yScale;
      return { x, y, score: entry.stressScore, timestamp: entry.timestamp };
    });

    // Calculate trendline
    let trendline: { start: { x: number; y: number }; end: { x: number; y: number } } | null = null;

    if (showTrendline && history.length >= 2) {
      const x = history.map((_, i) => i);
      const y = history.map(entry => entry.stressScore);
      const n = x.length;
      const sumX = x.reduce((a, b) => a + b, 0);
      const sumY = y.reduce((a, b) => a + b, 0);
      const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
      const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);

      const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
      const intercept = (sumY - slope * sumX) / n;

      const startY = intercept;
      const endY = slope * (n - 1) + intercept;

      const startX = CHART_PADDING_LEFT;
      const endX = CHART_PADDING_LEFT + (n - 1) * xScale;
      const startYPlot = CHART_PADDING_TOP + plotHeight - (startY - minScore) * yScale;
      const endYPlot = CHART_PADDING_TOP + plotHeight - (endY - minScore) * yScale;

      trendline = {
        start: { x: startX, y: startYPlot },
        end: { x: endX, y: endYPlot },
      };
    }

    return {
      points,
      trendline,
      minScore,
      maxScore,
      xScale,
      yScale,
    };
  }, [history, showTrendline]);

  const getStressColor = (score: number) => {
    if (score >= 75) return '#FF3B30'; // Stressed
    if (score >= 50) return '#FFB800'; // Engaged
    if (score >= 25) return '#00D4FF'; // Calm
    return '#00FF88'; // Recovered
  };

  // Generate X-axis labels
  // If all entries are from the same day, show time. Otherwise show dates.
  // IMPORTANT: All hooks must be called before any early returns
  const allSameDay = useMemo(() => {
    if (history.length === 0) return false;
    const firstDate = new Date(history[0].timestamp);
    const firstDay = new Date(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate());
    return history.every(entry => {
      const entryDate = new Date(entry.timestamp);
      const entryDay = new Date(entryDate.getFullYear(), entryDate.getMonth(), entryDate.getDate());
      return entryDay.getTime() === firstDay.getTime();
    });
  }, [history]);

  // Check if timestamps are very close together (within same hour)
  const timestampsAreClose = useMemo(() => {
    if (history.length < 2) return false;
    const firstTime = new Date(history[0].timestamp).getTime();
    const lastTime = new Date(history[history.length - 1].timestamp).getTime();
    const diffHours = Math.abs(lastTime - firstTime) / (1000 * 60 * 60);
    return diffHours < 1; // Less than 1 hour difference
  }, [history]);

  const formatDate = (timestamp: string, showTime: boolean = false) => {
    const date = new Date(timestamp);
    const now = new Date();
    
    // Reset time to midnight for day comparison
    const dateMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.floor((nowMidnight.getTime() - dateMidnight.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      if (showTime) {
        // Show time for today's entries
        const hours = date.getHours();
        const minutes = date.getMinutes();
        const ampm = hours >= 12 ? 'PM' : 'AM';
        const displayHours = hours % 12 || 12;
        return `${displayHours}:${minutes.toString().padStart(2, '0')} ${ampm}`;
      }
      return 'Today';
    }
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const xAxisLabels = useMemo(() => {
    const labels: Array<{ label: string; position: number }> = [];
    
    if (history.length === 0) return labels;
    
    // For same-day entries, show time
    if (allSameDay && history.length > 1) {
      // If timestamps are very close, show entry numbers instead
      if (timestampsAreClose && history.length > 3) {
        // Show first, middle, last with entry numbers
        labels.push({
          label: `#1`,
          position: 0,
        });
        const midIndex = Math.floor(history.length / 2);
        labels.push({
          label: `#${midIndex + 1}`,
          position: midIndex,
        });
        labels.push({
          label: `#${history.length}`,
          position: history.length - 1,
        });
      } else {
        // Show labels with time - distribute evenly
        const numLabels = Math.min(history.length, 5); // Max 5 labels to avoid crowding
        const step = history.length > 1 ? (history.length - 1) / (numLabels - 1) : 0;
        
        for (let i = 0; i < numLabels; i++) {
          const position = Math.round(i * step);
          if (position < history.length) {
            labels.push({
              label: formatDate(history[position].timestamp, true),
              position,
            });
          }
        }
      }
    } else {
      // For multi-day entries, show dates
      // Show first entry
      labels.push({
        label: formatDate(history[0].timestamp, false),
        position: 0,
      });
      
      // Show middle entry if there are more than 2
      if (history.length > 2) {
        const midIndex = Math.floor(history.length / 2);
        labels.push({
          label: formatDate(history[midIndex].timestamp, false),
          position: midIndex,
        });
      }
      
      // Show last entry
      if (history.length > 1) {
        labels.push({
          label: formatDate(history[history.length - 1].timestamp, false),
          position: history.length - 1,
        });
      }
    }
    
    return labels;
  }, [history, allSameDay, timestampsAreClose]);

  // Now we can do early return after all hooks are called
  if (history.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>No historical data available</Text>
          <Text style={styles.emptySubtext}>
            Stress scores will appear here as they are recorded
          </Text>
        </View>
      </View>
    );
  }

  const { points, trendline, minScore, maxScore } = chartData;

  // Generate Y-axis labels
  const yAxisLabels = [];
  const numLabels = 5;
  for (let i = 0; i <= numLabels; i++) {
    const value = minScore + (maxScore - minScore) * (i / numLabels);
    yAxisLabels.push(Math.round(value));
  }

  // Create path for the line
  const linePath = points.length > 0
    ? points
        .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
        .join(' ')
    : '';

  return (
    <View style={styles.container}>
      <View style={styles.chartContainer}>
        <Svg width={CHART_WIDTH} height={CHART_HEIGHT}>
          <Defs>
            <LinearGradient id="lineGradient" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.3" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </LinearGradient>
          </Defs>

          {/* Y-axis grid lines and labels */}
          {yAxisLabels.map((value, index) => {
            const y = CHART_PADDING_TOP + (CHART_HEIGHT - CHART_PADDING_TOP - CHART_PADDING_BOTTOM) * (1 - index / numLabels);
            return (
              <G key={`y-${value}`}>
                <Line
                  x1={CHART_PADDING_LEFT}
                  y1={y}
                  x2={CHART_WIDTH - CHART_PADDING_RIGHT}
                  y2={y}
                  stroke={HEALTH_COLORS.cardBorder}
                  strokeWidth="0.5"
                  strokeDasharray="2,2"
                />
                <SvgText
                  x={CHART_PADDING_LEFT - 10}
                  y={y + 4}
                  fontSize="10"
                  fill={HEALTH_COLORS.text.secondary}
                  textAnchor="end"
                >
                  {value}
                </SvgText>
              </G>
            );
          })}

          {/* Area under the curve */}
          {linePath && (
            <Path
              d={`${linePath} L ${points[points.length - 1].x} ${CHART_HEIGHT - CHART_PADDING_BOTTOM} L ${points[0].x} ${CHART_HEIGHT - CHART_PADDING_BOTTOM} Z`}
              fill="url(#lineGradient)"
            />
          )}

          {/* Trendline */}
          {trendline && (
            <Line
              x1={trendline.start.x}
              y1={trendline.start.y}
              x2={trendline.end.x}
              y2={trendline.end.y}
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeDasharray="4,4"
              opacity={0.6}
            />
          )}

          {/* Main line */}
          {linePath && (
            <Path
              d={linePath}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data points */}
          {points.map((point, index) => (
            <Circle
              key={index}
              cx={point.x}
              cy={point.y}
              r="4"
              fill={getStressColor(point.score)}
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          ))}

          {/* X-axis labels */}
          {xAxisLabels.map((label, index) => {
            const x = CHART_PADDING_LEFT + label.position * chartData.xScale;
            return (
              <SvgText
                key={`x-${index}`}
                x={x}
                y={CHART_HEIGHT - 10}
                fontSize="10"
                fill={HEALTH_COLORS.text.secondary}
                textAnchor="middle"
              >
                {label.label}
              </SvgText>
            );
          })}
        </Svg>
      </View>

      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendLine, { backgroundColor: '#FFFFFF' }]} />
          <Text style={styles.legendText}>Stress Score</Text>
        </View>
        {trendline && (
          <View style={styles.legendItem}>
            <View style={[styles.legendLine, styles.legendLineDashed, { backgroundColor: '#FFFFFF' }]} />
            <Text style={styles.legendText}>Trend</Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginVertical: 8,
  },
  chartContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 10,
  },
  legendLine: {
    width: 20,
    height: 2,
    borderRadius: 1,
  },
  legendLineDashed: {
    borderStyle: 'dashed',
    borderWidth: 2,
    backgroundColor: 'transparent',
    borderColor: '#FFFFFF',
  },
  legendText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
});

export default StressScoreChart;

