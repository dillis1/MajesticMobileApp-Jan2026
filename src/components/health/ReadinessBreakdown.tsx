import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import { ReadinessComponents } from '../../types/health';

interface ReadinessBreakdownProps {
  readinessComponents: ReadinessComponents;
  readinessScore: number;
}

const ReadinessBreakdown: React.FC<ReadinessBreakdownProps> = ({ 
  readinessComponents, 
  readinessScore 
}) => {
  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const getStatusColor = (value: number, thresholds: number[]) => {
    if (value >= thresholds[0]) return HEALTH_COLORS.readiness.high;
    if (value >= thresholds[1]) return HEALTH_COLORS.readiness.medium;
    if (value >= thresholds[2]) return HEALTH_COLORS.readiness.low;
    return HEALTH_COLORS.readiness.poor;
  };

  const calculateWeightedContribution = (value: number, weight: number) => {
    return value * weight;
  };

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Readiness Breakdown</Text>
      
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Final Score */}
        <View style={styles.finalScoreContainer}>
          <Text style={styles.finalScoreLabel}>Final Readiness Score</Text>
          <Text style={[styles.finalScoreValue, { 
            color: getStatusColor(readinessScore, [80, 60, 40]) 
          }]}>
            {readinessScore}%
          </Text>
        </View>

        {/* Formula Display */}
        <View style={styles.formulaContainer}>
          <Text style={styles.formulaTitle}>Formula</Text>
          <Text style={styles.formulaText}>
            Readiness = 0.45 × Recovery + 0.30 × Sleep + 0.20 × Activity + Acute - Temp
          </Text>
        </View>

        {/* Recovery Component */}
        <View style={styles.componentContainer}>
          <View style={styles.componentHeader}>
            <Text style={styles.componentTitle}>Recovery (45% weight)</Text>
            <Text style={[styles.componentValue, { 
              color: getStatusColor(readinessComponents.recovery, [70, 40, 20]) 
            }]}>
              {formatValue(readinessComponents.recovery)}%
            </Text>
          </View>
          <Text style={styles.componentContribution}>
            Contribution: {formatValue(calculateWeightedContribution(readinessComponents.recovery, 0.45))}%
          </Text>
          <Text style={styles.componentDescription}>
            Based on RHR, TTN (Time to Nadir), and HRV analysis
          </Text>
        </View>

        {/* Sleep Balance Component */}
        <View style={styles.componentContainer}>
          <View style={styles.componentHeader}>
            <Text style={styles.componentTitle}>Sleep Balance (30% weight)</Text>
            <Text style={[styles.componentValue, { 
              color: getStatusColor(readinessComponents.sleepBalance, [80, 60, 40]) 
            }]}>
              {formatValue(readinessComponents.sleepBalance)}%
            </Text>
          </View>
          <Text style={styles.componentContribution}>
            Contribution: {formatValue(calculateWeightedContribution(readinessComponents.sleepBalance, 0.30))}%
          </Text>
          <Text style={styles.componentDescription}>
            Based on 14-day sleep average vs dynamic sleep need
          </Text>
        </View>

        {/* Activity Balance Component */}
        <View style={styles.componentContainer}>
          <View style={styles.componentHeader}>
            <Text style={styles.componentTitle}>Activity Balance (20% weight)</Text>
            <Text style={[styles.componentValue, { 
              color: getStatusColor(readinessComponents.activityBalance, [70, 50, 30]) 
            }]}>
              {formatValue(readinessComponents.activityBalance)}%
            </Text>
          </View>
          <Text style={styles.componentContribution}>
            Contribution: {formatValue(calculateWeightedContribution(readinessComponents.activityBalance, 0.20))}%
          </Text>
          <Text style={styles.componentDescription}>
            Based on 14-day vs 60-day activity load comparison
          </Text>
        </View>

        {/* Acute Activity Adjustment */}
        <View style={styles.componentContainer}>
          <View style={styles.componentHeader}>
            <Text style={styles.componentTitle}>Acute Activity</Text>
            <Text style={[styles.componentValue, { 
              color: readinessComponents.acuteActivity < 0 ? HEALTH_COLORS.readiness.poor : HEALTH_COLORS.readiness.high 
            }]}>
              {readinessComponents.acuteActivity >= 0 ? '+' : ''}{readinessComponents.acuteActivity}
            </Text>
          </View>
          <Text style={styles.componentContribution}>
            Direct adjustment: {readinessComponents.acuteActivity >= 0 ? '+' : ''}{readinessComponents.acuteActivity}%
          </Text>
          <Text style={styles.componentDescription}>
            Previous day activity impact (penalty for overtraining)
          </Text>
        </View>

        {/* Temperature Penalty */}
        <View style={styles.componentContainer}>
          <View style={styles.componentHeader}>
            <Text style={styles.componentTitle}>Temperature Penalty</Text>
            <Text style={[styles.componentValue, { 
              color: readinessComponents.tempPenalty > 0 ? HEALTH_COLORS.readiness.poor : HEALTH_COLORS.readiness.high 
            }]}>
              -{readinessComponents.tempPenalty}
            </Text>
          </View>
          <Text style={styles.componentContribution}>
            Direct penalty: -{readinessComponents.tempPenalty}%
          </Text>
          <Text style={styles.componentDescription}>
            Body temperature deviation from baseline
          </Text>
        </View>

        {/* Calculation Summary */}
        <View style={styles.summaryContainer}>
          <Text style={styles.summaryTitle}>Calculation Summary</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Recovery (45%):</Text>
            <Text style={styles.summaryValue}>
              {formatValue(calculateWeightedContribution(readinessComponents.recovery, 0.45))}%
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Sleep (30%):</Text>
            <Text style={styles.summaryValue}>
              {formatValue(calculateWeightedContribution(readinessComponents.sleepBalance, 0.30))}%
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Activity (20%):</Text>
            <Text style={styles.summaryValue}>
              {formatValue(calculateWeightedContribution(readinessComponents.activityBalance, 0.20))}%
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Acute:</Text>
            <Text style={styles.summaryValue}>
              {readinessComponents.acuteActivity >= 0 ? '+' : ''}{readinessComponents.acuteActivity}%
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Temp Penalty:</Text>
            <Text style={styles.summaryValue}>
              -{readinessComponents.tempPenalty}%
            </Text>
          </View>
          <View style={[styles.summaryRow, styles.finalRow]}>
            <Text style={styles.finalLabel}>Total:</Text>
            <Text style={[styles.finalValue, { 
              color: getStatusColor(readinessScore, [80, 60, 40]) 
            }]}>
              {readinessScore}%
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 20,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  scrollView: {
    maxHeight: 400,
  },
  finalScoreContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 24,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  finalScoreLabel: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
    fontWeight: '500',
  },
  finalScoreValue: {
    fontSize: 36,
    fontWeight: '800',
  },
  formulaContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 24,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  formulaTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  formulaText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontFamily: 'monospace',
  },
  componentContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 24,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  componentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  componentTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    flex: 1,
  },
  componentValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  componentContribution: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  componentDescription: {
    fontSize: 11,
    color: HEALTH_COLORS.text.muted,
    fontStyle: 'italic',
  },
  summaryContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 24,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  summaryLabel: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
  summaryValue: {
    fontSize: 12,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '500',
  },
  finalRow: {
    borderTopWidth: 1,
    borderTopColor: HEALTH_COLORS.cardBorder,
    paddingTop: 8,
    marginTop: 8,
  },
  finalLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  finalValue: {
    fontSize: 16,
    fontWeight: '700',
  },
});

export default ReadinessBreakdown;
