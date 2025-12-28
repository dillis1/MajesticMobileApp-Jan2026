import React, { memo, useMemo, useEffect, useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  Modal, 
  TouchableOpacity,
  Dimensions 
} from 'react-native';
import { 
  StabilityScoreComponents, 
  StabilityBand, 
  StabilityStatus,
  StabilityInstabilityScores 
} from '../types/health';
import { HEALTH_COLORS, STABILITY_BANDS, STABILITY_STATUS_INFO, STABILITY_CONFIG } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem, ListItemWithBar } from './ui/List';
import InterpretationBlock from './ui/InterpretationBlock';
import { getStabilityInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';

interface StabilityScoreDetailsScreenProps {
  visible: boolean;
  onClose: () => void;
  stabilityComponents: StabilityScoreComponents | null;
}

const StabilityScoreDetailsScreen: React.FC<StabilityScoreDetailsScreenProps> = memo(({
  visible,
  onClose,
  stabilityComponents,
}) => {
  // Provide default values when stabilityComponents is null
  const {
    instabilityScores = null,
    instabilityIndex = 0,
    ewmaInstability = 0,
    stabilityScore = 0,
    stabilityBand = 'Variable',
    status = 'collecting_data',
    isProvisional = true,
    validNights30d = 0,
    validNights90d = 0,
    missingNights = 0,
    trend30d = 0,
    trend90d = 0,
    lastCalculated = new Date().toISOString(),
  } = stabilityComponents || {};


  // State for interpretation
  const [interpretation, setInterpretation] = useState<SignalInterpretation | null>(null);

  // Load interpretation when components change
  useEffect(() => {
    async function loadInterpretation() {
      if (stabilityComponents) {
        const interp = await getStabilityInterpretation({
          components: stabilityComponents,
        });
        setInterpretation(interp);
      }
    }
    loadInterpretation();
  }, [stabilityComponents]);

  // Get band information
  const bandInfo = useMemo(() => {
    return STABILITY_BANDS[stabilityBand.toLowerCase()] || STABILITY_BANDS.variable;
  }, [stabilityBand]);

  // Get status information
  const statusInfo = useMemo(() => {
    return STABILITY_STATUS_INFO[status] || STABILITY_STATUS_INFO.collecting_data;
  }, [status]);

  // Format trend indicators
  const trend30dIndicator = useMemo(() => {
    if (trend30d > 0) return '↗️ Improving';
    if (trend30d < 0) return '↘️ Declining';
    return '➡️ Stable';
  }, [trend30d]);

  const trend90dIndicator = useMemo(() => {
    if (trend90d > 0) return '↗️ Improving';
    if (trend90d < 0) return '↘️ Declining';
    return '➡️ Stable';
  }, [trend90d]);

  // Check if there's sufficient data for a stable score (used for some calculations)
  const hasSufficientData = useMemo(() => {
    return instabilityScores != null && status !== 'collecting_data' && validNights30d >= 21;
  }, [instabilityScores, status, validNights30d]);

  // Calculate bar fill percentages for contributing factors
  // Each factor's fill = (1 - instability) * 100, where instability is 0-1
  const barFills = useMemo(() => {
    const stats = stabilityComponents?.data?.windowStats30d;
    if (!stats) return { hrv: 0, rhr: 0, se: 0, stv: 0, swing: 0, orr: 0, msd: 0 };
    
    const thresholds = STABILITY_CONFIG.variabilityThresholds;
    
    // HRV: CV-based instability
    const hrvCV = stats.hrvMedian > 0 ? stats.hrvSD / stats.hrvMedian : 0;
    const hrvInstability = Math.min(hrvCV / thresholds.hrvMaxCV, 1);
    
    // RHR: RSD-based instability  
    const rhrRSD = stats.rhrMedian > 0 ? stats.rhrSD / stats.rhrMedian : 0;
    const rhrInstability = Math.min(rhrRSD / thresholds.rhrMaxRSD, 1);
    
    // Sleep Efficiency: CV-based instability (use seMedian per service)
    const seCV = stats.seMedian > 0 ? stats.seSD / stats.seMedian : 0;
    const seInstability = Math.min(seCV / thresholds.seMaxCV, 1);
    
    // Sleep Timing Variability: direct normalization
    const stvInstability = Math.min(stats.sleepTimingVariability / thresholds.stvMaxMinutes, 1);
    
    // Week-to-Week Swing: logistic transform, then normalize to 0-100%
    // logistic(0) = 0.5, so we normalize: 0.5→100%, 1.0→0%
    const rawSwingInstability = 1 / (1 + Math.exp(-stats.weekToWeekSwing));
    const swingFill = Math.max(0, (1 - (rawSwingInstability - 0.5) * 2) * 100);
    
    // Out-of-Range Nights: fraction-based
    const orrInstability = Math.min(stats.orr30 / thresholds.orrMaxFraction, 1);
    
    // Multi-Signal Disruptions: fraction-based
    const msdInstability = Math.min(stats.msd30 / thresholds.msdMaxFraction, 1);
    
    return {
      hrv: (1 - hrvInstability) * 100,
      rhr: (1 - rhrInstability) * 100,
      se: (1 - seInstability) * 100,
      stv: (1 - stvInstability) * 100,
      swing: swingFill,  // Already normalized
      orr: (1 - orrInstability) * 100,
      msd: (1 - msdInstability) * 100,
    };
  }, [stabilityComponents]);

  // Helper function to format instability score value
  // Shows actual values if they exist, regardless of whether there's "sufficient" data for a stable score
  const formatInstabilityValue = (value: number | null | undefined, weight: number) => {
    if (value == null || (typeof value === 'number' && isNaN(value))) {
      return `N/A (weight: ${(weight * 100).toFixed(0)}%)`;
    }
    return `${(value * 100).toFixed(1)}% (weight: ${(weight * 100).toFixed(0)}%)`;
  };

  // Helper function to format calculation breakdown value
  // Shows actual values if they exist, regardless of whether there's "sufficient" data for a stable score
  const formatCalculationValue = (value: number | null | undefined): string => {
    if (value == null || (typeof value === 'number' && isNaN(value))) {
      return 'N/A';
    }
    return value.toFixed(3);
  };

  // Helper function to get component color with null safety
  const getComponentColorSafe = (value: number | null | undefined) => {
    if (value == null) {
      return HEALTH_COLORS.text.secondary;
    }
    return getComponentColor(value * 100);
  };

  // Helper functions for color coding
  const getComponentColor = (value: number) => {
    // For instability scores, lower is better (more stable)
    if (value < 30) return HEALTH_COLORS.stability.stable;
    if (value < 60) return HEALTH_COLORS.stability.watchlist;
    return HEALTH_COLORS.stability.variable;
  };

  const getStabilityColor = (score: number) => {
    if (score >= 80) return HEALTH_COLORS.stability.stable;
    if (score >= 60) return HEALTH_COLORS.stability.watchlist;
    return HEALTH_COLORS.stability.variable;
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
          <Text style={styles.headerTitle}>Health Stability Monitor</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Score Overview */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{stabilityScore}</Text>
              <Text style={styles.scoreUnit}>%</Text>
            </View>
            
            <View style={styles.bandContainer}>
              <View style={[styles.bandIndicator, { backgroundColor: bandInfo.color }]} />
              <Text style={[styles.bandText, { color: bandInfo.color }]}>
                {stabilityBand}
              </Text>
            </View>
            
            <Text style={styles.bandDescription}>
              {bandInfo.meaning}
            </Text>
          </View>

          {/* Interpretation Block */}
          {interpretation && (
            <InterpretationBlock
              interpretation={interpretation}
              accentColor={bandInfo.color}
            />
          )}

          {/* Contributing Factors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributing Factors</Text>
            <ListSection>
              <ListItemWithBar
                label="Heart Rate Variability (22%)"
                value={
                  stabilityComponents?.data?.windowStats30d?.hrvMedian > 0
                    ? `${stabilityComponents.data.windowStats30d.hrvMedian.toFixed(1)} ± ${stabilityComponents.data.windowStats30d.hrvSD.toFixed(1)} ms`
                    : 'N/A'
                }
                barFillPercent={barFills.hrv}
              />
              <ListItemWithBar
                label="Resting Heart Rate (18%)"
                value={
                  stabilityComponents?.data?.windowStats30d?.rhrMedian > 0
                    ? `${stabilityComponents.data.windowStats30d.rhrMedian.toFixed(1)} ± ${stabilityComponents.data.windowStats30d.rhrSD.toFixed(1)} bpm`
                    : 'N/A'
                }
                barFillPercent={barFills.rhr}
              />
              <ListItemWithBar
                label="Efficiency (14%)"
                value={
                  stabilityComponents?.data?.windowStats30d?.seMean != null && stabilityComponents.data.windowStats30d.seMean > 0
                    ? `${stabilityComponents.data.windowStats30d.seMean.toFixed(1)} ± ${stabilityComponents.data.windowStats30d.seSD.toFixed(1)}%`
                    : 'N/A'
                }
                barFillPercent={barFills.se}
              />
              <ListItemWithBar
                label="Timing (14%)"
                value={
                  stabilityComponents?.data?.windowStats30d?.sleepTimingVariability != null
                    ? `${stabilityComponents.data.windowStats30d.sleepTimingVariability.toFixed(0)} min`
                    : 'N/A'
                }
                barFillPercent={barFills.stv}
              />
              <ListItemWithBar
                label="Week-to-Week (10%)"
                value={
                  stabilityComponents?.data?.windowStats30d?.weekToWeekSwing != null
                    ? `${stabilityComponents.data.windowStats30d.weekToWeekSwing.toFixed(2)}`
                    : 'N/A'
                }
                barFillPercent={barFills.swing}
              />
              <ListItemWithBar
                label="Out-of-Range (12%)"
                value={
                  stabilityComponents?.data?.windowStats30d?.outOfRangeNights != null
                    ? `${stabilityComponents.data.windowStats30d.outOfRangeNights} / ${stabilityComponents.data.windowStats30d.validNights || 0} nights`
                    : 'N/A'
                }
                barFillPercent={barFills.orr}
              />
              <ListItemWithBar
                label="Disruptions (10%)"
                value={
                  stabilityComponents?.data?.windowStats30d?.multiSignalDisruptions != null
                    ? `${stabilityComponents.data.windowStats30d.multiSignalDisruptions} / ${stabilityComponents.data.windowStats30d.validNights || 0} nights`
                    : 'N/A'
                }
                barFillPercent={barFills.msd}
              />
            </ListSection>
          </View>

          {/* Status Information */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Status</Text>
            <View style={styles.statusCard}>
              <Text style={[styles.statusMessage, { color: statusInfo.color }]}>
                {statusInfo.message}
              </Text>
              <Text style={styles.statusDescription}>
                {statusInfo.description}
              </Text>
              
              {isProvisional && (
                <View style={styles.provisionalBadge}>
                  <Text style={styles.provisionalText}>Provisional Score</Text>
                </View>
              )}
            </View>
          </View>

          {/* Input Data */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Input Data</Text>
            <View style={styles.dataCard}>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>30-Day Window</Text>
                <Text style={styles.dataValue}>{validNights30d}/30 nights</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>90-Day Window</Text>
                <Text style={styles.dataValue}>{validNights90d}/90 nights</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Missing Nights</Text>
                <Text style={styles.dataValue}>{missingNights}</Text>
              </View>
              {stabilityComponents?.data?.windowStats30d && (
                <>
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>HRV (30d median)</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.windowStats30d.hrvMedian > 0
                        ? `${stabilityComponents.data.windowStats30d.hrvMedian.toFixed(1)} ms`
                        : 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>HRV (baseline mean)</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.personalBaselines?.hrvMean > 0
                        ? `${stabilityComponents.data.personalBaselines.hrvMean.toFixed(1)} ms`
                        : 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>RHR (30d median)</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.windowStats30d.rhrMedian > 0
                        ? `${stabilityComponents.data.windowStats30d.rhrMedian.toFixed(1)} bpm`
                        : 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>RHR (baseline mean)</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.personalBaselines?.rhrMean > 0
                        ? `${stabilityComponents.data.personalBaselines.rhrMean.toFixed(1)} bpm`
                        : 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>Sleep Efficiency (30d mean)</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.windowStats30d.seMean != null && stabilityComponents.data.windowStats30d.seMean > 0
                        ? `${stabilityComponents.data.windowStats30d.seMean.toFixed(1)}%`
                        : 'N/A'}
                    </Text>
                  </View>
                </>
              )}
              {stabilityComponents?.data?.nights30d && (
                <>
                  <View style={styles.dataRow}>
                    <Text style={styles.dataLabel}>Nights with HRV data</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.nights30d.filter(n => n.hrv > 0).length} / {stabilityComponents.data.nights30d.length}
                    </Text>
                  </View>
                  {stabilityComponents.data.nights30d.filter(n => n.hrv > 0).length > 0 && (
                    <View style={styles.dataRow}>
                      <Text style={styles.dataLabel}>Latest HRV</Text>
                      <Text style={styles.dataValue}>
                        {(() => {
                          const nightsWithHRV = stabilityComponents.data.nights30d.filter(n => n.hrv > 0);
                          if (nightsWithHRV.length > 0) {
                            // Get the most recent night with HRV
                            const latest = nightsWithHRV.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
                            return `${latest.hrv.toFixed(1)} ms (${new Date(latest.date).toLocaleDateString()})`;
                          }
                          return 'N/A';
                        })()}
                      </Text>
                    </View>
                  )}
                </>
              )}
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Last Updated</Text>
                <Text style={styles.dataValue}>
                  {new Date(lastCalculated).toLocaleDateString()}
                </Text>
              </View>
            </View>
          </View>

          {/* Trends */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Trends</Text>
            <View style={styles.trendsCard}>
              <View style={styles.trendRow}>
                <Text style={styles.trendLabel}>30-Day Trend</Text>
                <Text style={styles.trendValue}>{trend30dIndicator}</Text>
              </View>
              <View style={styles.trendRow}>
                <Text style={styles.trendLabel}>90-Day Trend</Text>
                <Text style={styles.trendValue}>{trend90dIndicator}</Text>
              </View>
            </View>
          </View>

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>

            {/* Summary */}
            <ListSection>
              <ListItem label="Instability Index" value={formatCalculationValue(instabilityIndex)} />
              <ListItem label="EWMA Smoothed" value={formatCalculationValue(ewmaInstability)} />
              <ListItem label="Final Stability Score" value={`${stabilityScore}%`} />
            </ListSection>

            {/* Detailed Steps */}
            {/* Instability Scores Component */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Instability Scores (0-1 scale)</Text>
              
              {/* HRV Variability */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>HRV Variability (22%)</Text>
                  <Text style={styles.calculationFormula}>
                    min(CV / 0.25, 1) where CV = SD / median
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Coefficient of variation of HRV values
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColorSafe(instabilityScores?.hrvVariability) }
                ]}>
                  {formatCalculationValue(instabilityScores?.hrvVariability)}
                </Text>
              </View>

              {/* RHR Variability */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>RHR Variability (18%)</Text>
                  <Text style={styles.calculationFormula}>
                    min(RSD / 0.10, 1) where RSD = SD / median
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Relative standard deviation of RHR values
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColorSafe(instabilityScores?.rhrVariability) }
                ]}>
                  {formatCalculationValue(instabilityScores?.rhrVariability)}
                </Text>
              </View>

              {/* Sleep Efficiency Variability */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Efficiency Variability (14%)</Text>
                  <Text style={styles.calculationFormula}>
                    min(CV / 0.15, 1) where CV = SD / median
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Coefficient of variation of sleep efficiency
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColorSafe(instabilityScores?.seVariability) }
                ]}>
                  {formatCalculationValue(instabilityScores?.seVariability)}
                </Text>
              </View>

              {/* Sleep Timing Variability */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Timing Variability (14%)</Text>
                  <Text style={styles.calculationFormula}>
                    min(STV / 90, 1) where STV = MAD of sleep onset & wake times
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Median absolute deviation of sleep timing in minutes
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColorSafe(instabilityScores?.sleepTimingVariability) }
                ]}>
                  {formatCalculationValue(instabilityScores?.sleepTimingVariability)}
                </Text>
              </View>

              {/* Week-to-Week Swing */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Week-to-Week Swing (10%)</Text>
                  <Text style={styles.calculationFormula}>
                    logistic_transform(SD of weekly means)
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Standard deviation of weekly HRV/RHR averages
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColorSafe(instabilityScores?.weekToWeekSwing) }
                ]}>
                  {formatCalculationValue(instabilityScores?.weekToWeekSwing)}
                </Text>
                  </View>

              {/* Out-of-Range Nights */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Out-of-Range Nights (12%)</Text>
                  <Text style={styles.calculationFormula}>
                    min(ORR / 0.30, 1) where ORR = fraction of nights with |z| {'>'} 1.5
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Fraction of nights with metrics outside normal range
                  </Text>
                    </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColorSafe(instabilityScores?.outOfRangeNights) }
                ]}>
                  {formatCalculationValue(instabilityScores?.outOfRangeNights)}
                    </Text>
                  </View>

              {/* Multi-Signal Disruptions */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Multi-Signal Disruptions (10%)</Text>
                  <Text style={styles.calculationFormula}>
                    min(MSD / 0.15, 1) where MSD = fraction of nights with ≥2 signals out of range
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Fraction of nights with multiple metrics disrupted
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColorSafe(instabilityScores?.multiSignalDisruptions) }
                ]}>
                  {formatCalculationValue(instabilityScores?.multiSignalDisruptions)}
                </Text>
              </View>
            </View>

            {/* Instability Index */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Weighted Instability Index</Text>
              
              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Instability Index</Text>
                  <Text style={styles.calculationFormula}>
                    {hasSufficientData && instabilityScores ? (
                      `0.22 × ${formatCalculationValue(instabilityScores.hrvVariability)} + 0.18 × ${formatCalculationValue(instabilityScores.rhrVariability)} + 0.14 × ${formatCalculationValue(instabilityScores.seVariability)} + 0.14 × ${formatCalculationValue(instabilityScores.sleepTimingVariability)} + 0.10 × ${formatCalculationValue(instabilityScores.weekToWeekSwing)} + 0.12 × ${formatCalculationValue(instabilityScores.outOfRangeNights)} + 0.10 × ${formatCalculationValue(instabilityScores.multiSignalDisruptions)}`
                    ) : (
                      'Weighted sum of all instability components (insufficient data)'
                    )}
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Weighted sum of all instability components
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: hasSufficientData ? getComponentColor((1 - instabilityIndex) * 100) : HEALTH_COLORS.text.secondary }
                ]}>
                  {formatCalculationValue(instabilityIndex)}
                </Text>
              </View>
            </View>

            {/* EWMA Smoothing */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>EWMA Smoothing</Text>
              
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>EWMA Smoothed Instability</Text>
                  <Text style={styles.calculationFormula}>
                    EWMA(I, α = 0.15) = α × current + (1 - α) × previous
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Exponentially weighted moving average for temporal smoothing
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: hasSufficientData ? getComponentColor((1 - ewmaInstability) * 100) : HEALTH_COLORS.text.secondary }
                ]}>
                  {formatCalculationValue(ewmaInstability)}
                </Text>
              </View>
            </View>

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Stability Score</Text>
                <Text style={styles.finalFormula}>
                  {hasSufficientData ? (
                    `100 × (1 - ${formatCalculationValue(ewmaInstability)}) = ${stabilityScore}%`
                  ) : (
                    'Insufficient data for calculation'
                  )}
                </Text>
                <Text style={styles.calculationDetail}>
                  Higher score = more stable patterns
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getStabilityColor(stabilityScore) }
              ]}>
                {stabilityScore}
              </Text>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                The stability score measures the consistency of your physiological patterns over time:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>HRV Variability (22%):</Text> Consistency of heart rate variability measurements
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>RHR Variability (18%):</Text> Consistency of resting heart rate values
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Sleep Efficiency (14%):</Text> Consistency of sleep efficiency percentages
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Sleep Timing (14%):</Text> Consistency of sleep onset and wake times
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Week-to-Week Swing (10%):</Text> Variability between weekly averages
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Out-of-Range Nights (12%):</Text> Frequency of nights with metrics outside normal range
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Multi-Signal Disruptions (10%):</Text> Frequency of nights with multiple disrupted metrics
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                The score uses robust statistics (MAD-based) and EWMA smoothing to provide a stable, reliable measure of physiological consistency. Higher scores indicate more stable patterns, which often correlate with better recovery and readiness.
            </Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
});

