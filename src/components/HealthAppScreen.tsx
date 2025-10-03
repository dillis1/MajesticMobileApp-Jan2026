import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { useHealthData } from '../hooks';

interface HealthAppScreenProps {
  onClose: () => void;
}

interface MetricRowProps {
  label: string;
  value: string | number;
  unit: string;
  isAvailable: boolean;
}

const MetricRow: React.FC<MetricRowProps> = ({ label, value, unit, isAvailable }) => (
  <View style={styles.metricRow}>
    <Text style={styles.metricLabel}>{label}</Text>
    <Text style={[styles.metricValue, !isAvailable && styles.unavailableMetric]}>
      {isAvailable ? `${value} ${unit}` : 'N/A'}
    </Text>
  </View>
);

const HealthAppScreen: React.FC<HealthAppScreenProps> = ({ onClose }) => {
  const { metrics, loading, error } = useHealthData();

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Health App</Text>
        </View>
        <View style={styles.content}>
          <Text style={styles.loadingText}>Loading health data...</Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Health App</Text>
        </View>
        <View style={styles.content}>
          <Text style={styles.errorText}>Error loading health data: {error}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Health App</Text>
      </View>
      
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>Health Metrics</Text>
        
        {/* Basic Metrics */}
        <View style={styles.metricsSection}>
          <Text style={styles.subsectionTitle}>Activity</Text>
          <MetricRow 
            label="Steps" 
            value={metrics?.steps || 0} 
            unit="steps" 
            isAvailable={!!metrics?.steps && metrics.steps > 0} 
          />
          <MetricRow 
            label="Distance" 
            value={metrics?.distance ? (metrics.distance / 1000).toFixed(2) : 0} 
            unit="km" 
            isAvailable={!!metrics?.distance && metrics.distance > 0} 
          />
          <MetricRow 
            label="Active Calories" 
            value={metrics?.calories || 0} 
            unit="kcal" 
            isAvailable={!!metrics?.calories && metrics.calories > 0} 
          />
        </View>

        {/* Vital Signs */}
        <View style={styles.metricsSection}>
          <Text style={styles.subsectionTitle}>Vital Signs</Text>
          <MetricRow 
            label="Heart Rate" 
            value={metrics?.heartRate || 0} 
            unit="bpm" 
            isAvailable={!!metrics?.heartRate && metrics.heartRate > 0} 
          />
          <MetricRow 
            label="Heart Rate Variability" 
            value={metrics?.heartRateVariability ? metrics.heartRateVariability.toFixed(1) : 0} 
            unit="ms" 
            isAvailable={!!metrics?.heartRateVariability && metrics.heartRateVariability > 0} 
          />
          <MetricRow 
            label="Body Temperature" 
            value={metrics?.bodyTemperature ? metrics.bodyTemperature.toFixed(1) : 0} 
            unit="°C" 
            isAvailable={!!metrics?.bodyTemperature && metrics.bodyTemperature > 0} 
          />
        </View>

        {/* Sleep & Recovery */}
        <View style={styles.metricsSection}>
          <Text style={styles.subsectionTitle}>Sleep & Recovery</Text>
          <MetricRow 
            label="Sleep Duration" 
            value={metrics?.sleepDuration ? metrics.sleepDuration.toFixed(1) : 0} 
            unit="hours" 
            isAvailable={!!metrics?.sleepDuration && metrics.sleepDuration > 0} 
          />
          <MetricRow 
            label="Sleep Debt" 
            value={metrics?.sleepDebt ? metrics.sleepDebt.toFixed(1) : 0} 
            unit="hours" 
            isAvailable={!!metrics?.sleepDebt && metrics.sleepDebt > 0} 
          />
          <MetricRow 
            label="Resting Heart Rate" 
            value={metrics?.restingHeartRate || 0} 
            unit="bpm" 
            isAvailable={!!metrics?.restingHeartRate && metrics.restingHeartRate > 0} 
          />
        </View>

        {/* Sleep Analysis - Detailed Sleep Stages */}
        <View style={styles.metricsSection}>
          <Text style={styles.subsectionTitle}>Sleep Analysis (HealthKit)</Text>
          <MetricRow 
            label="Core Sleep" 
            value={metrics?.coreSleep ? metrics.coreSleep.toFixed(1) : 0} 
            unit="hours" 
            isAvailable={!!metrics?.coreSleep && metrics.coreSleep > 0} 
          />
          <MetricRow 
            label="Deep Sleep" 
            value={metrics?.deepSleep ? metrics.deepSleep.toFixed(1) : 0} 
            unit="hours" 
            isAvailable={!!metrics?.deepSleep && metrics.deepSleep > 0} 
          />
          <MetricRow 
            label="REM Sleep" 
            value={metrics?.remSleep ? metrics.remSleep.toFixed(1) : 0} 
            unit="hours" 
            isAvailable={!!metrics?.remSleep && metrics.remSleep > 0} 
          />
          <MetricRow 
            label="Awake Time" 
            value={metrics?.awakeTime ? metrics.awakeTime.toFixed(1) : 0} 
            unit="hours" 
            isAvailable={!!metrics?.awakeTime && metrics.awakeTime > 0} 
          />
          <MetricRow 
            label="Time in Bed" 
            value={metrics?.timeInBed ? metrics.timeInBed.toFixed(1) : 0} 
            unit="hours" 
            isAvailable={!!metrics?.timeInBed && metrics.timeInBed > 0} 
          />
          <MetricRow 
            label="Sleep Efficiency" 
            value={metrics?.sleepEfficiency ? metrics.sleepEfficiency.toFixed(1) : 0} 
            unit="%" 
            isAvailable={!!metrics?.sleepEfficiency && metrics.sleepEfficiency > 0} 
          />
        </View>

        {/* Sleep Quality Metrics */}
        <View style={styles.metricsSection}>
          <Text style={styles.subsectionTitle}>Sleep Quality</Text>
          <MetricRow 
            label="Sleep Start Time" 
            value={metrics?.sleepStartTime || 'N/A'} 
            unit="" 
            isAvailable={!!metrics?.sleepStartTime} 
          />
          <MetricRow 
            label="Sleep End Time" 
            value={metrics?.sleepEndTime || 'N/A'} 
            unit="" 
            isAvailable={!!metrics?.sleepEndTime} 
          />
          <MetricRow 
            label="Awakenings" 
            value={metrics?.awakenings || 0} 
            unit="count" 
            isAvailable={!!metrics?.awakenings && metrics.awakenings > 0} 
          />
        </View>

        {/* Advanced Sleep Sensors (Device-Dependent) */}
        <View style={styles.metricsSection}>
          <Text style={styles.subsectionTitle}>Advanced Sleep Sensors</Text>
          <Text style={styles.deviceNote}>* Requires Apple Watch Series 6+ for SpO₂, Series 8+ for temperature/respiration</Text>
          <MetricRow 
            label="Blood Oxygen (SpO₂)" 
            value={metrics?.bloodOxygen ? metrics.bloodOxygen.toFixed(1) : 0} 
            unit="%" 
            isAvailable={!!metrics?.bloodOxygen && metrics.bloodOxygen > 0} 
          />
          <MetricRow 
            label="Wrist Temperature" 
            value={metrics?.wristTemperature ? metrics.wristTemperature.toFixed(1) : 0} 
            unit="°C" 
            isAvailable={!!metrics?.wristTemperature && metrics.wristTemperature > 0} 
          />
          <MetricRow 
            label="Respiration Rate" 
            value={metrics?.respirationRate ? metrics.respirationRate.toFixed(0) : 0} 
            unit="bpm" 
            isAvailable={!!metrics?.respirationRate && metrics.respirationRate > 0} 
          />
        </View>

        {/* Activity Load */}
        <View style={styles.metricsSection}>
          <Text style={styles.subsectionTitle}>Activity Load</Text>
          <MetricRow 
            label="Activity Load" 
            value={metrics?.activityLoad || 0} 
            unit="MET-min" 
            isAvailable={!!metrics?.activityLoad && metrics.activityLoad > 0} 
          />
        </View>

        {/* Body Measurements */}
        <View style={styles.metricsSection}>
          <Text style={styles.subsectionTitle}>Body Measurements</Text>
          <MetricRow 
            label="Weight" 
            value={metrics?.weight ? metrics.weight.toFixed(1) : 0} 
            unit="lbs" 
            isAvailable={!!metrics?.weight && metrics.weight > 0} 
          />
          <MetricRow 
            label="Height" 
            value={metrics?.height ? metrics.height.toFixed(1) : 0} 
            unit="inches" 
            isAvailable={!!metrics?.height && metrics.height > 0} 
          />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: HEALTH_COLORS.background,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  closeButtonText: {
    fontSize: 18,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '600',
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    letterSpacing: -0.5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  loadingText: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    marginTop: 40,
  },
  errorText: {
    fontSize: 16,
    color: '#FF6B6B',
    textAlign: 'center',
    marginTop: 40,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 24,
  },
  metricsSection: {
    marginBottom: 32,
  },
  subsectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
    paddingLeft: 4,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 8,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  metricLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    flex: 1,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
  },
  unavailableMetric: {
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  deviceNote: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
});

export default HealthAppScreen;
