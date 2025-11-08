import React from 'react';
import { 
  ScrollView, 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView 
} from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem } from './ui/List';

// Module load verification
console.log('[SleepScoreBreakdown] module loaded');
import { SleepScoreComponents } from '../types/health';

interface SleepScoreBreakdownProps {
  sleepScoreComponents: SleepScoreComponents;
  onClose: () => void;
}

const SleepScoreBreakdown: React.FC<SleepScoreBreakdownProps> = ({ 
  sleepScoreComponents, 
  onClose 
}) => {
  console.log('[SleepScoreBreakdown] Theme snapshot:', {
    background: HEALTH_COLORS.background,
    surface: HEALTH_COLORS.cardBackground,
    border: HEALTH_COLORS.cardBorder,
    primary: HEALTH_COLORS.primary,
    textPrimary: HEALTH_COLORS.text.primary,
    textSecondary: HEALTH_COLORS.text.secondary,
  });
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

  const factorItems = [
    { key: 'Duration', score: duration, weight: 37.5, icon: '⏰', description: 'Total sleep duration vs baseline' },
    { key: 'Efficiency', score: efficiency, weight: 15, icon: '📊', description: 'Asleep / In bed' },
    { key: 'Restfulness', score: restfulness, weight: 12.5, icon: '😴', description: 'Fragmentation' },
    { key: 'Stage Balance', score: stageBalance, weight: 10, icon: '🔄', description: 'REM/Deep vs targets' },
    { key: 'Timing', score: timing, weight: 17.5, icon: '🕐', description: 'Consistency vs chronotype' },
    { key: 'Restoration', score: restoration, weight: 20, icon: '❤️', description: 'HRV & RHR vs baseline' },
    ...(modifiers && modifiers !== 0 ? [{ key: 'Modifiers', score: modifiers, weight: 5, icon: '⚡', description: 'Physiological markers' }] : []),
  ];

  const formulaSteps = [
    { component: 'Duration', score: duration, weight: 0.375 },
    { component: 'Efficiency', score: efficiency, weight: 0.15 },
    { component: 'Restfulness', score: restfulness, weight: 0.125 },
    { component: 'Stage Balance', score: stageBalance, weight: 0.10 },
    { component: 'Timing', score: timing, weight: 0.175 },
    { component: 'Restoration', score: restoration, weight: 0.20 },
    ...(modifiers && modifiers !== 0 ? [{ component: 'Modifiers', score: modifiers, weight: 0.05 }] : []),
  ].map(s => ({ ...s, contribution: s.weight * s.score }));

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Sleep Score Breakdown</Text>
        <View style={styles.finalScoreContainer}>
          <Text style={[styles.finalScore, { color: getScoreColor(final) }]}>
            {formatValue(final)}%
          </Text>
          <Text style={[styles.finalStatus, { color: getScoreColor(final) }]}>
            {getScoreStatus(final)}
          </Text>
        </View>
        <Button title="Done" variant="secondary" onPress={onClose} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>Contributing Factors</Text>
        <ListSection>
          {factorItems.map(item => (
            <ListItem
              key={item.key}
              label={`${item.icon} ${item.key} (${item.weight}%) — ${item.description}`}
              value={`${formatValue(item.score)} (${getScoreStatus(item.score)})`}
            />
          ))}
        </ListSection>

        <Text style={styles.sectionTitle}>Formula Calculation</Text>
        <View style={styles.formulaContainer}>
          <Text style={styles.formulaTitle}>Sleep Score Formula:</Text>
          <Text style={styles.formulaMain}>
            SleepScore = clamp(0.375·Duration + 0.15·Efficiency + 0.125·Restfulness + 
            0.10·StageBalance + 0.175·Timing + 0.20·Restoration, 0, 100)
          </Text>
          <Text style={styles.formulaSubtitle}>Step-by-step calculation:</Text>
          <ListSection>
            {formulaSteps.map(step => (
              <ListItem
                key={step.component}
                label={`${step.component} (${Math.round(step.weight * 100)}%) × ${formatValue(step.score)}`}
                value={`= ${formatValue(step.contribution)}`}
              />
            ))}
          </ListSection>
          <View style={styles.formulaTotal}>
            <Text style={styles.formulaTotalText}>
              Total: {formatValue(formulaSteps.reduce((acc, s) => acc + s.contribution, 0))}%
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
