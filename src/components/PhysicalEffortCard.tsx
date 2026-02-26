import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import { 
  PhysicalEffortData,
  PhysicalEffortPace,
  ACTIVITY_BAND_CONFIG,
} from '../types/physicalEffort';

interface PhysicalEffortCardProps {
  data: PhysicalEffortData | null;
  onPress?: () => void;
  locked?: boolean;
  pace?: PhysicalEffortPace;
}

const PhysicalEffortCard: React.FC<PhysicalEffortCardProps> = memo(({
  data,
  onPress,
  locked = false,
  pace,
}) => {
  if (locked || !data) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Physical Effort</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>Building baseline</Text>
          <Text style={styles.lockedSubtext}>Needs several days of activity</Text>
        </View>
      </View>
    );
  }
  
  const RING_SIZE = 180;
  const STROKE_WIDTH = 12;
  const radius = (RING_SIZE - STROKE_WIDTH) / 2;
  const centerX = RING_SIZE / 2;
  const centerY = RING_SIZE / 2;
  const circumference = 2 * Math.PI * radius;

  const progressValue = useMemo(() => {
    if (pace) return Math.min(pace.timeNormalizedPct, 200);
    if (!data || data.todayPctOfBaseline === 0) return 0;
    return Math.min(data.todayPctOfBaseline, 200);
  }, [data, pace]);

  const strokeDashoffset = useMemo(() => {
    const displayPct = (progressValue / 200) * 100;
    return circumference - (displayPct / 100) * circumference;
  }, [progressValue, circumference]);

  const bandConfig = useMemo(() => {
    if (!data) return ACTIVITY_BAND_CONFIG.moderate;
    return ACTIVITY_BAND_CONFIG[data.band];
  }, [data]);

  const statusText = useMemo(() => {
    if (!data) return 'No data';
    switch (data.status) {
      case 'building_baseline':
        return `Building baseline (Day ${data.dataDays} of 7)`;
      case 'baseline_stabilizing':
        return 'Baseline stabilizing';
      case 'active':
        return 'So far today';
      default:
        return 'Calculating...';
    }
  }, [data]);

  const CardContent = () => (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>PHYSICAL EFFORT</Text>
        </View>

        <View style={styles.scoreRingContainer}>
          <Svg width={RING_SIZE} height={RING_SIZE} style={styles.svgContainer}>
            <Circle
              cx={centerX}
              cy={centerY}
              r={radius}
              stroke={HEALTH_COLORS.circular.background}
              strokeWidth={STROKE_WIDTH}
              fill="none"
            />
            {progressValue > 0 && (
              <Circle
                cx={centerX}
                cy={centerY}
                r={radius}
                stroke="#FFFFFF"
                strokeWidth={STROKE_WIDTH}
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${centerX} ${centerY})`}
              />
            )}
          </Svg>

          <View style={styles.ringCenter}>
            {pace ? (
              <>
                <View style={styles.valueRow}>
                  <Text style={styles.valueText}>{pace.timeNormalizedPct}</Text>
                  <Text style={styles.valueUnit}>%</Text>
                </View>
                <Text style={styles.ringSubtitle}>of usual pace</Text>
              </>
            ) : (
              <View style={styles.valueRow}>
                <Text style={styles.valueText}>
                  {data ? Math.round(data.todayValue) : '--'}
                </Text>
                <Text style={styles.valueUnit}>cal</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.statusChip}>
          <Text style={styles.statusChipText}>
            {pace
              ? `${bandConfig.label}  ·  ${Math.round(Number.isFinite(data.todayValue) ? data.todayValue : 0)} cal`
              : bandConfig.label
            }
          </Text>
        </View>

        {!pace && <Text style={styles.statusText}>{statusText}</Text>}

        {!pace && data && data.status === 'active' && data.todayPctOfBaseline > 0 && (
          <Text style={styles.pctText}>{data.todayPctOfBaseline}% of your usual</Text>
        )}
        {pace?.projectedCal != null && (
          <Text style={styles.pctText}>
            {`On pace for ~${pace.projectedCal} cal${pace.projectedCal > pace.baseline * 1.15 ? ' ↑' : ''}${pace.hoursRemaining > 0 ? `  ·  ${pace.hoursRemaining}h left` : ''}`}
          </Text>
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.7} onPress={onPress}>
        <CardContent />
      </TouchableOpacity>
    );
  }

  return <CardContent />;
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    ...CARD_BORDER,
  },
  content: {
    alignItems: 'center',
  },
  header: {
    marginBottom: 16,
    width: '100%',
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    letterSpacing: 1,
  },
  scoreRingContainer: {
    width: 180,
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    marginBottom: 24,
  },
  svgContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  ringCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueText: {
    fontSize: 48,
    fontWeight: '400',
    color: HEALTH_COLORS.text.primary,
    lineHeight: 56,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  valueUnit: {
    fontSize: 16,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.5)',
    marginLeft: 2,
  },
  ringSubtitle: {
    fontSize: 13,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.5)',
    marginTop: 4,
    textAlign: 'center',
  },
  statusChip: {
    backgroundColor: '#0A84FF',
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignSelf: 'center',
    marginBottom: 8,
  },
  statusChipText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  statusText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    marginTop: 12,
    textAlign: 'center',
  },
  pctText: {
    fontSize: 13,
    color: HEALTH_COLORS.text.muted,
    marginTop: 4,
    textAlign: 'center',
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

export default PhysicalEffortCard;
