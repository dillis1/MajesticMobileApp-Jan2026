import React, { useMemo, useState, useEffect } from 'react';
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
import { MajesticAgeData, Sex } from '../types/majesticAge';
import { ListSection, ListItem } from './ui/List';
import HealthKitService from '../services/HealthKitBridge';

interface MajesticAgeBreakdownScreenProps {
  chronologicalAge: number;
  sex: Sex;
  onBack: () => void;
  majesticAgeData?: MajesticAgeData;
}

const { width } = Dimensions.get('window');

const MajesticAgeBreakdownScreen: React.FC<MajesticAgeBreakdownScreenProps> = ({
  chronologicalAge,
  sex,
  onBack,
  majesticAgeData,
}) => {
  if (!majesticAgeData) {
    return (
      <Modal
        visible={true}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <View style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={onBack} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Majestic Age Details</Text>
            <View style={styles.placeholder} />
          </View>
          <View style={styles.content}>
            <Text style={styles.errorText}>No Majestic Age data available</Text>
          </View>
        </View>
      </Modal>
    );
  }

  const {
    majesticAgeComponents,
    baiComponents,
    paceComponents,
    baselines,
    norms,
    dataQuality,
    statusMessage,
  } = majesticAgeData;

  const { majesticAge, validNights } = majesticAgeComponents || {};
  const { bai, zScores } = baiComponents || {};
  const { pace } = paceComponents || {};

  // Fetch current HRV value (same as stress screen)
  const [currentHRV, setCurrentHRV] = useState<number | null>(null);
  // Fetch current RHR value (same as stress screen)
  const [currentRHR, setCurrentRHR] = useState<number | null>(null);
  // Fetch current sleep efficiency (same as sleep score screen)
  const [currentSleepEfficiency, setCurrentSleepEfficiency] = useState<number | null>(null);
  
  useEffect(() => {
    const fetchCurrentHRV = async () => {
      try {
        const hrv = await HealthKitService.getHeartRateVariability();
        if (hrv > 0) {
          setCurrentHRV(hrv);
          console.log('✅ [MajesticAge] Current HRV fetched:', hrv, 'ms');
        }
      } catch (error) {
        console.log('⚠️ [MajesticAge] Could not fetch current HRV:', error);
        setCurrentHRV(null);
      }
    };
    
    const fetchCurrentRHR = async () => {
      try {
        const rhr = await HealthKitService.getRestingHeartRate();
        if (rhr > 0) {
          setCurrentRHR(rhr);
          console.log('✅ [MajesticAge] Current RHR fetched:', rhr, 'bpm');
        }
      } catch (error) {
        console.log('⚠️ [MajesticAge] Could not fetch current RHR:', error);
        setCurrentRHR(null);
      }
    };
    
    const fetchCurrentSleepEfficiency = async () => {
      try {
        const sleepData = await HealthKitService.getDetailedSleepData();
        if (sleepData && sleepData.sleepEfficiency > 0) {
          setCurrentSleepEfficiency(sleepData.sleepEfficiency);
          console.log('✅ [MajesticAge] Current sleep efficiency fetched:', {
            sleepEfficiency: `${sleepData.sleepEfficiency}%`,
            sleepStages: {
              coreSleep: `${sleepData.coreSleep}h`,
              asleepSleep: `${sleepData.asleepSleep}h`,
              deepSleep: `${sleepData.deepSleep}h`,
              remSleep: `${sleepData.remSleep}h`,
              awakeTime: `${sleepData.awakeTime}h`,
              timeInBed: `${sleepData.timeInBed}h`,
            },
            totalSleep: `${(sleepData.coreSleep + sleepData.asleepSleep + sleepData.deepSleep + sleepData.remSleep).toFixed(2)}h`,
            calculation: `(${(sleepData.coreSleep + sleepData.asleepSleep + sleepData.deepSleep + sleepData.remSleep).toFixed(2)}h / ${sleepData.timeInBed.toFixed(2)}h) * 100 = ${sleepData.sleepEfficiency}%`,
          });
        } else {
          console.log('⚠️ [MajesticAge] Sleep data available but efficiency is 0 or invalid:', {
            sleepEfficiency: sleepData?.sleepEfficiency,
            timeInBed: sleepData?.timeInBed,
            hasSleepData: !!sleepData,
          });
        }
      } catch (error) {
        console.log('⚠️ [MajesticAge] Could not fetch current sleep efficiency:', error);
        setCurrentSleepEfficiency(null);
      }
    };
    
    fetchCurrentHRV();
    fetchCurrentRHR();
    fetchCurrentSleepEfficiency();
  }, []);

  // Additional safety check
  if (!majesticAgeComponents || !baiComponents || !paceComponents) {
    return (
      <Modal
        visible={true}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <View style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={onBack} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Majestic Age Details</Text>
            <View style={styles.placeholder} />
          </View>
          <View style={styles.content}>
            <Text style={styles.errorText}>Incomplete Majestic Age data</Text>
          </View>
        </View>
      </Modal>
    );
  }

  // Get Majestic Age color based on difference from chronological age
  const getMajesticAgeColor = () => {
    const diff = majesticAge - chronologicalAge;
    if (diff < -1) return HEALTH_COLORS.majesticAge.younger;
    if (diff > 1) return HEALTH_COLORS.majesticAge.older;
    return HEALTH_COLORS.majesticAge.same;
  };

  // Get Majestic Age status
  const getMajesticAgeStatus = () => {
    const diff = majesticAge - chronologicalAge;
    if (diff < -1) return 'YOUNGER';
    if (diff > 1) return 'OLDER';
    return 'SAME';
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
      default:
        return 'Collecting Data';
    }
  };


  // Memoized formatted values to prevent excessive formatValue calls
  const formattedValues = useMemo(() => {
    // Use correct property names from baselines (hrv28d, rhr28d, sleepEff28d)
    // Get z-scores from baiComponents.zScores
    // Get norms from norms.hrv.mean, norms.rhr.mean, etc.
    return {
      majesticAge: majesticAge?.toFixed(1) || '0.0',
      pace: pace?.toFixed(2) || '0.00',
      bai: bai?.toFixed(2) || '0.00',
      hrvZScore: (zScores?.zHrv || 0).toFixed(2),
      rhrZScore: (zScores?.zRhr || 0).toFixed(2),
      sleepEfficiencyZScore: (zScores?.zSleepEff || 0).toFixed(2),
      sleepTimingZScore: (zScores?.zStv || 0).toFixed(2),
      hrvMedian: (baselines?.hrv28d || 0).toFixed(1),
      rhrMedian: (baselines?.rhr28d || 0).toFixed(1),
      sleepEfficiencyMean: (baselines?.sleepEff28d || 0).toFixed(1),
      hrvNorm: (norms?.hrv?.mean || 0).toFixed(1),
      rhrNorm: (norms?.rhr?.mean || 0).toFixed(1),
      sleepEfficiencyNorm: (norms?.sleepEfficiency?.mean || 0).toFixed(1),
    };
  }, [majesticAge, pace, bai, baselines, norms, zScores]);

  // Format value helper (kept for backward compatibility)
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
      visible={true}
      animationType="slide"
      presentationStyle="pageSheet"
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Majestic Age Details</Text>
          <View style={styles.placeholder} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{formattedValues.majesticAge}</Text>
              <Text style={styles.scoreUnit}>years</Text>
            </View>
            <Text style={[styles.scoreStatus, { color: getMajesticAgeColor() }]}>
              {getMajesticAgeStatus()}
            </Text>
            <Text style={[styles.statusMessage, { color: getStatusColor('stable') }]}>
              {getStatusMessage('stable')}
            </Text>
          </View>

          {/* Contributing Factors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributing Factors</Text>
            <ListSection>
              <ListItem
                label="HRV (Heart Rate Variability)"
                value={
                  currentHRV != null && currentHRV > 0
                    ? `${currentHRV.toFixed(1)} ms (norm: ${formattedValues.hrvNorm} ms)`
                    : baselines?.hrv28d != null && baselines.hrv28d > 0
                    ? `${formattedValues.hrvMedian} ms${norms?.hrv?.mean != null ? ` (norm: ${formattedValues.hrvNorm} ms)` : ''}`
                    : 'No data available'
                }
              />
              <ListItem
                label="RHR (Resting Heart Rate)"
                value={
                  currentRHR != null && currentRHR > 0
                    ? `${currentRHR.toFixed(0)} bpm (norm: ${formattedValues.rhrNorm} bpm)`
                    : baselines?.rhr28d != null && baselines.rhr28d > 0 && norms?.rhr?.mean != null
                    ? `${formattedValues.rhrMedian} bpm (norm: ${formattedValues.rhrNorm} bpm)`
                    : 'No data available'
                }
              />
              <ListItem
                label="Sleep Efficiency"
                value={
                  currentSleepEfficiency != null && currentSleepEfficiency > 0
                    ? `${currentSleepEfficiency.toFixed(1)}%${norms?.sleepEfficiency?.mean != null ? ` (norm: ${formattedValues.sleepEfficiencyNorm}%)` : ''}`
                    : baselines?.sleepEff28d != null && baselines.sleepEff28d > 0
                    ? `${formattedValues.sleepEfficiencyMean}%${norms?.sleepEfficiency?.mean != null ? ` (norm: ${formattedValues.sleepEfficiencyNorm}%)` : ''}`
                    : 'No data available'
                }
              />
              <ListItem
                label="Sleep Timing"
                value={
                  baselines?.sleepOnsetMean
                    ? baselines.sleepOnsetMean
                    : 'N/A'
                }
              />
              <ListItem
                label="Chronological Age"
                value={`${chronologicalAge} years`}
              />
              <ListItem
                label="Sex"
                value={sex.charAt(0).toUpperCase() + sex.slice(1)}
              />
            </ListSection>
          </View>

          {/* Input Data */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Input Data</Text>
            <View style={styles.dataGrid}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Chronological Age</Text>
                <Text style={styles.dataValue}>{chronologicalAge} years</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Sex</Text>
                <Text style={styles.dataValue}>{sex.charAt(0).toUpperCase() + sex.slice(1)}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Valid Nights</Text>
                <Text style={styles.dataValue}>{validNights}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Pace of Aging</Text>
                <Text style={styles.dataValue}>{formattedValues.pace}×</Text>
              </View>
            </View>
          </View>

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>
            
            {/* BAI Calculation */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Biological Autonomic Index (BAI)</Text>
                <Text style={styles.calculationFormula}>
                  Z-score composite of HRV, RHR, Sleep Efficiency, Sleep Timing
                </Text>
                <Text style={styles.calculationDetail}>
                  Measures autonomic nervous system health
                </Text>
              </View>
              <Text style={[styles.calculationValue, { color: getComponentColor(bai) }]}>
                {formattedValues.bai}
              </Text>
            </View>

            {/* HRV Z-Score */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>HRV Z-Score</Text>
                <Text style={styles.calculationFormula}>
                  (Personal HRV - Population Norm) / Population SD
                </Text>
                <Text style={styles.calculationDetail}>
                  Higher HRV indicates better recovery
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {formattedValues.hrvZScore}
              </Text>
            </View>

            {/* RHR Z-Score */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>RHR Z-Score</Text>
                <Text style={styles.calculationFormula}>
                  (Population Norm - Personal RHR) / Population SD
                </Text>
                <Text style={styles.calculationDetail}>
                  Lower RHR indicates better fitness
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {formattedValues.rhrZScore}
              </Text>
            </View>

            {/* Sleep Efficiency Z-Score */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Sleep Efficiency Z-Score</Text>
                <Text style={styles.calculationFormula}>
                  (Personal Efficiency - Population Norm) / Population SD
                </Text>
                <Text style={styles.calculationDetail}>
                  Higher efficiency indicates better sleep quality
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {formattedValues.sleepEfficiencyZScore}
              </Text>
            </View>

            {/* Sleep Timing Z-Score */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Sleep Timing Z-Score</Text>
                <Text style={styles.calculationFormula}>
                  Based on sleep onset consistency
                </Text>
                <Text style={styles.calculationDetail}>
                  Consistent timing indicates better circadian health
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {formattedValues.sleepTimingZScore}
              </Text>
            </View>

            {/* Majestic Age Formula */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Majestic Age</Text>
                <Text style={styles.finalFormula}>
                  Chronological Age + (3.0 × BAI)
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getMajesticAgeColor() }
              ]}>
                {formattedValues.majesticAge}
              </Text>
            </View>
          </View>

          {/* Personal Baselines */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Personal Baselines (28-day)</Text>
            <View style={styles.dataGrid}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>HRV Median</Text>
                <Text style={styles.dataValue}>{formattedValues.hrvMedian} ms</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>RHR Median</Text>
                <Text style={styles.dataValue}>{formattedValues.rhrMedian} bpm</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Sleep Efficiency</Text>
                <Text style={styles.dataValue}>{formattedValues.sleepEfficiencyMean}%</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Sleep Onset</Text>
                <Text style={styles.dataValue}>{baselines?.sleepOnsetMean || 'N/A'}</Text>
              </View>
            </View>
          </View>

          {/* Population Norms */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Population Norms</Text>
            <View style={styles.dataGrid}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>HRV Norm</Text>
                <Text style={styles.dataValue}>{formattedValues.hrvNorm} ms</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>RHR Norm</Text>
                <Text style={styles.dataValue}>{formattedValues.rhrNorm} bpm</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Sleep Efficiency Norm</Text>
                <Text style={styles.dataValue}>{formattedValues.sleepEfficiencyNorm}%</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Age Range</Text>
                <Text style={styles.dataValue}>{norms?.ageRange || 'N/A'}</Text>
              </View>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                The Majestic Age is calculated using autonomic nervous system metrics:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>HRV:</Text> Heart rate variability during sleep indicates recovery quality
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>RHR:</Text> Resting heart rate reflects cardiovascular fitness
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Sleep Efficiency:</Text> Time asleep vs. time in bed measures sleep quality
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Sleep Timing:</Text> Consistent sleep schedule supports circadian health
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                A negative BAI (younger biological age) indicates better autonomic health than your chronological age suggests.
              </Text>
            </View>
          </View>

          {/* Data Quality Note */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              <Text style={styles.qualityText}>
                This score is calculated using real health data from your Apple Watch.
              </Text>
              <Text style={styles.qualityNote}>
                To get accurate Majestic Age scores, ensure your Apple Watch has permission to access heart rate, sleep, and temperature data.
              </Text>
              <Text style={styles.qualityNote}>
                Status: {statusMessage || 'Unknown'} ({validNights || 0} valid nights of data)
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
  errorText: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    marginTop: 50,
  },
});

export { MajesticAgeBreakdownScreen };