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
import { HEALTH_COLORS, STABILITY_BANDS, STABILITY_STATUS_INFO } from '../constants/healthConstants';
import { StabilityScoreComponents, StabilityBand } from '../types/health';

interface StabilityMetricScreenProps {
  stabilityComponents: StabilityScoreComponents;
  visible: boolean;
  onClose: () => void;
}

const { width } = Dimensions.get('window');

const StabilityMetricScreen: React.FC<StabilityMetricScreenProps> = ({
  stabilityComponents,
  visible,
  onClose,
}) => {
  // Handle case when no stability data is available
  if (!stabilityComponents) {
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
            <Text style={styles.title}>Stability Score Details</Text>
            <View style={styles.placeholder} />
          </View>

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* No Data State */}
            <View style={styles.noDataSection}>
              <Text style={styles.noDataTitle}>No Stability Data Available</Text>
              <Text style={styles.noDataMessage}>
                Load sample data in the Sample Data screen to view your stability metrics.
              </Text>
              <Text style={styles.noDataSubtext}>
                Stability metrics require historical health data to calculate your physiological consistency over time.
              </Text>
            </View>
          </ScrollView>
        </View>
      </Modal>
    );
  }

  const {
    stabilityScore,
    stabilityBand,
    status,
    isProvisional,
    validNights30d,
    validNights90d,
    missingNights,
    trend30d,
    trend90d,
    instabilityScores,
    instabilityIndex,
    ewmaInstability,
    lastCalculated,
  } = stabilityComponents;

  // Get band information
  const bandInfo = STABILITY_BANDS[stabilityBand.toLowerCase()] || STABILITY_BANDS.variable;
  const statusInfo = STABILITY_STATUS_INFO[status] || STABILITY_STATUS_INFO.collecting_data;

  // Format trend indicators
  const trend30dIndicator = trend30d > 0 ? '↗️ Improving' : trend30d < 0 ? '↘️ Declining' : '➡️ Stable';
  const trend90dIndicator = trend90d > 0 ? '↗️ Improving' : trend90d < 0 ? '↘️ Declining' : '➡️ Stable';

  // Helper function to format instability score value (same as StabilityScoreDetailsScreen)
  const formatInstabilityValue = (value: number | null | undefined, weight: number) => {
    if (value == null || (typeof value === 'number' && isNaN(value))) {
      return `N/A (weight: ${(weight * 100).toFixed(0)}%)`;
    }
    return `${(value * 100).toFixed(1)}% (weight: ${(weight * 100).toFixed(0)}%)`;
  };

  // Format instability scores for display with null safety
  const instabilityScoreItems = [
    { label: 'HRV Variability', value: instabilityScores?.hrvVariability ?? null, weight: 0.22 },
    { label: 'RHR Variability', value: instabilityScores?.rhrVariability ?? null, weight: 0.18 },
    { label: 'Sleep Efficiency', value: instabilityScores?.seVariability ?? null, weight: 0.14 },
    { label: 'Sleep Timing', value: instabilityScores?.sleepTimingVariability ?? null, weight: 0.14 },
    { label: 'Week-to-Week Swing', value: instabilityScores?.weekToWeekSwing ?? null, weight: 0.10 },
    { label: 'Out-of-Range Nights', value: instabilityScores?.outOfRangeNights ?? null, weight: 0.12 },
    { label: 'Multi-Signal Disruptions', value: instabilityScores?.multiSignalDisruptions ?? null, weight: 0.10 },
  ].map(score => ({
    ...score,
    percentage: score.value != null && !isNaN(score.value) ? Math.round(score.value * 100) : 0,
    color: score.value != null && !isNaN(score.value) 
      ? (score.value < 0.3 ? HEALTH_COLORS.stability.stable : 
         score.value < 0.6 ? HEALTH_COLORS.stability.watchlist : 
         HEALTH_COLORS.stability.variable)
      : HEALTH_COLORS.text.secondary,
    formattedValue: formatInstabilityValue(score.value, score.weight),
  }));

  const getStabilityColor = (score: number) => {
    if (score >= 80) return HEALTH_COLORS.stability.stable;
    if (score >= 60) return HEALTH_COLORS.stability.watchlist;
    return HEALTH_COLORS.stability.variable;
  };

  const getDataQualityBadge = () => {
    return isProvisional ? (
      <View style={styles.provisionalBadge}>
        <Text style={styles.provisionalText}>PROVISIONAL</Text>
      </View>
    ) : (
      <View style={styles.stableBadge}>
        <Text style={styles.stableText}>STABLE</Text>
      </View>
    );
  };

  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const getComponentColor = (value: number) => {
    if (value < 0.3) return HEALTH_COLORS.stability.stable; // Low instability = good
    if (value < 0.6) return HEALTH_COLORS.stability.watchlist; // Medium instability = caution
    return HEALTH_COLORS.stability.variable; // High instability = concerning
  };

  const getDataQualityColor = (quality: string | undefined) => {
    switch (quality) {
      case 'excellent': return HEALTH_COLORS.stability.stable;
      case 'good': return HEALTH_COLORS.stability.stable;
      case 'fair': return HEALTH_COLORS.stability.watchlist;
      case 'poor': return HEALTH_COLORS.stability.variable;
      default: return HEALTH_COLORS.text.secondary;
    }
  };

  const getItemDescription = (label: string): string => {
    if (label === 'HRV Variability') return 'Higher variability = less stable';
    if (label === 'RHR Variability') return 'Higher variability = less stable';
    if (label === 'Sleep Efficiency') return 'Higher variability = less stable';
    if (label === 'Sleep Timing') return 'Higher variability = less stable';
    if (label === 'Week-to-Week Swing') return 'Higher swing = less stable';
    if (label === 'Out-of-Range Nights') return 'More out-of-range nights = less stable';
    if (label === 'Multi-Signal Disruptions') return 'More disruptions = less stable';
    return '';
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
          <Text style={styles.title}>Stability Score Details</Text>
          <View style={styles.placeholder} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            {/* Data Type Badge at the top */}
            <View style={[
              styles.dataTypeBadge,
              { backgroundColor: '#FFB800' } // Yellow for sample data
            ]}>
              <Text style={styles.dataTypeBadgeText}>SAMPLE DATA</Text>
            </View>
            
            {/* Stability Band above the score */}
            <Text style={[styles.bandText, { color: getStabilityColor(stabilityScore) }]}>
              {stabilityBand.toUpperCase()}
            </Text>
            
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{stabilityScore}</Text>
              <Text style={styles.scoreUnit}>/100</Text>
            </View>
            
            {/* Status information below */}
            <Text style={[styles.statusText, { color: getStabilityColor(stabilityScore) }]}>
              {statusInfo.message}
            </Text>
          </View>

          {/* Input Data */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Input Data</Text>
            <View style={styles.dataGrid}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>30-Day Nights</Text>
                <Text style={styles.dataValue}>{validNights30d}/30</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>90-Day Nights</Text>
                <Text style={styles.dataValue}>{validNights90d}/90</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Missing Nights</Text>
                <Text style={styles.dataValue}>{missingNights}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Illness Nights</Text>
                <Text style={styles.dataValue}>
                  {stabilityComponents.data?.illnessNightsCount || 0}
                </Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>HRV Data Quality</Text>
                <Text style={[styles.dataValue, { color: getDataQualityColor(stabilityComponents.data?.dataQuality?.hrvDataQuality) }]}>
                  {stabilityComponents.data?.dataQuality?.hrvDataQuality || 'Unknown'}
                </Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Sleep Data Quality</Text>
                <Text style={[styles.dataValue, { color: getDataQualityColor(stabilityComponents.data?.dataQuality?.sleepDataQuality) }]}>
                  {stabilityComponents.data?.dataQuality?.sleepDataQuality || 'Unknown'}
                </Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>RHR Data Quality</Text>
                <Text style={[styles.dataValue, { color: getDataQualityColor(stabilityComponents.data?.dataQuality?.rhrDataQuality) }]}>
                  {stabilityComponents.data?.dataQuality?.rhrDataQuality || 'Unknown'}
                </Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Sparse HRV</Text>
                <Text style={[styles.dataValue, { color: stabilityComponents.data?.hasSparseHRV ? HEALTH_COLORS.stability.variable : HEALTH_COLORS.stability.stable }]}>
                  {stabilityComponents.data?.hasSparseHRV ? 'Yes' : 'No'}
                </Text>
              </View>
              {stabilityComponents.data?.windowStats30d && (
                <>
                  <View style={styles.dataItem}>
                    <Text style={styles.dataLabel}>HRV (30d median)</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.windowStats30d.hrvMedian > 0
                        ? `${stabilityComponents.data.windowStats30d.hrvMedian.toFixed(1)} ms`
                        : 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.dataItem}>
                    <Text style={styles.dataLabel}>HRV (baseline)</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.personalBaselines?.hrvMean > 0
                        ? `${stabilityComponents.data.personalBaselines.hrvMean.toFixed(1)} ms`
                        : 'N/A'}
                    </Text>
                  </View>
                  {stabilityComponents.data.nights30d && stabilityComponents.data.nights30d.filter(n => n.hrv > 0).length > 0 && (
                    <View style={styles.dataItem}>
                      <Text style={styles.dataLabel}>Latest HRV</Text>
                      <Text style={styles.dataValue}>
                        {(() => {
                          const nightsWithHRV = stabilityComponents.data.nights30d.filter(n => n.hrv > 0);
                          if (nightsWithHRV.length > 0) {
                            const latest = nightsWithHRV.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
                            return `${latest.hrv.toFixed(1)} ms`;
                          }
                          return 'N/A';
                        })()}
                      </Text>
                    </View>
                  )}
                  <View style={styles.dataItem}>
                    <Text style={styles.dataLabel}>Nights with HRV</Text>
                    <Text style={styles.dataValue}>
                      {stabilityComponents.data.nights30d?.filter(n => n.hrv > 0).length || 0} / {stabilityComponents.data.nights30d?.length || 0}
                    </Text>
                  </View>
                </>
              )}
            </View>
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

          {/* Instability Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Instability Breakdown</Text>
            
            {instabilityScoreItems.map((item, index) => (
              <View key={index} style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>{item.label}</Text>
                  <Text style={styles.calculationFormula}>
                    Weight: {(item.weight * 100).toFixed(0)}%
                  </Text>
                  <Text style={styles.calculationDetail}>
                    {getItemDescription(item.label)}
                  </Text>
                </View>
                <View style={styles.calculationRight}>
                  {item.value != null && !isNaN(item.value) && (
                    <View style={styles.breakdownBarContainer}>
                      <View 
                        style={[
                          styles.breakdownBar, 
                          { 
                            width: `${item.percentage}%`,
                            backgroundColor: item.color,
                          }
                        ]} 
                      />
                    </View>
                  )}
                  <Text style={[styles.calculationValue, { color: item.color }]}>
                    {item.formattedValue}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          {/* Calculation Details */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Details</Text>
            
            {/* Instability Index */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Instability Index</Text>
                <Text style={styles.calculationFormula}>
                  Weighted sum of all instability components
                </Text>
                <Text style={styles.calculationDetail}>
                  I = 0.22×HRV + 0.18×RHR + 0.14×SE + 0.14×STV + 0.10×WW + 0.12×ORR + 0.10×MSD
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {formatValue(instabilityIndex, 3)}
              </Text>
            </View>

            {/* EWMA Smoothed */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>EWMA Smoothed</Text>
                <Text style={styles.calculationFormula}>
                  EWMA(I, α=0.15)
                </Text>
                <Text style={styles.calculationDetail}>
                  Exponentially weighted moving average for temporal smoothing
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                {formatValue(ewmaInstability, 3)}
              </Text>
            </View>

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.totalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Final Stability Score</Text>
                <Text style={styles.calculationFormula}>
                  100 × (1 - EWMA(I))
                </Text>
                <Text style={styles.calculationDetail}>
                  Higher score = more stable physiology
                </Text>
              </View>
              <Text style={[styles.calculationValue, { color: getStabilityColor(stabilityScore) }]}>
                {stabilityScore}%
              </Text>
            </View>
          </View>

          {/* Educational Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About Health Stability</Text>
            <View style={styles.educationCard}>
              <Text style={styles.educationText}>
                Health Stability measures the consistency of your physiological signals over time. 
                Higher stability indicates that your HRV, heart rate, and sleep patterns have been 
                consistent, which often precedes good readiness and health outcomes.
              </Text>
              <Text style={styles.educationText}>
                Extra variability can reflect stress, travel, disrupted routines, or early signs 
                of health changes. The stability monitor helps you identify patterns before they 
                impact your daily readiness.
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
    paddingTop: 20,
    paddingBottom: 10,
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
  scoreStatus: {
    fontSize: 20,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 16,
  },
  
  // Badges
  provisionalBadge: {
    backgroundColor: HEALTH_COLORS.stability.watchlist,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  provisionalText: {
    fontSize: 12,
    fontWeight: '700',
    color: HEALTH_COLORS.background,
    letterSpacing: 0.5,
  },
  stableBadge: {
    backgroundColor: HEALTH_COLORS.stability.stable,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  stableText: {
    fontSize: 12,
    fontWeight: '700',
    color: HEALTH_COLORS.background,
    letterSpacing: 0.5,
  },
  
  // New styles for updated layout
  dataTypeBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 16,
    alignSelf: 'center',
  },
  dataTypeBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: HEALTH_COLORS.background,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  bandText: {
    fontSize: 18,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 16,
    textAlign: 'center',
  },
  statusText: {
    fontSize: 14,
    fontWeight: '500',
    marginTop: 16,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  
  // Section Styles
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
  },
  
  // Status Card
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
  
  // Data Grid
  dataGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  dataItem: {
    width: '48%',
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  dataLabel: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  dataValue: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  
  // Trends Card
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
  
  // Calculation Items
  calculationItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  calculationLeft: {
    flex: 1,
    marginRight: 16,
  },
  calculationRight: {
    alignItems: 'flex-end',
  },
  calculationLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  calculationFormula: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    fontFamily: 'monospace',
    marginBottom: 4,
  },
  calculationDetail: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  calculationValue: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  totalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderColor: HEALTH_COLORS.stability.stable,
    borderWidth: 2,
  },
  
  // Breakdown Bar
  breakdownBarContainer: {
    width: 80,
    height: 8,
    backgroundColor: HEALTH_COLORS.circular.background,
    borderRadius: 4,
    marginBottom: 8,
  },
  breakdownBar: {
    height: '100%',
    borderRadius: 4,
  },
  
  // Education Card
  educationCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  educationText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    marginBottom: 12,
  },
  
  // No Data State Styles
  noDataSection: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 40,
  },
  noDataTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
    textAlign: 'center',
  },
  noDataMessage: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 12,
  },
  noDataSubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    lineHeight: 20,
    fontStyle: 'italic',
  },
});

export default StabilityMetricScreen;
