import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { TrainingLoadMetrics } from '../types/trainingLoad';
import { ListSection, ListItemWithBar } from './ui/List';
import InterpretationBlock from './ui/InterpretationBlock';
import { getTrainingLoadInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';
import Button from './ui/Button';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface TrainingLoadScoreDetailsScreenProps {
  trainingLoadMetrics: TrainingLoadMetrics;
  visible: boolean;
  onClose: () => void;
}

const { width } = Dimensions.get('window');

const TrainingLoadScoreDetailsScreen: React.FC<TrainingLoadScoreDetailsScreenProps> = ({
  trainingLoadMetrics,
  visible,
  onClose,
}) => {
  const { acuteLoad, chronicLoad, loadRatio, loadFocus, lastWorkoutEPOC, lastWorkoutDate, totalWorkouts7d, totalWorkouts28d } = trainingLoadMetrics;
  const [interpretation, setInterpretation] = useState<SignalInterpretation | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);

  // Check for empty state (no qualifying workouts)
  const isEmpty = acuteLoad === 0 && chronicLoad === 0;

  // Load interpretation when metrics change
  useEffect(() => {
    async function loadInterpretation() {
      const interp = await getTrainingLoadInterpretation({
        loadRatio,
        acuteLoad,
        chronicLoad,
      });
      setInterpretation(interp);
    }
    loadInterpretation();
  }, [loadRatio, acuteLoad, chronicLoad]);

  // Recreate the calculation steps for display
  const getTrainingLoadCalculationBreakdown = () => {
    // Calculate how much each component contributes to the load ratio
    const acuteContribution = acuteLoad;
    const chronicContribution = chronicLoad;
    const ratio = (acuteLoad / 7) / chronicLoad;

    return {
      acuteLoad,
      chronicLoad,
      loadRatio: ratio,
      loadFocus,
    };
  };

  const calculation = getTrainingLoadCalculationBreakdown();

  const getLoadRatioColor = (ratio: number) => {
    if (ratio < 0.7) return '#FF3B30'; // Under-training
    if (ratio <= 1.3) return '#00FF88'; // Optimal
    if (ratio <= 1.5) return '#FFB800'; // Overreaching
    return '#FF3B30'; // Overtraining
  };

  const getLoadRatioStatus = (ratio: number) => {
    if (ratio < 0.7) return 'Under-Training';
    if (ratio <= 1.3) return 'Optimal';
    if (ratio <= 1.5) return 'Overreaching';
    return 'Overtraining';
  };

  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getComponentColor = (value: number, isPositive: boolean = false) => {
    if (value === 0) return HEALTH_COLORS.text.secondary;
    if (isPositive) {
      return value > 0 ? '#00FF88' : '#FF3B30'; // Green for good, red for bad
    }
    return value > 0 ? '#00FF88' : '#FF3B30';
  };

  // Calculate progress bar fills for contributors
  const getContributorFills = () => {
    // Total Load: percentage of target weekly load (7 * chronicLoad)
    const targetWeeklyLoad = 7 * chronicLoad;
    const totalLoadFill = targetWeeklyLoad > 0 
      ? Math.min((acuteLoad / targetWeeklyLoad) * 100, 100)
      : 0;

    // Balance: Gaussian centered at 1.0, drops off toward 0.7 and 1.5
    // Score = 100 * exp(-((ratio - 1.0)^2) / (2 * 0.15^2))
    const balanceFill = 100 * Math.exp(-Math.pow(loadRatio - 1.0, 2) / (2 * Math.pow(0.15, 2)));

    // Training Mix: Score based on closeness to 80/20 polarization
    // 100% when lowAerobicPct = 80%, highAerobicPct + anaerobicPct = 20%
    const highIntensityPct = loadFocus.highAerobicPct + loadFocus.anaerobicPct;
    const lowDeviation = Math.abs(loadFocus.lowAerobicPct - 80);
    const highDeviation = Math.abs(highIntensityPct - 20);
    const trainingMixFill = Math.max(0, 100 - lowDeviation - highDeviation);

    return {
      totalLoad: totalLoadFill,
      balance: balanceFill,
      trainingMix: trainingMixFill,
    };
  };

  const contributorFills = getContributorFills();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Training Load</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Empty State */}
          {isEmpty ? (
            <View style={styles.emptyStateContainer}>
              <Text style={styles.emptyStateTitle}>Ready When You Are</Text>
              <Text style={styles.emptyStateDescription}>
                Training Load tracks how your body responds to more demanding exercise.
              </Text>
              <Text style={styles.emptyStateDescription}>
                Record a heart-rate workout in Zone 2 or higher (moderate intensity or above), and your Training Load will begin.
              </Text>
              <Text style={styles.emptyStateNote}>
                Light activity may not count — start when it feels right.
              </Text>
            </View>
          ) : (
            <>
              {/* Current Score Display */}
              <View style={styles.scoreSection}>
                <View style={styles.scoreContainer}>
                  <Text style={styles.scoreValue}>{formatValue(loadRatio, 2)}</Text>
                  <Text style={styles.scoreUnit}>ratio</Text>
                </View>
                <Text style={[styles.scoreStatus, { color: '#0A84FF' }]}>
                  {getLoadRatioStatus(loadRatio)}
                </Text>
              </View>

              {/* Interpretation Block */}
              {interpretation && (
                <InterpretationBlock
                  interpretation={interpretation}
                  accentColor={getLoadRatioColor(loadRatio)}
                />
              )}

          {/* Contributors Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributors</Text>
            <ListSection>
              <ListItemWithBar
                label="Total Load (7 days)"
                value={`${Math.round(acuteLoad).toLocaleString()} EPOC`}
                barFillPercent={contributorFills.totalLoad}
              />
              <ListItemWithBar
                label="Balance"
                value={`${loadRatio.toFixed(2)}x your usual`}
                barFillPercent={contributorFills.balance}
              />
              <ListItemWithBar
                label="Mix"
                value={`${Math.round(loadFocus.lowAerobicPct)}% Low · ${Math.round(loadFocus.highAerobicPct)}% High · ${Math.round(loadFocus.anaerobicPct)}% Anaerobic`}
                barFillPercent={contributorFills.trainingMix}
              />
            </ListSection>
          </View>

          {/* Input Data */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Training Load Metrics</Text>
            <View style={styles.dataGrid}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Acute Load (7d)</Text>
                <Text style={styles.dataValue}>{Math.round(acuteLoad)}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Chronic Load (28d)</Text>
                <Text style={styles.dataValue}>{Math.round(chronicLoad)}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Last Workout EPOC</Text>
                <Text style={styles.dataValue}>{Math.round(lastWorkoutEPOC)}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Workouts (7d)</Text>
                <Text style={styles.dataValue}>{totalWorkouts7d}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Workouts (28d)</Text>
                <Text style={styles.dataValue}>{totalWorkouts28d}</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Last Workout</Text>
                <Text style={styles.dataValue}>{formatDate(lastWorkoutDate)}</Text>
              </View>
            </View>
          </View>

          {/* Load Focus Distribution */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Load Focus Distribution</Text>
            <View style={styles.dataGrid}>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Low Aerobic</Text>
                <Text style={styles.dataValue}>{Math.round(loadFocus.lowAerobicPct)}%</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>High Aerobic</Text>
                <Text style={styles.dataValue}>{Math.round(loadFocus.highAerobicPct)}%</Text>
              </View>
              <View style={styles.dataItem}>
                <Text style={styles.dataLabel}>Anaerobic</Text>
                <Text style={styles.dataValue}>{Math.round(loadFocus.anaerobicPct)}%</Text>
              </View>
            </View>
          </View>

          {/* Load Ratio Guidelines - moved above Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Load Ratio Guidelines</Text>
            <View style={styles.qualityContent}>
              <Text style={styles.qualityText}>
                Training load balance recommendations:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>&lt; 0.7:</Text> Under-training risk - consider increasing intensity
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>0.8 - 1.3:</Text> Optimal training zone - maintain current approach
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>1.4 - 1.5:</Text> Overreaching - monitor recovery closely
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>&gt; 1.5:</Text> Overtraining risk - reduce intensity and focus on recovery
                </Text>
              </View>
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
              {/* Calculation Breakdown */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Calculation Breakdown</Text>
                
                {/* Acute Load */}
                <View style={styles.calculationItem}>
                  <View style={styles.calculationLeft}>
                    <Text style={styles.calculationLabel}>Acute Load (7 days)</Text>
                    <Text style={styles.calculationFormula}>
                      Sum of EPOC from last 7 workouts
                    </Text>
                    <Text style={styles.calculationDetail}>
                      Recent training intensity
                    </Text>
                  </View>
                  <Text style={[
                    styles.calculationValue,
                    { color: getComponentColor(acuteLoad, true) }
                  ]}>
                    {Math.round(acuteLoad)}
                  </Text>
                </View>

                {/* Chronic Load */}
                <View style={styles.calculationItem}>
                  <View style={styles.calculationLeft}>
                    <Text style={styles.calculationLabel}>Chronic Load (28 days)</Text>
                    <Text style={styles.calculationFormula}>
                      Exponentially weighted moving average
                    </Text>
                    <Text style={styles.calculationDetail}>
                      Fitness baseline and capacity
                    </Text>
                  </View>
                  <Text style={[
                    styles.calculationValue,
                    { color: getComponentColor(chronicLoad, true) }
                  ]}>
                    {Math.round(chronicLoad)}
                  </Text>
                </View>

                {/* Load Ratio */}
                <View style={[styles.calculationItem, styles.finalItem]}>
                  <View style={styles.calculationLeft}>
                    <Text style={styles.finalLabel}>Load Ratio</Text>
                    <Text style={styles.finalFormula}>
                      Acute Load ÷ Chronic Load = {Math.round(acuteLoad)} ÷ {Math.round(chronicLoad)}
                    </Text>
                  </View>
                  <Text style={[
                    styles.finalValue,
                    { color: '#FFF' }
                  ]}>
                    {formatValue(loadRatio, 2)}
                  </Text>
                </View>
              </View>

              {/* Methodology */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Methodology</Text>
                <View style={styles.methodologyContent}>
                  <Text style={styles.methodologyText}>
                    Training Load uses EPOC (Excess Post-exercise Oxygen Consumption) to quantify workout strain:
                  </Text>
                  <View style={styles.methodologyList}>
                    <Text style={styles.methodologyItem}>
                      • <Text style={styles.methodologyBold}>Acute Load:</Text> Sum of EPOC from last 7 days of training
                    </Text>
                    <Text style={styles.methodologyItem}>
                      • <Text style={styles.methodologyBold}>Chronic Load:</Text> 28-day exponentially weighted moving average
                    </Text>
                    <Text style={styles.methodologyItem}>
                      • <Text style={styles.methodologyBold}>Load Ratio:</Text> Acute ÷ Chronic ratio indicates training balance
                    </Text>
                    <Text style={styles.methodologyItem}>
                      • <Text style={styles.methodologyBold}>EPOC:</Text> Calculated using Banister TRIMP methodology with Apple Watch optimization
                    </Text>
                  </View>
                  <Text style={styles.methodologyNote}>
                    The Load Ratio helps balance training intensity to avoid overtraining while maintaining fitness gains.
                  </Text>
                </View>
              </View>
            </>
          )}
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
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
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
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 16,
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
  contributorsContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  contributorItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  contributorItemFirst: {
    paddingTop: 0,
  },
  contributorItemLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  contributorLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    flex: 1,
    marginRight: 16,
  },
  contributorValue: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
    flex: 1,
  },
  // Empty state styles
  emptyStateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyStateTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'center',
    marginBottom: 20,
  },
  emptyStateDescription: {
    fontSize: 16,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 16,
  },
  emptyStateNote: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    fontStyle: 'italic',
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

export default TrainingLoadScoreDetailsScreen;
