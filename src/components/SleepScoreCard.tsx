import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { SleepScoreComponents } from '../types/health';
import SFIcon from './ui/SFIcon';
import { SleepScoreService } from '../services/SleepScoreService';

interface SleepScoreCardProps {
  sleepScoreComponents: SleepScoreComponents;
  isRealData?: boolean;
  onPress?: () => void;
}

const SleepScoreCard: React.FC<SleepScoreCardProps> = memo(({
  sleepScoreComponents,
  isRealData = false,
  onPress,
}) => {
  const { final } = sleepScoreComponents;

  // Get sleep data for display
  const sleepData = useMemo(() => {
    // Try to get sample data for display (includes stages and times)
    try {
      const sampleData = SleepScoreService.generateSampleSleepData();
      const bedtime = sampleData.timing.bedtime;
      // Calculate end time from bedtime + sleep duration
      const totalSleepMinutes = sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM;
      const [bedHour, bedMin] = bedtime.split(':').map(Number);
      const bedMinutes = bedHour * 60 + bedMin;
      const wakeMinutes = bedMinutes + totalSleepMinutes;
      const wakeHour = Math.floor(wakeMinutes / 60) % 24;
      const wakeMin = wakeMinutes % 60;
      const sleepEndTime = `${wakeHour.toString().padStart(2, '0')}:${wakeMin.toString().padStart(2, '0')}`;
      
      return {
        deepSleepMinutes: sampleData.stages.asleepDeep,
        remSleepMinutes: sampleData.stages.asleepREM,
        totalSleepMinutes: totalSleepMinutes,
        sleepStartTime: bedtime,
        sleepEndTime: sleepEndTime,
      };
    } catch {
      // Fallback values - using wider, more centered sleep times (11 PM to 7 AM)
      return {
        deepSleepMinutes: 90,
        remSleepMinutes: 120,
        totalSleepMinutes: 480, // 8 hours - wider segment
        sleepStartTime: '23:00', // 11 PM - more centered
        sleepEndTime: '07:00', // 7 AM
      };
    }
  }, []);

  // Calculate progress percentage (0-100)
  const progressPercentage = useMemo(() => {
    return Math.min(Math.max(final, 0), 100);
  }, [final]);
  
  // SVG progress ring constants
  const RING_SIZE = 180;
  const STROKE_WIDTH = 12;
  const radius = (RING_SIZE - STROKE_WIDTH) / 2; // 84
  const centerX = RING_SIZE / 2; // 90
  const centerY = RING_SIZE / 2; // 90
  const circumference = 2 * Math.PI * radius;
  
  // Calculate stroke dash offset for progress (starts from top, goes clockwise)
  const strokeDashoffset = useMemo(() => {
    return circumference - (progressPercentage / 100) * circumference;
  }, [progressPercentage, circumference]);

  const scoreStatus = useMemo(() => {
    if (final >= 80) return 'Excellent';
    if (final >= 60) return 'Good';
    if (final >= 40) return 'Fair';
    return 'Poor';
  }, [final]);

  // Format time duration
  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  // Format time for display (convert 24h to 12h format)
  const formatTime = (timeString: string) => {
    try {
      const [hours, minutes] = timeString.split(':');
      const hour = parseInt(hours, 10);
      const ampm = hour >= 12 ? 'am' : 'am'; // Fix: should check if >= 12 for pm
      const hour12 = hour % 12 || 12;
      if (hour >= 12) {
        return `${hour12}:${minutes} pm`;
      }
      return `${hour12}:${minutes} am`;
    } catch {
      return timeString;
    }
  };

  // Convert time string (HH:MM) to minutes from midnight
  const timeToMinutes = (timeString: string): number => {
    try {
      const [hours, minutes] = timeString.split(':');
      return parseInt(hours, 10) * 60 + parseInt(minutes, 10);
    } catch {
      return 0;
    }
  };

  // Calculate time bar position and width
  const timeBarMetrics = useMemo(() => {
    const startMinutes = timeToMinutes(sleepData.sleepStartTime);
    let endMinutes = timeToMinutes(sleepData.sleepEndTime);
    
    // Total minutes in a day
    const totalMinutes = 24 * 60;
    
    // Check if sleep spans midnight
    const spansMidnight = endMinutes <= startMinutes;
    
    // If sleep spans midnight, add 24 hours to end time
    if (spansMidnight) {
      endMinutes += totalMinutes;
    }
    
    // Calculate sleep duration
    const sleepDuration = endMinutes - startMinutes;
    const widthPercent = (sleepDuration / totalMinutes) * 100;
    
    // Calculate start position
    const startMinutesNormalized = startMinutes % totalMinutes;
    let leftPercent = (startMinutesNormalized / totalMinutes) * 100;
    
    // Calculate end position
    let endPosition = leftPercent + widthPercent;
    
    // For midnight-spanning sleep, we want to show it as a continuous segment
    // that appears wider and more centered. Start it from a position that makes it centered
    if (spansMidnight) {
      // Calculate the center point of the sleep period
      const sleepCenter = (startMinutesNormalized + (endMinutes % totalMinutes)) / 2;
      // Normalize center to 0-1440 range
      const normalizedCenter = sleepCenter % totalMinutes;
      // Center the segment on the bar (around 50%)
      const targetCenter = 50; // Center of the bar
      leftPercent = targetCenter - (widthPercent / 2);
      
      // Ensure it doesn't go below 0%
      if (leftPercent < 0) {
        leftPercent = 0;
      }
      
      // Calculate end position
      endPosition = Math.min(100, leftPercent + widthPercent);
      
      // If it goes past 100%, adjust
      if (endPosition > 100) {
        const overflow = endPosition - 100;
        leftPercent = Math.max(0, leftPercent - overflow / 2);
        endPosition = 100;
      }
    }
    
    return {
      left: Math.max(0, Math.min(100, leftPercent)),
      width: Math.max(widthPercent, 2), // Minimum 2% width for visibility
      endPosition: Math.max(0, Math.min(100, endPosition)), // End position for label
    };
  }, [sleepData.sleepStartTime, sleepData.sleepEndTime]);

  // Calculate progress ring rotation (0-360 degrees based on score 0-100)
  const progressRotation = useMemo(() => {
    return (final / 100) * 360 - 90; // Start from top (-90 degrees)
  }, [final]);

  const CardContent = () => (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Header with title and arrow */}
        <View style={styles.header}>
          <Text style={styles.title}>SLEEP</Text>
          {onPress && (
            <TouchableOpacity onPress={onPress} style={styles.arrowButton}>
              <Text style={styles.arrow}>→</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Circular Progress Ring with Score */}
        <View style={styles.scoreRingContainer}>
          {/* SVG Progress Ring */}
          <Svg width={180} height={180} style={styles.svgContainer}>
            {/* Background circle */}
            <Circle
              cx={centerX}
              cy={centerY}
              r={radius}
              stroke={HEALTH_COLORS.circular.background}
              strokeWidth={12}
              fill="none"
            />
            {/* Progress arc - white, showing percentage */}
            {progressPercentage > 0 && (
              <Circle
                cx={centerX}
                cy={centerY}
                r={radius}
                stroke="#FFFFFF"
                strokeWidth={12}
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${centerX} ${centerY})`}
              />
            )}
          </Svg>
          
          {/* Score content in center */}
          <View style={styles.scoreContent}>
            <Text style={[styles.scoreValue, { color: HEALTH_COLORS.text.primary }]}>
              {final.toFixed(0)}
            </Text>
            <Text style={styles.statusText}>{scoreStatus}</Text>
          </View>
        </View>

        {/* Time Range Bar */}
        <View style={styles.timeBarContainer}>
          <View style={styles.timeBar}>
            {/* Background bar (full width, gray) */}
            <View style={styles.timeBarBackground} />
            {/* Sleep period bar (blue, only between sleep times) */}
            <View 
              style={[
                styles.timeBarSegment, 
                { 
                  left: `${timeBarMetrics.left}%`,
                  width: `${timeBarMetrics.width}%`,
                }
              ]} 
            />
            {/* Start dot - positioned at start of blue segment, centered vertically on bar */}
            <View style={[styles.timeDot, { 
              left: `${timeBarMetrics.left}%`, 
              position: 'absolute', 
              top: -2,
              transform: [{ translateX: -4 }], // Center the dot horizontally
            }]} />
            {/* End dot - positioned at end of blue segment, centered vertically on bar */}
            <View style={[styles.timeDot, { 
              left: `${timeBarMetrics.endPosition}%`, 
              position: 'absolute', 
              top: -2,
              transform: [{ translateX: -4 }], // Center the dot horizontally
            }]} />
          </View>
          <View style={styles.timeLabelsContainer}>
            {/* Start time label - positioned at sleep start */}
            <View style={[styles.timeLabel, { left: `${timeBarMetrics.left}%` }]}>
              <Text style={styles.timeText}>{formatTime(sleepData.sleepStartTime)}</Text>
            </View>
            {/* End time label - positioned at sleep end */}
            <View style={[styles.timeLabel, { left: `${timeBarMetrics.endPosition}%` }]}>
              <Text style={styles.timeText}>{formatTime(sleepData.sleepEndTime)}</Text>
            </View>
          </View>
        </View>

        {/* Bottom Metrics */}
        <View style={styles.metricsRow}>
          {/* Sleep Duration */}
          <View style={styles.metricItem}>
            <View style={styles.iconWrapper}>
              <SFIcon 
                name="bed.double" 
                size={16} 
                color={HEALTH_COLORS.text.primary}
                weight="regular"
                baselineAlign={false}
              />
            </View>
            <Text style={styles.metricValue}>{formatDuration(sleepData.totalSleepMinutes)}</Text>
          </View>

          {/* Deep Sleep | REM Sleep */}
          <View style={styles.metricItem}>
            <View style={styles.sleepMetricsRow}>
              <View style={styles.sleepMetricBadge}>
                <Text style={styles.metricValue}>
                  {formatDuration(sleepData.deepSleepMinutes)} deep
                </Text>
              </View>
              <Text style={styles.metricDivider}>|</Text>
              <View style={styles.sleepMetricBadge}>
                <Text style={styles.metricValue}>
                  {formatDuration(sleepData.remSleepMinutes)} REM
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <TouchableOpacity onPress={onPress} style={styles.touchable} activeOpacity={0.6} disabled={!onPress}>
      <CardContent />
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 16,
    marginVertical: 8,
    overflow: 'hidden',
  },
  touchable: {
    borderRadius: 16,
  },
  content: {
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  arrowButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    fontSize: 20,
    color: HEALTH_COLORS.text.primary,
  },
  scoreRingContainer: {
    width: 180,
    height: 180,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    position: 'relative',
  },
  svgContainer: {
    position: 'absolute',
  },
  scoreContent: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  scoreValue: {
    fontSize: 48,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
  },
  timeBarContainer: {
    marginBottom: 20,
  },
  timeBar: {
    height: 4,
    borderRadius: 2,
    marginBottom: 20,
    position: 'relative',
    overflow: 'visible',
  },
  timeBarBackground: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 4,
    backgroundColor: HEALTH_COLORS.circular.background, // Gray background for non-sleep time
    borderRadius: 2,
  },
  timeBarSegment: {
    position: 'absolute',
    top: 0,
    height: 4,
    backgroundColor: '#0A84FF', // Blue for sleep period
    borderRadius: 2,
  },
  timeLabelsContainer: {
    position: 'relative',
    width: '100%',
    height: 30,
  },
  timeLabel: {
    alignItems: 'center',
    position: 'absolute',
    minWidth: 70,
    transform: [{ translateX: -35 }], // Center the label on its position
  },
  timeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: HEALTH_COLORS.text.primary,
  },
  timeText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrapper: {
    width: 16,
    height: 16,
    marginRight: 8, // Consistent spacing between icon and text
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sleepMetricBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricDivider: {
    fontSize: 15,
    color: HEALTH_COLORS.text.secondary,
    marginHorizontal: 4,
  },
  metricIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
  },
});

export default SleepScoreCard;
