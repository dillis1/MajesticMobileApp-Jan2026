import React, { memo, useMemo } from 'react';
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
} from '../../types/health';
import { HEALTH_COLORS, STABILITY_BANDS, STABILITY_STATUS_INFO } from '../constants/healthConstants';

interface StabilityScoreDetailsScreenProps {
  visible: boolean;
  onClose: () => void;
  stabilityComponents: StabilityScoreComponents;
}

const StabilityScoreDetailsScreen: React.FC<StabilityScoreDetailsScreenProps> = memo(({
  visible,
  onClose,
  stabilityComponents,
}) => {
  const {
    instabilityScores,
    instabilityIndex,
    ewmaInstability,
    stabilityScore,
    stabilityBand,
    status,
    isProvisional,
    validNights30d,
    validNights90d,
    missingNights,
    trend30d,
    trend90d,
    lastCalculated,
  } = stabilityComponents;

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

  // Format instability scores for display
  const instabilityScoreItems = useMemo(() => {
    const scores = [
      { label: 'HRV Variability', value: instabilityScores.hrvVariability, weight: '22%' },
      { label: 'RHR Variability', value: instabilityScores.rhrVariability, weight: '18%' },
      { label: 'Sleep Efficiency', value: instabilityScores.seVariability, weight: '14%' },
      { label: 'Sleep Timing', value: instabilityScores.sleepTimingVariability, weight: '14%' },
      { label: 'Week-to-Week Swing', value: instabilityScores.weekToWeekSwing, weight: '10%' },
      { label: 'Out-of-Range Nights', value: instabilityScores.outOfRangeNights, weight: '12%' },
      { label: 'Multi-Signal Disruptions', value: instabilityScores.multiSignalDisruptions, weight: '10%' },
    ];

    return scores.map(score => ({
      ...score,
      percentage: Math.round(score.value * 100),
      color: score.value < 0.3 ? HEALTH_COLORS.stability.stable : 
             score.value < 0.6 ? HEALTH_COLORS.stability.watchlist : 
             HEALTH_COLORS.stability.variable,
    }));
  }, [instabilityScores]);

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
          <Text style={styles.headerTitle}>Health Stability Monitor</Text>
          <View style={styles.placeholder} />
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

          {/* Status Information */}
          <View style={styles.statusSection}>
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

          {/* Data Quality */}
          <View style={styles.dataSection}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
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
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Last Updated</Text>
                <Text style={styles.dataValue}>
                  {new Date(lastCalculated).toLocaleDateString()}
                </Text>
              </View>
            </View>
          </View>

          {/* Trends */}
          <View style={styles.trendsSection}>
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
          <View style={styles.breakdownSection}>
            <Text style={styles.sectionTitle}>Instability Breakdown</Text>
            <View style={styles.breakdownCard}>
              {instabilityScoreItems.map((item, index) => (
                <View key={index} style={styles.breakdownRow}>
                  <View style={styles.breakdownLabelContainer}>
                    <Text style={styles.breakdownLabel}>{item.label}</Text>
                    <Text style={styles.breakdownWeight}>({item.weight})</Text>
                  </View>
                  <View style={styles.breakdownValueContainer}>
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
                    <Text style={[styles.breakdownValue, { color: item.color }]}>
                      {item.percentage}%
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Calculation Details */}
          <View style={styles.calculationSection}>
            <Text style={styles.sectionTitle}>Calculation Details</Text>
            <View style={styles.calculationCard}>
              <View style={styles.calculationRow}>
                <Text style={styles.calculationLabel}>Instability Index</Text>
                <Text style={styles.calculationValue}>
                  {instabilityIndex.toFixed(3)}
                </Text>
              </View>
              <View style={styles.calculationRow}>
                <Text style={styles.calculationLabel}>EWMA Smoothed</Text>
                <Text style={styles.calculationValue}>
                  {ewmaInstability.toFixed(3)}
                </Text>
              </View>
              <View style={styles.calculationRow}>
                <Text style={styles.calculationLabel}>Final Score</Text>
                <Text style={styles.calculationValue}>
                  {stabilityScore}% (100 × (1 - {ewmaInstability.toFixed(3)}))
                </Text>
              </View>
            </View>
          </View>

          {/* Tooltip */}
          <View style={styles.tooltipSection}>
            <Text style={styles.tooltipTitle}>About Health Stability</Text>
            <Text style={styles.tooltipText}>
              Higher means your HRV, heart rate, and sleep patterns have been consistent. 
              Extra variability often precedes dips in readiness or health.
            </Text>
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
  headerTitle: {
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
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    marginTop: 24,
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

  // Tooltip Section
  tooltipSection: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 30,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  tooltipTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  tooltipText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
});

export default StabilityScoreDetailsScreen;
