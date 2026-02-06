import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import { HealthMetrics, SleepScoreComponents } from '../types/health';
import SFIcon from './ui/SFIcon';

type SleepCardSource = 'real' | 'missing';

interface SleepCardData {
  deepSleepMinutes: number;
  remSleepMinutes: number;
  totalSleepMinutes: number;
  sleepStartTime: string;
  sleepEndTime: string;
  sleepStartDate: string;
  sleepEndDate: string;
  sleepStages: any[];
  source: SleepCardSource;
}

interface SleepScoreCardProps {
  sleepScoreComponents: SleepScoreComponents | null;
  isRealData?: boolean;
  sleepMetrics?: Pick<
    HealthMetrics,
    | 'sleepDuration'
    | 'deepSleep'
    | 'remSleep'
    | 'coreSleep'
    | 'sleepStartTime'
    | 'sleepEndTime'
    | 'sleepStartDate'
    | 'sleepEndDate'
    | 'sleepStages'
  > | null;
  onPress?: () => void;
  locked?: boolean;
}

const SleepScoreCard: React.FC<SleepScoreCardProps> = memo(({
  sleepScoreComponents,
  isRealData = false,
  sleepMetrics = null,
  onPress,
  locked = false,
}) => {
  // Locked state - show placeholder
  if (locked || !sleepScoreComponents) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Sleep</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>No sleep data yet</Text>
          <Text style={styles.lockedSubtext}>Wear Apple Watch overnight</Text>
        </View>
      </View>
    );
  }
  
  const { final } = sleepScoreComponents;

  // Convert hours to minutes safely
  const hoursToMinutes = (hours?: number | null) =>
    typeof hours === 'number' && !Number.isNaN(hours) ? Math.max(0, Math.round(hours * 60)) : null;

  // Get sleep data for display (real data when available, otherwise zeros)
  const sleepData = useMemo<SleepCardData>(() => {
    const fallback: SleepCardData = {
      deepSleepMinutes: 0,
      remSleepMinutes: 0,
      totalSleepMinutes: 0,
      sleepStartTime: 'N/A',
      sleepEndTime: 'N/A',
      sleepStartDate: 'N/A',
      sleepEndDate: 'N/A',
      sleepStages: [],
      source: 'missing',
    };

    if (!sleepMetrics) {
      return fallback;
    }

    const deepSleepMinutes = hoursToMinutes(sleepMetrics.deepSleep) ?? 0;
    const remSleepMinutes = hoursToMinutes(sleepMetrics.remSleep) ?? 0;
    const totalSleepMinutes = hoursToMinutes(sleepMetrics.sleepDuration) ?? 0;
    const sleepStartTime = sleepMetrics.sleepStartTime ?? 'N/A';
    const sleepEndTime = sleepMetrics.sleepEndTime ?? 'N/A';
    const hasRealDuration = totalSleepMinutes > 0;

    return {
      deepSleepMinutes,
      remSleepMinutes,
      totalSleepMinutes,
      sleepStartTime,
      sleepEndTime,
      sleepStartDate: sleepMetrics.sleepStartDate ?? 'N/A',
      sleepEndDate: sleepMetrics.sleepEndDate ?? 'N/A',
      sleepStages: sleepMetrics.sleepStages ?? [],
      source: hasRealDuration && isRealData ? 'real' : 'missing',
    };
  }, [sleepMetrics, isRealData]);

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
      const ampm = hour >= 12 ? 'pm' : 'am';
      const hour12 = hour % 12 || 12;
      return `${hour12}:${minutes} ${ampm}`;
    } catch {
      return timeString;
    }
  };

  const isValidTimeString = (timeString: string) => {
    if (!timeString || timeString === 'N/A') return false;
    const parts = timeString.split(':');
    if (parts.length < 2) return false;
    return !Number.isNaN(Number(parts[0])) && !Number.isNaN(Number(parts[1]));
  };

  // Convert time string (HH:MM) to minutes from midnight
  const timeToMinutes = (timeString: string): number => {
    if (!isValidTimeString(timeString)) {
      return 0;
    }
    const [hours, minutes] = timeString.split(':');
    return parseInt(hours, 10) * 60 + parseInt(minutes, 10);
  };

  const hasSleepSchedule =
    sleepData.totalSleepMinutes > 0 &&
    isValidTimeString(sleepData.sleepStartTime) &&
    isValidTimeString(sleepData.sleepEndTime);

  // Determine if a sleep stage value represents actual sleep (not awake/inbed)
  const isAsleepStage = (value: string | number): boolean => {
    // Numeric values: 1 = INBED, 2 = AWAKE, 3+ = asleep
    // Handle both pure numbers and numeric strings (including padded like "03")
    const numValue = typeof value === 'number' ? value : Number(value);
    if (Number.isFinite(numValue) && /^\d+$/.test(String(value).trim())) {
      return numValue >= 3;
    }
    // String values for asleep stages
    const ASLEEP_STRINGS = ['ASLEEP', 'CORE', 'DEEP', 'REM'];
    return ASLEEP_STRINGS.includes(String(value).toUpperCase());
  };

  // Calculate time bar segments based on sleep session and stages
  const timeBarMetrics = useMemo(() => {
    // Require valid ISO dates for accurate calculation
    const sessionStart = sleepData.sleepStartDate && sleepData.sleepStartDate !== 'N/A'
      ? new Date(sleepData.sleepStartDate).getTime()
      : null;
    const sessionEnd = sleepData.sleepEndDate && sleepData.sleepEndDate !== 'N/A'
      ? new Date(sleepData.sleepEndDate).getTime()
      : null;

    // If we don't have valid session dates, fall back to hasSleepSchedule check
    if (!sessionStart || !sessionEnd || !Number.isFinite(sessionStart) || !Number.isFinite(sessionEnd)) {
      if (!hasSleepSchedule) {
        return null;
      }
      // Fallback: show a single full-width segment
      return {
        segments: [{ left: 0, width: 100 }],
        startLabel: sleepData.sleepStartTime,
        endLabel: sleepData.sleepEndTime,
      };
    }

    const sessionDurationMs = sessionEnd - sessionStart;
    if (sessionDurationMs <= 0) {
      return null;
    }

    const samples = sleepData.sleepStages || [];

    // If no samples, show full bar as one segment
    if (samples.length === 0) {
      return {
        segments: [{ left: 0, width: 100 }],
        startLabel: sleepData.sleepStartTime,
        endLabel: sleepData.sleepEndTime,
      };
    }

    // Build segments from asleep samples
    const segments: { left: number; width: number }[] = [];

    for (const sample of samples) {
      const stageValue = sample.value ?? sample.stage;
      if (!isAsleepStage(stageValue)) {
        continue; // Skip AWAKE/INBED samples
      }

      const sampleStart = new Date(sample.startDate).getTime();
      const sampleEnd = new Date(sample.endDate).getTime();

      // Clamp to session bounds
      const clampedStart = Math.max(sampleStart, sessionStart);
      const clampedEnd = Math.min(sampleEnd, sessionEnd);

      if (clampedEnd <= clampedStart) {
        continue;
      }

      const leftPct = ((clampedStart - sessionStart) / sessionDurationMs) * 100;
      const widthPct = ((clampedEnd - clampedStart) / sessionDurationMs) * 100;

      segments.push({ left: leftPct, width: widthPct });
    }

    // If no asleep segments found, show full bar as fallback
    if (segments.length === 0) {
      return {
        segments: [{ left: 0, width: 100 }],
        startLabel: sleepData.sleepStartTime,
        endLabel: sleepData.sleepEndTime,
      };
    }

    return {
      segments,
      startLabel: sleepData.sleepStartTime,
      endLabel: sleepData.sleepEndTime,
    };
  }, [hasSleepSchedule, sleepData.sleepStartDate, sleepData.sleepEndDate, sleepData.sleepStages, sleepData.sleepStartTime, sleepData.sleepEndTime]);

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
          </View>
        </View>

        {/* Status chip below ring */}
        <View style={styles.statusChip}>
          <Text style={styles.statusChipText}>{scoreStatus}</Text>
        </View>

        {/* Time Range Bar */}
        <View style={styles.timeBarContainer}>
          {hasSleepSchedule && timeBarMetrics ? (
            <>
              <View style={styles.timeBar}>
                <View style={styles.timeBarBackground} />
                {/* Render each asleep segment */}
                {timeBarMetrics.segments.map((seg, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.timeBarSegment,
                      {
                        left: `${seg.left}%`,
                        width: `${seg.width}%`,
                      },
                    ]}
                  />
                ))}
                {/* Start dot at left edge (0%) */}
                <View
                  style={[
                    styles.timeDot,
                    {
                      left: '0%',
                      position: 'absolute',
                      top: -2,
                      transform: [{ translateX: -4 }],
                    },
                  ]}
                />
                {/* End dot at right edge (100%) */}
                <View
                  style={[
                    styles.timeDot,
                    {
                      left: '100%',
                      position: 'absolute',
                      top: -2,
                      transform: [{ translateX: -4 }],
                    },
                  ]}
                />
              </View>
              <View style={styles.timeLabelsContainer}>
                {/* Start label at left edge */}
                <Text style={styles.timeText}>{formatTime(timeBarMetrics.startLabel)}</Text>
                {/* End label at right edge */}
                <Text style={styles.timeText}>{formatTime(timeBarMetrics.endLabel)}</Text>
              </View>
            </>
          ) : (
            <Text style={styles.noSleepDataText}>No sleep session recorded</Text>
          )}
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
    ...CARD_BORDER,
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
    fontWeight: '400',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  statusChip: {
    backgroundColor: '#0A84FF',
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignSelf: 'center',
    marginBottom: 16,
  },
  statusChipText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '500',
  },
  timeBarContainer: {
    marginBottom: 20,
  },
  noSleepDataText: {
    fontSize: 12,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    paddingVertical: 12,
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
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
  lockedState: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  lockIcon: {
    fontSize: 32,
    marginBottom: 12,
    opacity: 0.5,
  },
  lockedTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
    textAlign: 'center',
  },
  lockedSubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
});

export default SleepScoreCard;
