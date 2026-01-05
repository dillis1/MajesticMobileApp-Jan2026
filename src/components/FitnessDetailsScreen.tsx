import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { HEALTH_COLORS, FITNESS_STATUS_INFO, FITNESS_BANDS } from '../constants/healthConstants';
import { ListSection, ListItem } from './ui/List';
import { FitnessData, FitnessBand } from '../types/health';
import InterpretationBlock from './ui/InterpretationBlock';
import { getFitnessInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';

interface FitnessDetailsScreenProps {
  fitnessData: FitnessData | null;
  visible: boolean;
  onClose: () => void;
  isRealData?: boolean;
  loading?: boolean;
}

// Helper functions
const getFitnessColor = (band: FitnessBand): string => {
  const bandKey = band.toLowerCase() as keyof typeof FITNESS_BANDS;
  return FITNESS_BANDS[bandKey]?.color || HEALTH_COLORS.fitness.low;
};

const getStatusInfo = (status: string) => {
  const statusKey = status as keyof typeof FITNESS_STATUS_INFO;
  return FITNESS_STATUS_INFO[statusKey] || FITNESS_STATUS_INFO.collecting;
};

const getBandInfo = (band: FitnessBand) => {
  const bandKey = band.toLowerCase() as keyof typeof FITNESS_BANDS;
  return FITNESS_BANDS[bandKey] || FITNESS_BANDS.low;
};

const formatValue = (value: number, decimals: number = 1): string => {
  return value.toFixed(decimals);
};

// Sub-components
interface ScoreHeaderProps {
  fitnessScore: number;
  fitnessBand: FitnessBand;
  status: string;
  isRealData: boolean;
}

const ScoreHeader: React.FC<ScoreHeaderProps> = ({
  fitnessScore,
  fitnessBand,
  status,
  isRealData,
}) => {
  const statusInfo = getStatusInfo(status);
  const bandColor = getFitnessColor(fitnessBand);

  return (
    <View style={styles.scoreSection}>
      <View style={styles.scoreContainer}>
        <Text style={styles.scoreValue}>{fitnessScore.toFixed(1)}</Text>
        <Text style={styles.scoreUnit}>/100</Text>
      </View>
      <Text style={[styles.scoreStatus, { color: '#0A84FF' }]}>
        {fitnessBand}
      </Text>
      <Text style={[styles.statusMessage, { color: statusInfo.color }]}>
        {statusInfo.message}
      </Text>
      <View style={isRealData ? styles.realDataBadge : styles.sampleDataBadge}>
        <Text style={isRealData ? styles.realDataText : styles.sampleDataText}>
          {isRealData ? 'REAL DATA' : 'SAMPLE DATA'}
        </Text>
      </View>
    </View>
  );
};

interface CalculationItemProps {
  label: string;
  formula: string;
  detail: string;
  value: string | number;
  isFinal?: boolean;
  valueColor?: string;
}

const CalculationItem: React.FC<CalculationItemProps> = ({
  label,
  formula,
  detail,
  value,
  isFinal = false,
  valueColor,
}) => {
  const containerStyle = isFinal
    ? [styles.calculationItem, styles.finalItem]
    : styles.calculationItem;
  const labelStyle = isFinal ? styles.finalLabel : styles.calculationLabel;
  const formulaStyle = isFinal ? styles.finalFormula : styles.calculationFormula;
  const valueStyle = isFinal
    ? [styles.finalValue, valueColor && { color: valueColor }]
    : [styles.calculationValue, valueColor && { color: valueColor }];

  return (
    <View style={containerStyle}>
      <View style={styles.calculationLeft}>
        <Text style={labelStyle}>{label}</Text>
        <Text style={formulaStyle}>{formula}</Text>
        {!isFinal && <Text style={styles.calculationDetail}>{detail}</Text>}
      </View>
      <Text style={valueStyle}>{value}</Text>
    </View>
  );
};

const FitnessDetailsScreen: React.FC<FitnessDetailsScreenProps> = ({
  fitnessData,
  visible,
  onClose,
  isRealData = false,
  loading = false,
}) => {
  const [interpretation, setInterpretation] = useState<SignalInterpretation | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Load interpretation when fitnessData changes
  useEffect(() => {
    async function loadInterpretation() {
      if (fitnessData) {
        const { fitnessScore, fitnessBand, vo2MaxSmoothed, acsmPercentile, status } = fitnessData.components;
        const interp = await getFitnessInterpretation({
          fitnessScore,
          vo2MaxSmoothed,
          acsmPercentile,
          fitnessBand: fitnessBand as 'Low' | 'Fair' | 'Good' | 'Excellent',
          status: status as 'collecting' | 'provisional' | 'stable' | 'frozen_due_to_gap',
        });
        setInterpretation(interp);
      }
    }
    loadInterpretation();
  }, [fitnessData]);

  // Show loading state
  if (loading || !fitnessData) {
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

          <View style={styles.loadingContainer}>
            {loading ? (
              <>
                <ActivityIndicator size="large" color={HEALTH_COLORS.primary} />
                <Text style={styles.loadingText}>Loading fitness data...</Text>
              </>
            ) : (
              <>
                <Text style={styles.emptyText}>No fitness data available</Text>
                <Text style={styles.emptySubtext}>
                  Fitness scores require VO₂ max data from your Apple Watch.
                </Text>
              </>
            )}
          </View>
        </View>
      </Modal>
    );
  }

  const { components, flags } = fitnessData;
  const {
    fitnessScore,
    fitnessBand,
    vo2MaxSmoothed,
    acsmPercentile,
    status,
    validSamples30d,
    validSamples90d,
  } = components;

  const statusInfo = getStatusInfo(status);
  const bandInfo = getBandInfo(fitnessBand);
  const bandColor = getFitnessColor(fitnessBand);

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
          <ScoreHeader
            fitnessScore={fitnessScore}
            fitnessBand={fitnessBand}
            status={status}
            isRealData={isRealData}
          />

          {/* Interpretation Block */}
          {interpretation && (
            <InterpretationBlock
              interpretation={interpretation}
              accentColor={bandColor}
            />
          )}

          {/* Key Metrics - Always Visible */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Key Metrics</Text>
            <ListSection>
              <ListItem label="VO₂ max" value={`${formatValue(vo2MaxSmoothed)} ml/kg/min`} />
              <ListItem label="Percentile for Your Age/Sex" value={`${Math.round(acsmPercentile)}th`} />
            </ListSection>
          </View>

          {/* Data Quality - Always Visible */}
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
                Status: {statusInfo.message} ({validSamples30d} samples in 30d, {validSamples90d} samples in 90d)
              </Text>
            </View>
          </View>

          {/* Breakdown Toggle */}
          <TouchableOpacity 
            style={styles.breakdownToggle}
            onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setShowBreakdown(!showBreakdown);
            }}
            activeOpacity={0.6}
          >
            <View style={[styles.breakdownChevron, showBreakdown && styles.breakdownChevronExpanded]} />
          </TouchableOpacity>

          {/* Collapsible Breakdown Section */}
          {showBreakdown && (
            <>
              {/* Input Data */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Input Data</Text>
                <ListSection>
                  <ListItem label="VO₂ max" value={`${formatValue(vo2MaxSmoothed)} ml/kg/min`} />
                  <ListItem label="ACSM Percentile" value={`${Math.round(acsmPercentile)}th`} />
              <ListItem label="30-day Samples" value={`${validSamples30d}`} />
              <ListItem label="90-day Samples" value={`${validSamples90d}`} />
              <ListItem label="Data Source" value={isRealData ? "✅ HealthKit" : "⚠️ Unknown"} />
            </ListSection>
          </View>
          
          {/* Data Verification */}
          {fitnessData.vo2MaxSamples && fitnessData.vo2MaxSamples.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Data Verification</Text>
              <View style={styles.verificationContent}>
                <Text style={styles.verificationText}>
                  ✅ <Text style={styles.verificationBold}>Verified HealthKit Data</Text>
                </Text>
                <Text style={styles.verificationDetail}>
                  Total samples: {fitnessData.vo2MaxSamples.length}
                </Text>
                <Text style={styles.verificationDetail}>
                  Source: {fitnessData.vo2MaxSamples[0]?.source || 'Apple Watch'}
                </Text>
                <Text style={styles.verificationDetail}>
                  Test type: {fitnessData.vo2MaxSamples[0]?.testType || 'predicted'}
                </Text>
                {fitnessData.vo2MaxSamples.length > 0 && (
                  <>
                    <Text style={styles.verificationDetail}>
                      Sample count: {fitnessData.vo2MaxSamples.length} samples from HealthKit
                    </Text>
                    <Text style={styles.verificationDetail}>
                      Date range: {fitnessData.vo2MaxSamples[fitnessData.vo2MaxSamples.length - 1]?.timestamp?.split('T')[0] || 'N/A'} to {fitnessData.vo2MaxSamples[0]?.timestamp?.split('T')[0] || 'N/A'}
                    </Text>
                  </>
                )}
              </View>
            </View>
          )}

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>
            
            <CalculationItem
              label="VO₂ max Processing"
              formula="Apple Watch predicted samples only"
              detail="Filtered for Apple Watch source and predicted test type"
              value={formatValue(vo2MaxSmoothed)}
            />

            <CalculationItem
              label="Outlier Removal"
              formula="Remove samples > 2σ from 90d median"
              detail="Ensures robust statistics"
              value={flags.outliersRemoved ? 'Applied' : 'None'}
            />

            <CalculationItem
              label="EWMA Smoothing"
              formula="α = 0.25 exponential smoothing"
              detail="Reduces noise while preserving trends"
              value={formatValue(vo2MaxSmoothed)}
            />

            <CalculationItem
              label="ACSM Normalization"
              formula="Age × sex percentile conversion"
              detail="Converts to population percentile"
              value={`${Math.round(acsmPercentile)}th`}
            />

            <CalculationItem
              label="Band Classification"
              formula="Based on ACSM percentile ranges"
              detail={bandInfo.meaning}
              value={fitnessBand}
              valueColor={bandColor}
            />

            <CalculationItem
              label="Final Fitness Score"
              formula="ACSM percentile scaled to 0-100"
              detail=""
              value={fitnessScore.toFixed(1)}
              isFinal
              valueColor="#FFF"
            />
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
            </>
          )}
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
    fontWeight: '600', // Semibold per Majestic Design System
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
    backgroundColor: HEALTH_COLORS.success,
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
    backgroundColor: HEALTH_COLORS.warning,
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
  verificationContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  verificationText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  verificationBold: {
    fontWeight: '600',
  },
  verificationDetail: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    marginTop: 4,
    lineHeight: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  breakdownToggle: {
    alignSelf: 'center',
    paddingVertical: 16,
    paddingHorizontal: 44,
  },
  breakdownChevron: {
    width: 6,
    height: 6,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#2C2C2E',
    transform: [{ rotate: '-45deg' }],
  },
  breakdownChevronExpanded: {
    transform: [{ rotate: '45deg' }],
  },
});

export default FitnessDetailsScreen;