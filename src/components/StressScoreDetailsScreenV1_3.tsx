import React, { useState, useEffect, useMemo, useRef } from 'react';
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
import Button from './ui/Button';
import { ListSection, ListItem } from './ui/List';
import { StressData } from '../services/StressService';
import StressScoreChart from './StressScoreChart';
import { StressScoreHistoryService, StressScoreHistoryEntry } from '../services/StressScoreHistoryService';
import { StressServiceV1_3, StressV1_3State } from '../services/StressServiceV1_3';

interface StressScoreDetailsScreenV1_3Props {
  stressData: StressData;
  visible: boolean;
  onClose: () => void;
  v1_3State?: StressV1_3State | null;
  onStateUpdate?: (newState: StressV1_3State) => void;
}

const { width } = Dimensions.get('window');

const StressScoreDetailsScreenV1_3: React.FC<StressScoreDetailsScreenV1_3Props> = ({
  stressData,
  visible,
  onClose,
  v1_3State: propV1_3State,
  onStateUpdate,
}) => {
  const { stressScore, heartRate, hrv, temperature, steps, isRealData } = stressData;
  const [history, setHistory] = useState<StressScoreHistoryEntry[]>([]);
  const [localV1_3State, setLocalV1_3State] = useState<StressV1_3State | null>(null);
  const lastUpdateRef = useRef<string>('');
  
  // Use prop state if provided, otherwise use local state
  const v1_3State = propV1_3State ?? localV1_3State;
  const setV1_3State = onStateUpdate ?? setLocalV1_3State;

  // Load history when screen becomes visible
  useEffect(() => {
    if (visible) {
      const loadHistory = async () => {
        const historyData = await StressScoreHistoryService.getHistoryForRange(30);
        setHistory(historyData);
      };
      loadHistory();
    }
  }, [visible]);

  // Initialize v1.3 state on mount (only if not provided as prop)
  useEffect(() => {
    if (!v1_3State && !propV1_3State) {
      // Initialize with reasonable defaults
      const initialState = StressServiceV1_3.initializeState(
        heartRate > 0 ? heartRate - 10 : 60, // Estimate resting HR
        hrv > 0 ? hrv : 35 // Estimate RMSSD baseline
      );
      setV1_3State(initialState);
    }
  }, [propV1_3State, heartRate, hrv, setV1_3State]);

  // Calculate v1.3 stress breakdown with 3-day rolling baseline
  const v1_3Calculation = useMemo(() => {
    if (!v1_3State) return null;

    const inputs = StressServiceV1_3.convertToV1_3Inputs(
      heartRate,
      hrv,
      temperature,
      steps,
      true // Assume awake for display
    );

    const { result } = StressServiceV1_3.calculateStressV1_3(inputs, v1_3State);
    return result;
  }, [v1_3State, heartRate, hrv, temperature, steps]);

  // Update state when calculation inputs change to accumulate baselines
  // Use a ref to prevent infinite loops by tracking what we've already updated
  useEffect(() => {
    if (!v1_3State || !visible) return;

    // Create a unique key for this update to prevent duplicate updates
    const updateKey = `${heartRate}-${hrv}-${temperature}-${steps}`;
    if (lastUpdateRef.current === updateKey) {
      return; // Already updated for these inputs
    }

    const inputs = StressServiceV1_3.convertToV1_3Inputs(
      heartRate,
      hrv,
      temperature,
      steps,
      true
    );

    const { newState } = StressServiceV1_3.calculateStressV1_3(inputs, v1_3State);
    lastUpdateRef.current = updateKey;
    setV1_3State(newState);
  }, [visible, heartRate, hrv, temperature, steps, v1_3State, setV1_3State]);

  // Get calculation breakdown for display
  const getStressCalculationBreakdown = () => {
    if (!v1_3Calculation) {
      // Fallback to simple calculation if v1.3 not ready
      return {
        HR_ratio: 0,
        h: 0,
        v: 0,
        tC: 0,
        S_raw: 0,
        median: 0,
        iqr: 0,
        z: 0,
        L: 0,
        S_scaled: stressScore,
        S_smoothed: stressScore,
        gated: false,
        gateReason: undefined,
        HR_baseline: 0,
        RMSSD_baseline: 0,
        dataPointsUsed: 0,
      };
    }

    const { breakdown, S_raw, S_scaled, S_smoothed, gated, gateReason } = v1_3Calculation;

    return {
      HR_ratio: breakdown.HR_ratio,
      h: breakdown.h,
      v: breakdown.v,
      tC: breakdown.tC,
      S_raw,
      median: breakdown.median,
      iqr: breakdown.iqr,
      z: breakdown.z,
      L: breakdown.L,
      S_scaled,
      S_smoothed,
      gated,
      gateReason,
      HR_baseline: breakdown.HR_baseline,
      RMSSD_baseline: breakdown.RMSSD_baseline,
      dataPointsUsed: breakdown.dataPointsUsed,
    };
  };

  const calculation = getStressCalculationBreakdown();

  const getStressColor = (value: number) => {
    if (value >= 75) return '#FF3B30'; // Stressed
    if (value >= 50) return '#FFB800'; // Engaged
    if (value >= 25) return '#00D4FF'; // Calm
    return '#00FF88'; // Recovered
  };

  const getStressStatus = (value: number) => {
    if (value >= 75) return 'Stressed';
    if (value >= 50) return 'Engaged';
    if (value >= 25) return 'Calm';
    return 'Recovered';
  };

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

  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const getComponentColor = (value: number, isPositive: boolean = false) => {
    if (value === 0) return HEALTH_COLORS.text.secondary;
    if (isPositive) {
      return value > 0 ? '#FF3B30' : '#00FF88'; // Red for higher stress, green for lower
    }
    return value > 0 ? '#FF3B30' : '#00FF88';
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
          <Text style={styles.title}>Stress Score Details v1.3</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>
                {calculation ? Math.round(calculation.S_smoothed) : stressScore}
              </Text>
              <Text style={styles.scoreUnit}>/100</Text>
            </View>
            <Text style={[styles.scoreStatus, { color: getStressColor(calculation ? calculation.S_smoothed : stressScore) }]}>
              {getStressStatus(calculation ? calculation.S_smoothed : stressScore)}
            </Text>
            {getDataQualityBadge()}
          </View>

          {/* Stress Score Trend */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Trend Over Time</Text>
            <StressScoreChart history={history} showTrendline={true} />
          </View>

          {/* Input Data */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Input Data</Text>
            <ListSection>
              <ListItem label="Heart Rate" value={`${heartRate} bpm`} />
              <ListItem label="HRV" value={`${formatValue(hrv)} ms`} />
              <ListItem label="Temperature" value={`${formatValue(temperature, 1)}°C`} />
              <ListItem label="Steps" value={`${steps.toLocaleString()}`} />
            </ListSection>
          </View>

          {/* Calculation Breakdown - v1.3 with 3-day rolling baseline */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown (v1.3 - 3-Day Rolling Baseline)</Text>

            {calculation.gated && (
              <View style={styles.gatedWarning}>
                <Text style={styles.gatedText}>
                  ⚠️ Calculation gated: {calculation.gateReason === 'asleep' ? 'User is asleep' : 'Motion detected'}
                </Text>
                <Text style={styles.gatedSubtext}>
                  Stress is only calculated while awake and still.
                </Text>
              </View>
            )}

            {/* Dynamic Baselines - 3-Day Rolling Median */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>3-Day Rolling Baselines (Median)</Text>
              {(v1_3State || calculation) && (
                <ListSection>
                  <ListItem 
                    label="HR Baseline" 
                    value={
                      calculation?.breakdown?.HR_baseline 
                        ? `${formatValue(calculation.breakdown.HR_baseline, 1)} bpm`
                        : v1_3State?.baselines?.HR_baseline 
                        ? `${formatValue(v1_3State.baselines.HR_baseline, 1)} bpm`
                        : 'Initializing...'
                    } 
                  />
                  <ListItem 
                    label="RMSSD Baseline" 
                    value={
                      calculation?.breakdown?.RMSSD_baseline 
                        ? `${formatValue(calculation.breakdown.RMSSD_baseline, 1)} ms`
                        : v1_3State?.baselines?.RMSSD_baseline 
                        ? `${formatValue(v1_3State.baselines.RMSSD_baseline, 1)} ms`
                        : 'Initializing...'
                    } 
                  />
                  {calculation && (
                    <ListItem 
                      label="Data Points Used" 
                      value={`${calculation.dataPointsUsed} points (last 3 days)`} 
                    />
                  )}
                </ListSection>
              )}
            </View>

            {/* Physiological Feature Transforms */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>Physiological Features</Text>
              
              {/* Heart Rate Stress (nonlinear) */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Heart Rate Stress (h)</Text>
                  <Text style={styles.calculationFormula}>
                    HR_ratio = (HR_now - HR_baseline) / HR_baseline
                  </Text>
                  <Text style={styles.calculationFormula}>
                    h = sigmoid(4 × HR_ratio)
                  </Text>
                  <Text style={styles.calculationDetail}>
                    HR_ratio: {formatValue(calculation.HR_ratio, 3)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.h) }
                ]}>
                  {formatValue(calculation.h, 3)}
                </Text>
              </View>

              {/* RMSSD Collapse Stress */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>RMSSD Collapse (v)</Text>
                  <Text style={styles.calculationFormula}>
                    v = max(0, -ln(RMSSD_5min / RMSSD_baseline))
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Lower RMSSD relative to baseline = higher stress
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.v) }
                ]}>
                  {formatValue(calculation.v, 3)}
                </Text>
              </View>

              {/* Temperature Stress */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Temperature Stress (tC)</Text>
                  <Text style={styles.calculationFormula}>
                    tC = max(0, Temp_base - Temp_now)
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Peripheral cooling = sympathetic activation
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.tC) }
                ]}>
                  {formatValue(calculation.tC, 3)}
                </Text>
              </View>
            </View>

            {/* Raw Physiological Stress Index */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>Raw Stress Index</Text>
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>S_raw</Text>
                  <Text style={styles.calculationFormula}>
                    S_raw = 26×v + 12×h + 3×tC
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Weighted sum: RMSSD (26) + HR (12) + Temp (3)
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.S_raw, 2)}
                </Text>
              </View>
            </View>

            {/* Daily Relative Normalization */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>Daily Normalization</Text>
              
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Median (p50)</Text>
                  <Text style={styles.calculationFormula}>
                    Median of daily raw values
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.median, 2)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>IQR</Text>
                  <Text style={styles.calculationFormula}>
                    Interquartile range (p75 - p25)
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.iqr, 2)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Z-Score</Text>
                  <Text style={styles.calculationFormula}>
                    z = (S_raw - median) / IQR
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.z, 3)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Logistic Transform (L)</Text>
                  <Text style={styles.calculationFormula}>
                    L = 1 / (1 + e^(-1.4 × z))
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.L, 3)}
                </Text>
              </View>

              <View style={[styles.calculationItem, styles.totalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>S_scaled</Text>
                  <Text style={styles.calculationFormula}>
                    S_scaled = 100 × L
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.S_scaled, 1)}
                </Text>
              </View>
            </View>

            {/* Asymmetric Smoothing */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>Asymmetric Smoothing</Text>
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Smoothing</Text>
                  <Text style={styles.calculationFormula}>
                    If S_scaled {'>'} prevScore: α = 0.10 (slow rise)
                  </Text>
                  <Text style={styles.calculationFormula}>
                    If S_scaled {'<'} prevScore: α = 0.20 (fast recovery)
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Stress rises slowly, recovers faster
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  α = {calculation.S_scaled > (v1_3State?.prevScore || 0) ? '0.10' : '0.20'}
                </Text>
              </View>
            </View>

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Stress Score (S_smoothed)</Text>
                <Text style={styles.finalFormula}>
                  Asymmetrically smoothed, clamped to [0, 100]
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getStressColor(calculation.S_smoothed) }
              ]}>
                {Math.round(calculation.S_smoothed)}
              </Text>
            </View>
          </View>

          {/* Methodology - v1.3 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology (v1.3 - 3-Day Rolling Baseline)</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                v1.3 produces a continuous 0–100 stress score with 3-day rolling median baselines:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Stress is relative:</Text> Normalized daily using percentile-based scaling
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>3-day rolling baselines:</Text> HR and RMSSD baselines calculated as median of last 3 days (72 hours) of data
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>More responsive:</Text> Baselines adapt faster to recent changes compared to EMA approach
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>RMSSD collapse:</Text> Primary driver - lower RMSSD relative to baseline indicates stress
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>HR elevation:</Text> Nonlinear sigmoid transform captures sympathetic activation
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Temperature drop:</Text> Peripheral cooling indicates stress response
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Awake-only:</Text> Stress calculated only while awake (no sleep contamination)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Motion gating:</Text> Suppressed during movement (motionIndex ≥ 0.20)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Asymmetric smoothing:</Text> Stress rises slowly (α=0.10), recovers faster (α=0.20)
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                The score uses daily percentile normalization (median ≈ 50) with an S-curve transform. Baselines are calculated from the median of all data points in the last 3 days, making them more responsive to recent physiological changes.
              </Text>
            </View>
          </View>

          {/* Data Quality Note */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              <Text style={styles.qualityText}>
                {isRealData 
                  ? "✅ This score is based on real physiological data from your device."
                  : "⚠️ This score uses sample data as real measurements were not available."
                }
              </Text>
              {!isRealData && (
                <Text style={styles.qualityNote}>
                  To get accurate stress scores, ensure your device has permission to access heart rate, HRV, and other health metrics.
                </Text>
              )}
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
    fontSize: 16,
    fontWeight: '600',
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
  subsection: {
    marginBottom: 24,
  },
  subsectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    marginTop: 8,
  },
  gatedWarning: {
    backgroundColor: HEALTH_COLORS.warning + '20',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: HEALTH_COLORS.warning,
  },
  gatedText: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  gatedSubtext: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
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
  totalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    borderRadius: 0,
    borderBottomColor: HEALTH_COLORS.text.secondary,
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

export default StressScoreDetailsScreenV1_3;