const { width } = Dimensions.get('window');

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
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  
  // Score Section
  scoreSection: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 16,
  },
  scoreValue: {
    fontSize: 64,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
  },
  scoreUnit: {
    fontSize: 24,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginLeft: 4,
  },
  bandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  bandIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 8,
  },
  bandText: {
    fontSize: 16,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  bandDescription: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 20,
  },

  // Section Styles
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
  componentSection: {
    marginBottom: 20,
  },
  componentSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 8,
  },
  calculationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  subTotalItem: {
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
    marginTop: 8,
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
  
  // Status Section
  statusSection: {
    marginBottom: 8,
  },
  statusCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  statusMessage: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  statusDescription: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
  provisionalBadge: {
    backgroundColor: HEALTH_COLORS.stability.watchlist,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  provisionalText: {
    fontSize: 12,
    fontWeight: '600',
    color: HEALTH_COLORS.background,
  },

  // Data Section
  dataSection: {
    marginBottom: 8,
  },
  dataCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  dataRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  dataLabel: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
  },
  dataValue: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },

  // Trends Section
  trendsSection: {
    marginBottom: 8,
  },
  trendsCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  trendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  trendLabel: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
  },
  trendValue: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },

  // Breakdown Section
  breakdownSection: {
    marginBottom: 8,
  },
  breakdownCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  breakdownRow: {
    marginBottom: 16,
  },
  breakdownLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  breakdownLabel: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '500',
  },
  breakdownWeight: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    marginLeft: 8,
  },
  breakdownValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  breakdownBarContainer: {
    flex: 1,
    height: 8,
    backgroundColor: HEALTH_COLORS.circular.background,
    borderRadius: 4,
    marginRight: 12,
  },
  breakdownBar: {
    height: '100%',
    borderRadius: 4,
  },
  breakdownValue: {
    fontSize: 14,
    fontWeight: '600',
    minWidth: 40,
    textAlign: 'right',
  },

  // Calculation Section
  calculationSection: {
    marginBottom: 8,
  },
  calculationCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  calculationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  calculationLabel: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
  },
  calculationValue: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
    flex: 1,
    marginLeft: 16,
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

  // Empty State
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});

export default StabilityScoreDetailsScreen;
