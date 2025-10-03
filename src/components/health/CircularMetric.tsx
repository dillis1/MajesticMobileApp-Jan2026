import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface CircularMetricProps {
  title: string;
  value: string;
  unit: string;
  icon: string;
  progress: number; // 0-100
  color: string;
  size?: number;
}

const CircularMetric: React.FC<CircularMetricProps> = ({
  title,
  value,
  unit,
  icon,
  progress,
  color,
  size = 120,
}) => {
  const getStatusColor = (progress: number, colorType: string) => {
    if (colorType === 'recovery') {
      if (progress >= 70) return HEALTH_COLORS.recovery.high;
      if (progress >= 40) return HEALTH_COLORS.recovery.medium;
      return HEALTH_COLORS.recovery.low;
    }
    if (colorType === 'strain') {
      if (progress >= 70) return HEALTH_COLORS.strain.high;
      if (progress >= 40) return HEALTH_COLORS.strain.medium;
      return HEALTH_COLORS.strain.low;
    }
    if (colorType === 'readiness') {
      if (progress >= 80) return HEALTH_COLORS.readiness.high;
      if (progress >= 60) return HEALTH_COLORS.readiness.medium;
      if (progress >= 40) return HEALTH_COLORS.readiness.low;
      return HEALTH_COLORS.readiness.poor;
    }
    if (colorType === 'stress') {
      if (progress >= 75) return HEALTH_COLORS.stress.stressed;
      if (progress >= 50) return HEALTH_COLORS.stress.engaged;
      if (progress >= 25) return HEALTH_COLORS.stress.calm;
      return HEALTH_COLORS.stress.recovered;
    }
    return HEALTH_COLORS.sleep;
  };

  const statusColor = getStatusColor(progress, color);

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
        <Text style={styles.icon}>{icon}</Text>
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.unit}>{unit}</Text>
        <Text style={styles.title}>{title}</Text>
      </View>
    </View>
  );
};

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
