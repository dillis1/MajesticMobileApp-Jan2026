import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import CircularMetric from './CircularMetric';

interface MainMetricsProps {
  recovery: number;
  strain: number;
  sleep: number;
  readiness: number;
}

const MainMetrics: React.FC<MainMetricsProps> = ({ recovery, strain, sleep, readiness }) => {
  const getRecoveryColor = (value: number) => {
    if (value >= 70) return HEALTH_COLORS.recovery.high;
    if (value >= 40) return HEALTH_COLORS.recovery.medium;
    return HEALTH_COLORS.recovery.low;
  };

  const getStrainColor = (value: number) => {
    if (value >= 15) return HEALTH_COLORS.strain.high;
    if (value >= 8) return HEALTH_COLORS.strain.medium;
    return HEALTH_COLORS.strain.low;
  };

  const getRecoveryStatus = (value: number) => {
    if (value >= 70) return 'Optimal';
    if (value >= 40) return 'Moderate';
    return 'Low';
  };

  const getStrainStatus = (value: number) => {
    if (value >= 15) return 'High';
    if (value >= 8) return 'Moderate';
    return 'Low';
  };

  const getReadinessColor = (value: number) => {
    if (value >= 80) return HEALTH_COLORS.readiness.high;
    if (value >= 60) return HEALTH_COLORS.readiness.medium;
    if (value >= 40) return HEALTH_COLORS.readiness.low;
    return HEALTH_COLORS.readiness.poor;
  };

  const getReadinessStatus = (value: number) => {
    if (value >= 80) return 'Excellent';
    if (value >= 60) return 'Good';
    if (value >= 40) return 'Fair';
    return 'Poor';
  };

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Today's Metrics</Text>
      
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={styles.scrollView}
      >
        <View style={styles.metricContainer}>
          <CircularMetric
            title="Readiness"
            value={readiness.toString()}
            unit="%"
            icon="🎯"
            progress={readiness}
            color="readiness"
            size={160}
          />
          <Text style={[styles.statusText, { color: getReadinessColor(readiness) }]}>
            {getReadinessStatus(readiness)}
          </Text>
        </View>

        <View style={styles.metricContainer}>
          <CircularMetric
            title="Recovery"
            value={recovery.toString()}
            unit="%"
            icon="🔄"
            progress={recovery}
            color="recovery"
            size={160}
          />
          <Text style={[styles.statusText, { color: getRecoveryColor(recovery) }]}>
            {getRecoveryStatus(recovery)}
          </Text>
        </View>

        <View style={styles.metricContainer}>
          <CircularMetric
            title="Strain"
            value={strain.toString()}
            unit="/21"
            icon="⚡"
            progress={(strain / 21) * 100}
            color="strain"
            size={160}
          />
          <Text style={[styles.statusText, { color: getStrainColor(strain) }]}>
            {getStrainStatus(strain)}
          </Text>
        </View>

        <View style={styles.metricContainer}>
          <CircularMetric
            title="Sleep"
            value={sleep.toFixed(1)}
            unit="hrs"
            icon="😴"
            progress={Math.min((sleep / 8) * 100, 100)}
            color="sleep"
            size={160}
          />
          <Text style={[styles.statusText, { color: HEALTH_COLORS.sleep }]}>
            {sleep >= 7 ? 'Good' : sleep >= 6 ? 'Fair' : 'Poor'}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 24,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  scrollView: {
    height: 200,
  },
  scrollContent: {
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  metricContainer: {
    alignItems: 'center',
    marginHorizontal: 20,
    minWidth: 160,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});

export default MainMetrics;
