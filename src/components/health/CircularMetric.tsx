import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import SFIcon, { SFIconName } from '../ui/SFIcon';

interface CircularMetricProps {
  title: string;
  value: string;
  unit: string;
  icon: SFIconName | string; // Support both SFIconName and legacy string icons
  progress: number; // 0-100
  color: string;
  size?: number;
}

const CircularMetric: React.FC<CircularMetricProps> = memo(({
  title,
  value,
  unit,
  icon,
  progress,
  color,
  size = 120,
}) => {
  const statusColor = useMemo(() => {
    if (color === 'recovery') {
      if (progress >= 70) return HEALTH_COLORS.recovery.high;
      if (progress >= 40) return HEALTH_COLORS.recovery.medium;
      return HEALTH_COLORS.recovery.low;
    }
    if (color === 'strain') {
      if (progress >= 70) return HEALTH_COLORS.strain.high;
      if (progress >= 40) return HEALTH_COLORS.strain.medium;
      return HEALTH_COLORS.strain.low;
    }
    if (color === 'readiness') {
      if (progress >= 80) return HEALTH_COLORS.readiness.high;
      if (progress >= 60) return HEALTH_COLORS.readiness.medium;
      if (progress >= 40) return HEALTH_COLORS.readiness.low;
      return HEALTH_COLORS.readiness.poor;
    }
    if (color === 'stress') {
      if (progress >= 75) return HEALTH_COLORS.stress.stressed;
      if (progress >= 50) return HEALTH_COLORS.stress.engaged;
      if (progress >= 25) return HEALTH_COLORS.stress.calm;
      return HEALTH_COLORS.stress.recovered;
    }
    if (color === 'training') {
      // Training load color based on ratio (progress is ratio * 50, capped at 100)
      const ratio = progress / 50;
      if (ratio < 0.7) return HEALTH_COLORS.readiness.poor; // Under-training
      if (ratio <= 1.3) return HEALTH_COLORS.readiness.high; // Optimal
      if (ratio <= 1.5) return HEALTH_COLORS.readiness.medium; // Overreaching
      return HEALTH_COLORS.readiness.poor; // Overtraining
    }
    if (color === 'stability') {
      if (progress >= 80) return HEALTH_COLORS.stability.stable;
      if (progress >= 60) return HEALTH_COLORS.stability.watchlist;
      return HEALTH_COLORS.stability.variable;
    }
    if (color === 'fitness') {
      if (progress >= 80) return HEALTH_COLORS.fitness.excellent;
      if (progress >= 60) return HEALTH_COLORS.fitness.good;
      if (progress >= 40) return HEALTH_COLORS.fitness.fair;
      return HEALTH_COLORS.fitness.low;
    }
    if (color === 'majesticAge') {
      // For Majestic Age, we'll use a neutral color since the actual color
      // will be determined by the age difference in the parent component
      return HEALTH_COLORS.majesticAge.same;
    }
    return HEALTH_COLORS.sleep;
  }, [progress, color]);

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {/* Background circle */}
      <View style={[styles.circleBackground, { width: size, height: size }]} />
      
      {/* Progress indicator - simple colored border */}
      <View style={[styles.progressIndicator, { 
        width: size - 16, 
        height: size - 16,
        borderColor: statusColor,
        borderWidth: progress > 0 ? 4 : 0,
      }]} />
      
      {/* Content overlay */}
      <View style={styles.content}>
        {typeof icon === 'string' && icon.length === 1 ? (
          // Legacy emoji support
          <Text style={styles.icon}>{icon}</Text>
        ) : (
          // SF Symbol support - monochrome, max 24pt, regular weight, aligned with baseline
          <SFIcon 
            name={icon as SFIconName} 
            size={Math.min(size * 0.15, 24)} 
            color={HEALTH_COLORS.text.primary}
            weight="regular"
            baselineAlign={true}
          />
        )}
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.unit}>{unit}</Text>
        <Text style={styles.title}>{title}</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  circleBackground: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 8,
    borderColor: HEALTH_COLORS.circular.background,
  },
  progressIndicator: {
    position: 'absolute',
    borderRadius: 999,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  icon: {
    fontSize: 20,
    marginBottom: 4,
  },
  value: {
    fontSize: 24,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 2,
  },
  unit: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  title: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
});

export default CircularMetric;
