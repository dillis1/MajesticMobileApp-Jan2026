import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MetricCardProps } from '../../types/health';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import CircularMetric from './CircularMetric';
import SFIcon, { SFIconName } from '../ui/SFIcon';

const MetricCard: React.FC<MetricCardProps> = memo(({ 
  title, 
  value, 
  unit, 
  icon, 
  type = 'card',
  color = 'primary',
  progress = 0 
}) => {
  if (type === 'circular') {
    return (
      <CircularMetric
        title={title}
        value={value}
        unit={unit}
        icon={icon}
        progress={progress}
        color={color}
      />
    );
  }

  const renderIcon = () => {
    if (typeof icon === 'string' && icon.length === 1) {
      // Legacy emoji support
      return <Text style={styles.metricIcon}>{icon}</Text>;
    }
    // SF Symbol support - monochrome, max 24pt, regular weight, functional not decorative
    return (
      <SFIcon 
        name={icon as SFIconName} 
        size={24} 
        color={HEALTH_COLORS.text.primary}
        weight="regular"
        baselineAlign={true}
      />
    );
  };

  return (
    <View style={styles.metricCard}>
      {renderIcon()}
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricUnit}>{unit}</Text>
      <Text style={styles.metricTitle}>{title}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  metricCard: {
    width: '45%',
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 20,
    padding: 20,
    margin: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  metricIcon: {
    fontSize: 28,
    marginBottom: 12,
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  metricUnit: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 6,
    fontWeight: '500',
  },
  metricTitle: {
    fontSize: 13,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    fontWeight: '500',
  },
});

export default MetricCard;
