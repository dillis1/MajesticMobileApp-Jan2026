import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
} from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { SleepScoreComponents } from '../types/health';
import { SleepScoreService } from '../services/SleepScoreService';

interface SleepScoreDetailsScreenProps {
  sleepScoreComponents: SleepScoreComponents;
  visible: boolean;
  onClose: () => void;
}

const { width } = Dimensions.get('window');

const SleepScoreDetailsScreen: React.FC<SleepScoreDetailsScreenProps> = ({
  sleepScoreComponents,
  visible,
  onClose,
}) => {
  const { final: sleepScore } = sleepScoreComponents;
  
  // Generate sample data for display (same data used in calculation)
  const sampleData = SleepScoreService.generateSampleSleepData();

  // Get sleep quality color and status
  const getSleepQualityColor = (score: number): string => {
    if (score >= 80) return '#00FF88'; // Excellent
    if (score >= 60) return '#00D4FF'; // Good
    if (score >= 40) return '#FFB800'; // Fair
    return '#FF3B30'; // Poor
  };

  const getSleepQualityStatus = (score: number): string => {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    if (score >= 40) return 'Fair';
    return 'Poor';
  };

  // Format values for display
  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  // Get component color for calculations
  const getComponentColor = (value: number): string => {
    if (value >= 75) return '#00FF88';
    if (value >= 50) return '#00D4FF';
    if (value >= 25) return '#FFB800';
    return '#FF3B30';
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Sleep Score Details</Text>
          <View style={styles.placeholder} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{sleepScore}</Text>
              <Text style={styles.scoreUnit}>/100</Text>
            </View>
            <Text style={[styles.scoreStatus, { color: getSleepQualityColor(sleepScore) }]}>
              {getSleepQualityStatus(sleepScore)}
            </Text>
            <View style={styles.sampleDataBadge}>
              <Text style={styles.sampleDataText}>SAMPLE DATA</Text>
            </View>
          </View>

          {/* Input Data */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Input Data</Text>
            <View style={styles.dataGrid}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Total Sleep</Text>
                <Text style={styles.dataValue}>{formatTime(sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM)}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Core Sleep</Text>
                <Text style={styles.dataValue}>{formatTime(sampleData.stages.asleepCore)}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Deep Sleep</Text>
                <Text style={styles.dataValue}>{formatTime(sampleData.stages.asleepDeep)}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>REM Sleep</Text>
                <Text style={styles.dataValue}>{formatTime(sampleData.stages.asleepREM)}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Awakenings</Text>
                <Text style={styles.dataValue}>{sampleData.fragmentation.awakenings}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Bedtime</Text>
                <Text style={styles.dataValue}>{sampleData.timing.bedtime}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>RHR Min</Text>
                <Text style={styles.dataValue}>{formatValue(sampleData.restoration.rhrMin)} bpm</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>HRV (SDNN)</Text>
                <Text style={styles.dataValue}>{formatValue(sampleData.restoration.sdnn)} ms</Text>
              </View>
            </View>
          </View>

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>
            
            {/* Duration Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Duration (37.5%)</Text>
                <Text style={styles.calculationFormula}>
                  Sleep time vs baseline need (7.0-8.5 hrs)
                </Text>
                <Text style={styles.calculationDetail}>
                  Target: 7h 45m, Current: {formatTime(sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM)}
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor((sleepScoreComponents as any).duration || 0) }
              ]}>
                {Math.round((sleepScoreComponents as any).duration || 0)}
              </Text>
            </View>

            {/* Efficiency Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Efficiency (15%)</Text>
                <Text style={styles.calculationFormula}>
                  asleep / inBed ratio
                </Text>
                <Text style={styles.calculationDetail}>
                  Sleep efficiency: {Math.round(((sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM) / sampleData.stages.inBed) * 100)}%
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor((sleepScoreComponents as any).efficiency || 0) }
              ]}>
                {Math.round((sleepScoreComponents as any).efficiency || 0)}
              </Text>
            </View>

            {/* Restfulness Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Restfulness (12.5%)</Text>
                <Text style={styles.calculationFormula}>
                  Based on wake fragmentation
                </Text>
                <Text style={styles.calculationDetail}>
                  {sampleData.fragmentation.awakenings} awakenings, {formatTime(sampleData.fragmentation.totalWakeTime)} wake time
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor((sleepScoreComponents as any).restfulness || 0) }
              ]}>
                {Math.round((sleepScoreComponents as any).restfulness || 0)}
              </Text>
            </View>

            {/* Stage Balance Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Stage Balance (10%)</Text>
                <Text style={styles.calculationFormula}>
                  REM + Deep sleep percentages
                </Text>
                <Text style={styles.calculationDetail}>
                  REM: {Math.round((sampleData.stages.asleepREM / (sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM)) * 100)}%, Deep: {Math.round((sampleData.stages.asleepDeep / (sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM)) * 100)}%
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor((sleepScoreComponents as any).stageBalance || 0) }
              ]}>
                {Math.round((sleepScoreComponents as any).stageBalance || 0)}
              </Text>
            </View>

            {/* Timing Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Timing (17.5%)</Text>
                <Text style={styles.calculationFormula}>
                  Bedtime consistency vs chronotype
                </Text>
                <Text style={styles.calculationDetail}>
                  Bedtime: {sampleData.timing.bedtime}, Chronotype: {sampleData.timing.chronotype}
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(sleepScoreComponents.timing) }
              ]}>
                {Math.round(sleepScoreComponents.timing)}
              </Text>
            </View>

            {/* Restoration Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Restoration (20%)</Text>
                <Text style={styles.calculationFormula}>
                  RHR + SDNN vs personal baselines
                </Text>
                <Text style={styles.calculationDetail}>
                  RHR: {formatValue(sampleData.restoration.rhrMin)} bpm (baseline: {formatValue(sampleData.restoration.rhrBaseline)}), SDNN: {formatValue(sampleData.restoration.sdnn)} ms (baseline: {formatValue(sampleData.restoration.sdnnBaseline)})
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(sleepScoreComponents.restoration) }
              ]}>
                {Math.round(sleepScoreComponents.restoration)}
              </Text>
            </View>

            {/* Modifiers Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Modifiers (≤5%)</Text>
                <Text style={styles.calculationFormula}>
                  SpO₂, respiration, temperature penalties
                </Text>
                <Text style={styles.calculationDetail}>
                  SpO₂: {formatValue(sampleData.modifiers.spo2)}%, Respiration: {formatValue(sampleData.modifiers.respiration)} bpm, Temp: {formatValue(sampleData.modifiers.wristTemp, 1)}°C
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(Math.abs((sleepScoreComponents as any).modifiers || 0)) }
              ]}>
                {(sleepScoreComponents as any).modifiers || 0 > 0 ? '+' : ''}{Math.round((sleepScoreComponents as any).modifiers || 0)}
              </Text>
            </View>

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Sleep Score</Text>
                <Text style={styles.finalFormula}>
                  0.375 × {Math.round((sleepScoreComponents as any).duration || 0)} + 0.15 × {Math.round((sleepScoreComponents as any).efficiency || 0)} + 0.125 × {Math.round((sleepScoreComponents as any).restfulness || 0)} +{'\n'}
                  0.10 × {Math.round((sleepScoreComponents as any).stageBalance || 0)} + 0.175 × {Math.round(sleepScoreComponents.timing)} + 0.20 × {Math.round(sleepScoreComponents.restoration)} + {Math.round((sleepScoreComponents as any).modifiers || 0)}
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getSleepQualityColor(sleepScore) }
              ]}>
                {sleepScore}
              </Text>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                The sleep score is calculated using a comprehensive combination of sleep quality metrics:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Duration (37.5%):</Text> Sleep time vs baseline need (7.0-8.5 hrs optimal)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Efficiency (15%):</Text> Ratio of actual sleep to time in bed
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Restfulness (12.5%):</Text> Based on wake fragmentation and awakenings
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Stage Balance (10%):</Text> REM (20-25%) and Deep (15-20%) sleep percentages
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Timing (17.5%):</Text> Bedtime consistency vs personal chronotype
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Restoration (20%):</Text> RHR and SDNN vs personal baselines
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                Each component is weighted based on sleep science research, with duration being the most important factor for overall sleep quality.
              </Text>
            </View>
          </View>

          {/* Data Quality Note */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              <Text style={styles.qualityText}>
                ⚠️ This score uses sample data as real sleep measurements are not currently available.
              </Text>
              <Text style={styles.qualityNote}>
                Sleep score calculation requires detailed sleep stage data (Core, Deep, REM), sleep fragmentation metrics, timing consistency, and restoration indicators which need to be collected from HealthKit sleep data. Currently using sample data for demonstration purposes.
              </Text>
            </View>
          </View>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 18,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '600',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  placeholder: {
    width: 32,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  scoreSection: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  scoreContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  scoreValue: {
    fontSize: 64,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    lineHeight: 72,
  },
  scoreUnit: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginTop: -8,
  },
  scoreStatus: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 16,
  },
  sampleDataBadge: {
    backgroundColor: '#FFB800',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sampleDataText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  dataGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  dataItem: {
    width: '48%',
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  dataLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  dataValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  calculationItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  calculationLeft: {
    flex: 1,
    marginRight: 16,
  },
  calculationLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  calculationFormula: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  calculationDetail: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  calculationValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
    minWidth: 40,
  },
  totalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  finalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    borderBottomWidth: 0,
  },
  finalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  finalFormula: {
    fontSize: 12,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    fontFamily: 'monospace',
    lineHeight: 16,
  },
  finalValue: {
    fontSize: 24,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
  },
  methodologyContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  methodologyText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
    lineHeight: 22,
  },
  methodologyList: {
    marginBottom: 16,
  },
  methodologyItem: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  methodologyBold: {
    fontWeight: '600',
  },
  methodologyNote: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  qualityContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  qualityText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 22,
  },
  qualityNote: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
});

export default SleepScoreDetailsScreen;
