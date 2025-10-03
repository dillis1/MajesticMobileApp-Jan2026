import React from 'react';
import { 
  ScrollView, 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity,
  SafeAreaView 
} from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { SleepScoreComponents } from '../types/health';

interface SleepScoreBreakdownProps {
  sleepScoreComponents: SleepScoreComponents;
  onClose: () => void;
}

const SleepScoreBreakdown: React.FC<SleepScoreBreakdownProps> = ({ 
  sleepScoreComponents, 
  onClose 
}) => {
  const { duration, efficiency, restfulness, stageBalance, timing, restoration, modifiers, final } = sleepScoreComponents;

  const formatValue = (value: number) => value.toFixed(2);

  const getScoreColor = (score: number) => {
    if (score >= 80) return HEALTH_COLORS.success;
    if (score >= 60) return HEALTH_COLORS.warning;
    return HEALTH_COLORS.error;
  };

  const getScoreStatus = (score: number) => {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    return 'Poor';
  };

  const FactorCard: React.FC<{
    title: string;
    score: number;
    weight: number;
    description: string;
    details: string;
    icon: string;
  }> = ({ title, score, weight, description, details, icon }) => (
    <View style={styles.factorCard}>
      <View style={styles.factorHeader}>
        <Text style={styles.factorIcon}>{icon}</Text>
        <View style={styles.factorTitleContainer}>
          <Text style={styles.factorTitle}>{title}</Text>
          <Text style={styles.factorWeight}>({weight}% weight)</Text>
        </View>
        <View style={styles.factorScoreContainer}>
          <Text style={[styles.factorScore, { color: getScoreColor(score) }]}>
            {formatValue(score)}
          </Text>
          <Text style={[styles.factorStatus, { color: getScoreColor(score) }]}>
            {getScoreStatus(score)}
          </Text>
        </View>
      </View>
      <Text style={styles.factorDescription}>{description}</Text>
      <Text style={styles.factorDetails}>{details}</Text>
    </View>
  );

  const FormulaStep: React.FC<{
    component: string;
    score: number;
    weight: number;
    contribution: number;
  }> = ({ component, score, weight, contribution }) => (
    <View style={styles.formulaStep}>
      <Text style={styles.formulaText}>
        {weight}% × {formatValue(score)} = {formatValue(contribution)}
      </Text>
      <Text style={styles.formulaComponent}>{component}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sleep Score Breakdown</Text>
        <View style={styles.finalScoreContainer}>
          <Text style={[styles.finalScore, { color: getScoreColor(final) }]}>
            {formatValue(final)}%
          </Text>
          <Text style={[styles.finalStatus, { color: getScoreColor(final) }]}>
            {getScoreStatus(final)}
          </Text>
        </View>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>Contributing Factors</Text>
        
        <FactorCard
          title="Duration"
          score={duration}
          weight={37.5}
          description="Total sleep duration compared to your personal baseline need"
          details="Scored against 60-day median sleep duration. Optimal range: 7.0-8.5 hours"
          icon="⏰"
        />

        <FactorCard
          title="Efficiency"
          score={efficiency}
          weight={15}
          description="Sleep efficiency ratio (time asleep / time in bed)"
          details="≥90% = Excellent, 85% = Good, <80% = Poor"
          icon="📊"
        />

        <FactorCard
          title="Restfulness"
          score={restfulness}
          description="Sleep fragmentation based on awakenings and wake time"
          details="Penalties: Mild (-5), Moderate (-10), Severe (-20)"
          icon="😴"
          weight={12.5}
        />

        <FactorCard
          title="Stage Balance"
          score={stageBalance}
          weight={10}
          description="REM and Deep sleep percentages vs healthy targets"
          details="Targets: 20-25% REM, 15-20% Deep sleep"
          icon="🔄"
        />

        <FactorCard
          title="Timing"
          score={timing}
          weight={17.5}
          description="Bedtime consistency vs personal chronotype"
          details="±30min = Excellent, ±60min = Good, >120min = Poor"
          icon="🕐"
        />

        <FactorCard
          title="Restoration"
          score={restoration}
          weight={20}
          description="Heart rate variability and resting heart rate vs baselines"
          details="Lower RHR and higher SDNN compared to 60-day baselines"
          icon="❤️"
        />

        {modifiers && modifiers !== 0 && (
          <FactorCard
            title="Modifiers"
            score={modifiers}
            weight={5}
            description="Optional factors: SpO₂, respiration, wrist temperature"
            details="Penalties for suboptimal physiological markers"
            icon="⚡"
          />
        )}

        <Text style={styles.sectionTitle}>Formula Calculation</Text>
        <View style={styles.formulaContainer}>
          <Text style={styles.formulaTitle}>Sleep Score Formula:</Text>
          <Text style={styles.formulaMain}>
            SleepScore = clamp(0.375·Duration + 0.15·Efficiency + 0.125·Restfulness + 
            0.10·StageBalance + 0.175·Timing + 0.20·Restoration, 0, 100)
          </Text>
          
          <Text style={styles.formulaSubtitle}>Step-by-step calculation:</Text>
          
          <FormulaStep component="Duration" score={duration} weight={0.375} contribution={0.375 * duration} />
          <FormulaStep component="Efficiency" score={efficiency} weight={0.15} contribution={0.15 * efficiency} />
          <FormulaStep component="Restfulness" score={restfulness} weight={0.125} contribution={0.125 * restfulness} />
          <FormulaStep component="Stage Balance" score={stageBalance} weight={0.10} contribution={0.10 * stageBalance} />
          <FormulaStep component="Timing" score={timing} weight={0.175} contribution={0.175 * timing} />
          <FormulaStep component="Restoration" score={restoration} weight={0.20} contribution={0.20 * restoration} />
          
          {modifiers && modifiers !== 0 && (
            <FormulaStep component="Modifiers" score={modifiers} weight={0.05} contribution={0.05 * modifiers} />
          )}
          
          <View style={styles.formulaTotal}>
            <Text style={styles.formulaTotalText}>
              Total: {formatValue(0.375 * duration + 0.15 * efficiency + 0.125 * restfulness + 
              0.10 * stageBalance + 0.175 * timing + 0.20 * restoration + (modifiers || 0))}%
            </Text>
            <Text style={styles.formulaClamp}>Clamped to: {formatValue(final)}%</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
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
    color: HEALTH_COLORS.text.primary,
    fontSize: 18,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  finalScoreContainer: {
    alignItems: 'center',
  },
  finalScore: {
    fontSize: 24,
    fontWeight: '700',
  },
  finalStatus: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginTop: 24,
    marginBottom: 16,
  },
  factorCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  factorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  factorIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  factorTitleContainer: {
    flex: 1,
  },
  factorTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  factorWeight: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
  factorScoreContainer: {
    alignItems: 'flex-end',
  },
  factorScore: {
    fontSize: 18,
    fontWeight: '700',
  },
  factorStatus: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  factorDescription: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  factorDetails: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
  formulaContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  formulaTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  formulaMain: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontFamily: 'monospace',
    marginBottom: 16,
    lineHeight: 16,
  },
  formulaSubtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
  },
  formulaStep: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  formulaText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontFamily: 'monospace',
    flex: 1,
  },
  formulaComponent: {
    fontSize: 12,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '500',
    marginLeft: 12,
  },
  formulaTotal: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 2,
    borderTopColor: HEALTH_COLORS.primary,
  },
  formulaTotalText: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  formulaClamp: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
});

export default SleepScoreBreakdown;
