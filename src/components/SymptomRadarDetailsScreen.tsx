/**
 * Symptom Radar Details Screen v1.4
 *
 * Detailed view of the Symptom Radar calculation with all sections:
 * 1. Score Visualization (when active/provisional)
 * 2. Interpretation Block (below score)
 * 3. Contributing Factors
 * 4. Input Data
 * 5. Calculation Breakdown
 * 6. Methodology
 */

import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Modal,
  Dimensions,
  TouchableOpacity,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import Svg, { Circle } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem, ListItemWithBar } from './ui/List';
import {
  SymptomRadarData,
  SignalData,
  RadarLevel,
  RadarStatus,
  getInterpretation,
  SIGNAL_WEIGHTS,
  CONFIDENCE_THRESHOLDS,
  DRIVER_THRESHOLD,
} from '../types/symptomRadar';
import { RADAR_COLORS } from './SymptomRadarCard';
import InterpretationBlock from './ui/InterpretationBlock';
import { getSymptomRadarInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';

// ============================================================================
// Props Interface
// ============================================================================

interface SymptomRadarDetailsScreenProps {
  radarData: SymptomRadarData | null;
  visible: boolean;
  onClose: () => void;
}

// ============================================================================
// Color Functions
// ============================================================================

const getAnomalyColor = (anomaly: number): string => {
  if (anomaly < 0.5) return '#00FF88'; // green - normal variation
  if (anomaly < 1.5) return '#FFB800'; // yellow - elevated
  return '#FF3B30'; // red - significant (driver territory)
};

const getRadarScoreColor = (level: RadarLevel): string => {
  switch (level) {
    case 'no_signs':
      return HEALTH_COLORS.text.primary;
    case 'minor_signs':
      return '#F59E0B';
    case 'major_signs':
      return '#DC2626';
  }
};

const getContributionColor = (contribution: number): string => {
  if (contribution < 0.05) return HEALTH_COLORS.text.secondary;
  if (contribution < 0.15) return '#FFB800';
  return '#FF3B30';
};

// ============================================================================
// Helper Functions
// ============================================================================

const formatValue = (value: number | null, decimals: number = 2): string => {
  if (value === null) return 'N/A';
  return value.toFixed(decimals);
};

const getLevelDisplay = (level: RadarLevel): string => {
  switch (level) {
    case 'no_signs':
      return 'No Signs';
    case 'minor_signs':
      return 'Minor Signs';
    case 'major_signs':
      return 'Major Signs';
  }
};

// ============================================================================
// Component
// ============================================================================

const { width } = Dimensions.get('window');

const SymptomRadarDetailsScreen: React.FC<SymptomRadarDetailsScreenProps> = ({
  radarData,
  visible,
  onClose,
}) => {
  // State for new interpretation
  const [signalInterpretation, setSignalInterpretation] = useState<SignalInterpretation | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Load interpretation when radarData changes
  useEffect(() => {
    async function loadInterpretation() {
      if (radarData) {
        const interp = await getSymptomRadarInterpretation({
          radarScore: radarData.radarScore ?? 0,
          radarLevel: radarData.radarLevel,
          status: radarData.status,
          drivers: radarData.drivers,
        });
        setSignalInterpretation(interp);
      }
    }
    loadInterpretation();
  }, [radarData]);

  // Get interpretation text (legacy - used for fallback)
  const interpretation = useMemo(() => {
    if (!radarData) return { title: 'Symptom Radar', text: 'Loading...' };
    return getInterpretation(radarData.status, radarData.radarLevel);
  }, [radarData]);

  // Should show score
  const showScore = useMemo(() => {
    return (
      radarData &&
      (radarData.status === 'active' || radarData.status === 'provisional') &&
      radarData.radarScore !== null
    );
  }, [radarData]);

  // Order signals by contribution (drivers first)
  const orderedSignals = useMemo(() => {
    if (!radarData) return [];
    const drivers = radarData.drivers;
    const driverSignals = radarData.signals.filter(s =>
      drivers.some(d => d.includes(s.code))
    );
    const otherSignals = radarData.signals.filter(
      s => !drivers.some(d => d.includes(s.code))
    );
    return [...driverSignals, ...otherSignals];
  }, [radarData]);

  // Calculate bar fill percentage from signal anomaly
  // 100% fill when anomaly = 0 (healthy), 0% fill when anomaly >= DRIVER_THRESHOLD or unavailable
  const getBarFillFromAnomaly = (signal: SignalData): number => {
    if (!signal.available) return 0;  // Unavailable signals get empty bar
    return Math.max(0, (1 - signal.anomaly / DRIVER_THRESHOLD) * 100);
  };

  // SVG ring constants
  const RING_SIZE = 160;
  const STROKE_WIDTH = 10;
  const radius = (RING_SIZE - STROKE_WIDTH) / 2;
  const centerX = RING_SIZE / 2;
  const centerY = RING_SIZE / 2;
  const circumference = 2 * Math.PI * radius;

  const strokeDashoffset = useMemo(() => {
    if (!radarData?.radarScore) return circumference;
    return circumference - (radarData.radarScore / 100) * circumference;
  }, [radarData?.radarScore, circumference]);

  if (!radarData) {
    return null;
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Symptom Radar Details</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Section 1: Score Visualization (only for active/provisional) */}
          {showScore && (
            <View style={styles.scoreSection}>
              <View style={styles.scoreRingContainer}>
                <Svg width={RING_SIZE} height={RING_SIZE} style={styles.svgContainer}>
                  {/* Background circle */}
                  <Circle
                    cx={centerX}
                    cy={centerY}
                    r={radius}
                    stroke={HEALTH_COLORS.circular.background}
                    strokeWidth={STROKE_WIDTH}
                    fill="none"
                  />
                  {/* Progress arc */}
                  <Circle
                    cx={centerX}
                    cy={centerY}
                    r={radius}
                    stroke={getRadarScoreColor(radarData.radarLevel)}
                    strokeWidth={STROKE_WIDTH}
                    fill="none"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="butt"
                    transform={`rotate(-90 ${centerX} ${centerY})`}
                  />
                </Svg>
                <View style={styles.scoreContent}>
                  <Text
                    style={styles.scoreValue}
                  >
                    {radarData.radarScore}
                  </Text>
                </View>
              </View>
              <Text style={styles.scoreLabel}>Today's Radar Score</Text>
              <Text
                style={[
                  styles.levelBadge,
                  { color: '#0A84FF' },
                ]}
              >
                {getLevelDisplay(radarData.radarLevel)}
              </Text>
              <Text style={styles.confidenceText}>
                Confidence: {radarData.confidenceScore}%
              </Text>
            </View>
          )}

          {/* Section 2: Interpretation Block (below score) */}
          {signalInterpretation ? (
            <InterpretationBlock
              interpretation={signalInterpretation}
              accentColor={getRadarScoreColor(radarData.radarLevel)}
            />
          ) : (
            <View style={styles.interpretationSection}>
              <Text style={styles.interpretationTitle}>{interpretation.title}</Text>
              <Text style={styles.interpretationText}>{interpretation.text}</Text>
            </View>
          )}

          {/* Section 3: Contributing Factors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributing Factors</Text>
            <ListSection>
              {orderedSignals.map(signal => (
                <ListItemWithBar
                  key={signal.code}
                  label={`${signal.name}${signal.isDriver ? ' ⚡' : ''}`}
                  value={
                    signal.value !== null
                      ? `${formatValue(signal.value, signal.code === 'TEMP' ? 1 : 0)} ${signal.unit}`
                      : 'N/A'
                  }
                  barFillPercent={getBarFillFromAnomaly(signal)}
                />
              ))}
            </ListSection>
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
              {/* Section 2C: Input Data */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Input Data</Text>
                <ListSection>
                  {radarData.signals.map(signal => (
                <ListItem
                  key={`input-${signal.code}`}
                  label={signal.name}
                  value={
                    signal.value !== null
                      ? `${formatValue(signal.value)} ${signal.unit}`
                      : 'N/A'
                  }
                />
              ))}
            </ListSection>
            <ListSection>
              {radarData.signals.map(signal => (
                <ListItem
                  key={`baseline-${signal.code}`}
                  label={`${signal.name} Baseline`}
                  value={
                    signal.baseline !== null
                      ? `${formatValue(signal.baseline)} ${signal.unit}`
                      : 'N/A'
                  }
                />
              ))}
            </ListSection>
          </View>

          {/* Section 2D: Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>

            {/* Summary */}
            <ListSection>
              {radarData.signals.map(signal => (
                <ListItem
                  key={`anom-${signal.code}`}
                  label={`${signal.name} Anomaly`}
                  value={formatValue(signal.anomaly)}
                />
              ))}
              <ListItem
                label="IDI (Illness Deviation Index)"
                value={formatValue(radarData.idi.smoothed)}
              />
              <ListItem
                label="Final Radar Score"
                value={radarData.radarScore !== null ? `${radarData.radarScore}` : 'N/A'}
              />
            </ListSection>

            {/* Detailed Component Sections */}
            {radarData.signals
              .filter(s => s.available)
              .map(signal => (
                <View key={`detail-${signal.code}`} style={styles.componentSection}>
                  <Text style={styles.componentSectionTitle}>
                    {signal.name} Component ({(signal.weight * 100).toFixed(0)}% weight)
                  </Text>

                  {/* Baseline Stats */}
                  {signal.baselineStats && (
                    <View style={styles.calculationItem}>
                      <View style={styles.calculationLeft}>
                        <Text style={styles.calculationLabel}>Baseline Stats</Text>
                        <Text style={styles.calculationFormula}>
                          median={formatValue(signal.baselineStats.median)}, MAD=
                          {formatValue(signal.baselineStats.mad)}, RSD=
                          {formatValue(signal.baselineStats.rsd)}
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* A1: Last-night anomaly */}
                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>Last-night anomaly (A1)</Text>
                      <Text style={styles.calculationFormula}>
                        directional(z_lastNight) = directional({formatValue(signal.z_lastNight)})
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.calculationValue,
                        { color: getAnomalyColor(signal.A1 ?? 0) },
                      ]}
                    >
                      {formatValue(signal.A1)}
                    </Text>
                  </View>

                  {/* A2: 3-night trend */}
                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>3-night trend (A2)</Text>
                      <Text style={styles.calculationFormula}>
                        directional(z3) × 0.85 ={' '}
                        {signal.z3 !== null
                          ? `directional(${formatValue(signal.z3)}) × 0.85`
                          : 'N/A (< 3 nights)'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.calculationValue,
                        { color: getAnomalyColor(signal.A2 ?? 0) },
                      ]}
                    >
                      {formatValue(signal.A2)}
                    </Text>
                  </View>

                  {/* A3: Step-change */}
                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>Step-change (A3)</Text>
                      <Text style={styles.calculationFormula}>
                        directional(zΔ) × 0.70 ={' '}
                        {signal.zDelta !== null
                          ? `directional(${formatValue(signal.zDelta)}) × 0.70`
                          : 'N/A (< 7 nights)'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.calculationValue,
                        { color: getAnomalyColor(signal.A3 ?? 0) },
                      ]}
                    >
                      {formatValue(signal.A3)}
                    </Text>
                  </View>

                  {/* Final anomaly */}
                  <View style={[styles.calculationItem, styles.subTotalItem]}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>Anomaly</Text>
                      <Text style={styles.calculationFormula}>
                        max(A1, A2, A3) = max({formatValue(signal.A1)},{' '}
                        {formatValue(signal.A2)}, {formatValue(signal.A3)})
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.calculationValue,
                        { color: getAnomalyColor(signal.anomaly) },
                      ]}
                    >
                      {formatValue(signal.anomaly)}
                    </Text>
                  </View>

                  {/* Contribution */}
                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>Contribution</Text>
                      <Text style={styles.calculationFormula}>
                        weight × anomaly = {formatValue(signal.effectiveWeight)} ×{' '}
                        {formatValue(signal.anomaly)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.calculationValue,
                        { color: getContributionColor(signal.contribution) },
                      ]}
                    >
                      {formatValue(signal.contribution)}
                    </Text>
                  </View>
                </View>
              ))}

            {/* IDI Calculation */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>IDI Calculation</Text>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>IDI Raw</Text>
                  <Text style={styles.calculationFormula}>
                    Σ (weight_i × anomaly_i)
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(radarData.idi.raw)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Yesterday IDI</Text>
                  <Text style={styles.calculationFormula}>
                    {radarData.idi.yesterdayValid
                      ? `Valid: ${formatValue(radarData.idi.yesterdayIDI)}`
                      : 'Not available (no smoothing)'}
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(radarData.idi.yesterdayIDI)}
                </Text>
              </View>

              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>IDI Smoothed</Text>
                  <Text style={styles.calculationFormula}>
                    {radarData.idi.yesterdayValid
                      ? `0.6 × ${formatValue(radarData.idi.raw)} + 0.4 × ${formatValue(
                          radarData.idi.yesterdayIDI
                        )}`
                      : `IDI_raw (no smoothing)`}
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(radarData.idi.smoothed)}
                </Text>
              </View>
            </View>

            {/* Score Mapping */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Score Mapping</Text>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sigmoid Transform</Text>
                  <Text style={styles.calculationFormula}>
                    round(100 × sigmoid(1.2 × (IDI - 1.1)))
                  </Text>
                  <Text style={styles.calculationDetail}>
                    = round(100 × sigmoid(1.2 × ({formatValue(radarData.idi.smoothed)} -
                    1.1)))
                  </Text>
                </View>
                <Text
                  style={[
                    styles.calculationValue,
                    { color: getRadarScoreColor(radarData.radarLevel) },
                  ]}
                >
                  {radarData.radarScore !== null ? radarData.radarScore : 'N/A'}
                </Text>
              </View>

              <View style={[styles.calculationItem, styles.finalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.finalLabel}>Final Classification</Text>
                  <Text style={styles.finalFormula}>
                    {radarData.radarScore !== null
                      ? radarData.radarScore <= 50
                        ? 'Score ≤ 50 → No Signs'
                        : radarData.radarScore <= 75
                        ? '50 < Score ≤ 75 → Minor Signs'
                        : 'Score > 75 → Major Signs'
                      : 'Insufficient data'}
                  </Text>
                </View>
                <Text style={styles.finalValue}>
                  {getLevelDisplay(radarData.radarLevel)}
                </Text>
              </View>
            </View>
          </View>

          {/* Section 2E: Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                Symptom Radar analyzes your recent physiological data to detect unusual
                patterns compared to your personal baseline. It helps identify when your
                body may be under increased strain.
              </Text>

              <Text style={styles.methodologyBullet}>
                • <Text style={styles.methodologyBold}>Baseline Comparison:</Text>{' '}
                Compares today's signals to your recent personal averages (not population
                norms)
              </Text>

              <Text style={styles.methodologyBullet}>
                • <Text style={styles.methodologyBold}>Trend-Aware Detection:</Text>{' '}
                Considers both last-night values and multi-night trends (3-night and
                7-night windows)
              </Text>

              <Text style={styles.methodologyBullet}>
                • <Text style={styles.methodologyBold}>Multi-Signal Analysis:</Text>{' '}
                Considers multiple physiological markers together, not in isolation
                (temperature, heart rate, HRV, respiratory rate, sleep, inactivity)
              </Text>

              <Text style={styles.methodologyBullet}>
                • <Text style={styles.methodologyBold}>Non-Diagnostic:</Text> This signal
                does not diagnose illness or predict health outcomes. It only indicates
                relative strain.
              </Text>

              <Text style={styles.methodologyBullet}>
                • <Text style={styles.methodologyBold}>Data Sources:</Text> Uses sleep
                quality, heart rate variability, resting heart rate, wrist temperature
                (Series 8+), respiratory rate, and activity patterns from Apple HealthKit
              </Text>

              <Text style={styles.methodologyBullet}>
                • <Text style={styles.methodologyBold}>Update Frequency:</Text> Calculated
                daily after main sleep ends
              </Text>

              <Text style={styles.methodologyDisclaimer}>
                Note: Symptom Radar is an educational tool and should not replace
                professional medical advice. This feature does not diagnose illness.
              </Text>
            </View>
          </View>

          {/* Status Info */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Status Information</Text>
            <ListSection>
              <ListItem label="Status" value={radarData.status.replace(/_/g, ' ')} />
              <ListItem label="Valid Nights" value={`${radarData.validNights}`} />
              <ListItem label="Confidence" value={`${radarData.confidenceScore}%`} />
              <ListItem label="Version" value={radarData.calculationVersion} />
              <ListItem
                label="Last Calculated"
                value={new Date(radarData.lastCalculated).toLocaleString()}
              />
            </ListSection>
          </View>
            </>
          )}

          {/* Bottom padding */}
          <View style={{ height: 40 }} />
        </ScrollView>
      </View>
    </Modal>
  );
};

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  interpretationSection: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  interpretationTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  interpretationText: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 20,
  },
  scoreSection: {
    alignItems: 'center',
    paddingVertical: 20,
    marginBottom: 16,
  },
  scoreRingContainer: {
    width: 160,
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  svgContainer: {
    position: 'absolute',
  },
  scoreContent: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  scoreValue: {
    fontSize: 42,
    fontWeight: '600', // Semibold per Majestic Design System
    color: '#FFFFFF', // Always white per design system
  },
  scoreLabel: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    marginTop: 12,
  },
  levelBadge: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 8,
  },
  confidenceText: {
    fontSize: 13,
    color: HEALTH_COLORS.text.muted,
    marginTop: 8,
  },
  section: {
    marginVertical: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  componentSection: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
  },
  componentSectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
  },
  calculationItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  calculationLeft: {
    flex: 1,
    marginRight: 12,
  },
  calculationLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
  },
  calculationFormula: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    marginTop: 2,
    fontFamily: 'Menlo',
  },
  calculationDetail: {
    fontSize: 11,
    color: HEALTH_COLORS.text.muted,
    fontStyle: 'italic',
    marginTop: 2,
  },
  calculationValue: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    minWidth: 50,
    textAlign: 'right',
  },
  subTotalItem: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    marginHorizontal: -16,
    paddingHorizontal: 16,
    borderBottomWidth: 0,
  },
  finalItem: {
    backgroundColor: HEALTH_COLORS.primary,
    marginHorizontal: -16,
    marginBottom: -16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    borderBottomWidth: 0,
  },
  finalLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  finalFormula: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: 2,
  },
  finalValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    minWidth: 80,
    textAlign: 'right',
  },
  methodologyContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
  },
  methodologyText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    lineHeight: 20,
    marginBottom: 16,
  },
  methodologyBullet: {
    fontSize: 13,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 18,
    marginBottom: 12,
    paddingLeft: 8,
  },
  methodologyBold: {
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  methodologyDisclaimer: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    fontStyle: 'italic',
    marginTop: 16,
    lineHeight: 16,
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

export default SymptomRadarDetailsScreen;

