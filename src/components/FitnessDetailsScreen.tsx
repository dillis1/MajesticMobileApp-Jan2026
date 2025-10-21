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
import { FitnessData, FitnessBand } from '../types/health';

interface FitnessDetailsScreenProps {
  fitnessData: FitnessData;
  visible: boolean;
  onClose: () => void;
  isRealData?: boolean;
}

const { width } = Dimensions.get('window');

const FitnessDetailsScreen: React.FC<FitnessDetailsScreenProps> = ({
  fitnessData,
  visible,
  onClose,
  isRealData = false,
}) => {
  const { components, flags } = fitnessData;
  const { fitnessScore, fitnessBand, vo2MaxSmoothed, acsmPercentile, status, validSamples30d, validSamples90d } = components;

  // Get fitness band color
  const getFitnessColor = (band: FitnessBand) => {
    switch (band) {
      case 'Excellent':
        return HEALTH_COLORS.fitness.excellent;
      case 'Good':
        return HEALTH_COLORS.fitness.good;
      case 'Fair':
        return HEALTH_COLORS.fitness.fair;
      case 'Low':
        return HEALTH_COLORS.fitness.low;
      default:
        return HEALTH_COLORS.fitness.low;
    }
  };

  // Get status color
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'stable':
        return '#00FF88';
      case 'provisional':
        return '#FFB800';
      case 'collecting':
        return '#8E8E93';
      case 'frozen_due_to_gap':
        return '#FF3B30';
      default:
        return '#8E8E93';
    }
  };

  // Get status message
  const getStatusMessage = (status: string) => {
    switch (status) {
      case 'stable':
        return 'Stable Score';
      case 'provisional':
        return 'Provisional Score';
      case 'collecting':
        return 'Collecting Data';
      case 'frozen_due_to_gap':
        return 'Score Frozen';
      default:
        return 'Collecting Data';
    }
  };

  // Get band message
  const getBandMessage = (band: FitnessBand) => {
    switch (band) {
      case 'Low':
        return 'Build aerobic base.';
      case 'Fair':
        return 'Developing endurance — keep consistent.';
      case 'Good':
        return 'Solid fitness foundation.';
      case 'Excellent':
        return 'Strong cardiovascular health.';
      default:
        return 'Build aerobic base.';
    }
  };

  // Get data quality badge
  const getDataQualityBadge = () => {
    return isRealData ? (
      <View style={styles.realDataBadge}>
        <Text style={styles.realDataText}>REAL DATA</Text>
      </View>
    ) : (
      <View style={styles.sampleDataBadge}>
        <Text style={styles.sampleDataText}>SAMPLE DATA</Text>
      </View>
    );
  };

  // Format value helper
  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  // Get component color for calculations
  const getComponentColor = (value: number) => {
    if (value === 0) return HEALTH_COLORS.text.secondary;
    return value > 0 ? '#00FF88' : '#FF3B30';
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Fitness Score Details</Text>
          <View style={styles.placeholder} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{fitnessScore.toFixed(1)}</Text>
              <Text style={styles.scoreUnit}>/100</Text>
            </View>
            <Text style={[styles.scoreStatus, { color: getFitnessColor(fitnessBand) }]}>
              {fitnessBand}
            </Text>
            <Text style={[styles.statusMessage, { color: getStatusColor(status) }]}>
              {getStatusMessage(status)}
            </Text>
            {getDataQualityBadge()}
          </View>

          {/* Input Data */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Input Data</Text>
            <View style={styles.dataGrid}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>VO₂ max</Text>
                <Text style={styles.dataValue}>{formatValue(vo2MaxSmoothed)} ml/kg/min</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>ACSM Percentile</Text>
                <Text style={styles.dataValue}>{Math.round(acsmPercentile)}th</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>30-day Samples</Text>
                <Text style={styles.dataValue}>{validSamples30d}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>90-day Samples</Text>
                <Text style={styles.dataValue}>{validSamples90d}</Text>
              </View>
            </View>
          </View>

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>
            
            {/* VO₂ max Processing */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>VO₂ max Processing</Text>
                <Text style={styles.calculationFormula}>
                  Apple Watch predicted samples only
                </Text>
                <Text style={styles.calculationDetail}>
                  Filtered for Apple Watch source and predicted test type
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {formatValue(vo2MaxSmoothed)}
              </Text>
            </View>

            {/* Outlier Removal */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Outlier Removal</Text>
                <Text style={styles.calculationFormula}>
                  Remove samples > 2σ from 90d median
                </Text>
                <Text style={styles.calculationDetail}>
                  Ensures robust statistics
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {flags.outliersRemoved ? 'Applied' : 'None'}
              </Text>
            </View>

            {/* EWMA Smoothing */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>EWMA Smoothing</Text>
                <Text style={styles.calculationFormula}>
                  α = 0.25 exponential smoothing
                </Text>
                <Text style={styles.calculationDetail}>
                  Reduces noise while preserving trends
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {formatValue(vo2MaxSmoothed)}
              </Text>
            </View>

            {/* ACSM Normalization */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>ACSM Normalization</Text>
                <Text style={styles.calculationFormula}>
                  Age × sex percentile conversion
                </Text>
                <Text style={styles.calculationDetail}>
                  Converts to population percentile
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {Math.round(acsmPercentile)}th
              </Text>
            </View>

            {/* Band Classification */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Band Classification</Text>
                <Text style={styles.calculationFormula}>
                  Based on ACSM percentile ranges
                </Text>
                <Text style={styles.calculationDetail}>
                  {getBandMessage(fitnessBand)}
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getFitnessColor(fitnessBand) }
              ]}>
                {fitnessBand}
              </Text>
            </View>

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Fitness Score</Text>
                <Text style={styles.finalFormula}>
                  ACSM percentile scaled to 0-100
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getFitnessColor(fitnessBand) }
              ]}>
                {fitnessScore.toFixed(1)}
              </Text>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                The fitness score is calculated using Apple Watch VO₂ max estimates:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>VO₂ max:</Text> Maximum oxygen consumption during exercise
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Apple Watch:</Text> Uses submaximal walking heart rate to estimate VO₂ max
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>ACSM Standards:</Text> Normalized against age and sex percentiles
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Robust Processing:</Text> Outlier removal and EWMA smoothing
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                Higher VO₂ max indicates better cardiovascular fitness and aerobic capacity.
              </Text>
            </View>
          </View>

          {/* Data Quality Note */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              <Text style={styles.qualityText}>
                {isRealData 
                  ? "✅ This score is based on real VO₂ max data from your Apple Watch."
                  : "⚠️ This score uses sample data as real VO₂ max measurements were not available."
                }
              </Text>
              {!isRealData && (
                <Text style={styles.qualityNote}>
                  To get accurate fitness scores, ensure your Apple Watch has permission to access VO₂ max data and perform regular walking workouts.
                </Text>
              )}
              <Text style={styles.qualityNote}>
                Status: {getStatusMessage(status)} ({validSamples30d} samples in 30d, {validSamples90d} samples in 90d)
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
  },
  scoreSection: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  scoreValue: {
    fontSize: 48,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
  },
  scoreUnit: {
    fontSize: 24,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginLeft: 4,
  },
  scoreStatus: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 4,
  },
  statusMessage: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 16,
  },
  realDataBadge: {
    backgroundColor: '#00FF88',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  realDataText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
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
    paddingHorizontal: 20,
    paddingVertical: 16,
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
    width: (width - 60) / 2,
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  dataLabel: {
    fontSize: 14,
    fontWeight: '600',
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  finalItem: {
    backgroundColor: HEALTH_COLORS.primary,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    borderRadius: 0,
    borderBottomWidth: 0,
  },
  calculationLeft: {
    flex: 1,
    paddingRight: 16,
  },
  calculationLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 2,
  },
  calculationFormula: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 2,
  },
  calculationDetail: {
    fontSize: 11,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  calculationValue: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    minWidth: 60,
    textAlign: 'right',
  },
  finalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 4,
  },
  finalFormula: {
    fontSize: 13,
    fontFamily: 'monospace',
    color: '#FFF',
    opacity: 0.9,
  },
  finalValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFF',
    minWidth: 60,
    textAlign: 'right',
  },
  methodologyContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  methodologyText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    lineHeight: 20,
  },
  methodologyList: {
    marginBottom: 12,
  },
  methodologyItem: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  methodologyBold: {
    fontWeight: '600',
  },
  methodologyNote: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  qualityContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  qualityText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  qualityNote: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 16,
  },
});

export default FitnessDetailsScreen;