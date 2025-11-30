import React, { useState, useEffect } from 'react';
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

interface StressScoreDetailsScreenProps {
  stressData: StressData;
  visible: boolean;
  onClose: () => void;
}

const { width } = Dimensions.get('window');

const StressScoreDetailsScreen: React.FC<StressScoreDetailsScreenProps> = ({
  stressData,
  visible,
  onClose,
}) => {
  const { stressScore, heartRate, hrv, temperature, steps, isRealData } = stressData;
  const [history, setHistory] = useState<StressScoreHistoryEntry[]>([]);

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

  // Recreate the calculation steps for display
  const getStressCalculationBreakdown = () => {
    // Base stress score
    let baseScore = 50;
    
    // Heart rate component (higher HR = higher stress)
    const hrComponent = Math.max(0, Math.min(20, (heartRate - 60) * 0.5));
    
    // HRV component (lower HRV = higher stress)
    const hrvComponent = Math.max(0, Math.min(20, (50 - hrv) * 0.4));
    
    // Temperature component (higher temp = higher stress)
    const tempComponent = Math.max(0, Math.min(10, (temperature - 36.5) * 5));
    
    // Steps component (lower steps = higher stress)
    const stepsComponent = Math.max(0, Math.min(10, (10000 - steps) * 0.001));
    
    const totalComponents = hrComponent + hrvComponent + tempComponent + stepsComponent;
    const finalScore = Math.max(0, Math.min(100, Math.round(baseScore + totalComponents)));

    return {
      baseScore,
      hrComponent,
      hrvComponent,
      tempComponent,
      stepsComponent,
      totalComponents,
      finalScore,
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
          <Text style={styles.title}>Stress Score Details</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{stressScore}</Text>
              <Text style={styles.scoreUnit}>/100</Text>
            </View>
            <Text style={[styles.scoreStatus, { color: getStressColor(stressScore) }]}>
              {getStressStatus(stressScore)}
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

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>

            {/* Summary (iOS-style grouped list) */}
            <ListSection>
              <ListItem label="Base Score" value={`${calculation.baseScore}`} />
              <ListItem label="Heart Rate Component" value={`+${formatValue(calculation.hrComponent)}`} />
              <ListItem label="HRV Component" value={`+${formatValue(calculation.hrvComponent)}`} />
              <ListItem label="Temperature Component" value={`+${formatValue(calculation.tempComponent)}`} />
              <ListItem label="Steps Component" value={`+${formatValue(calculation.stepsComponent)}`} />
              <ListItem label="Total Components" value={`+${formatValue(calculation.totalComponents)}`} />
              <ListItem label="Final Score" value={`${calculation.finalScore}`} />
            </ListSection>
            
            {/* Detailed Steps */}
            {/* Base Score */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Base Score</Text>
                <Text style={styles.calculationFormula}>Starting point</Text>
              </View>
              <Text style={styles.calculationValue}>{calculation.baseScore}</Text>
            </View>

            {/* Heart Rate Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Heart Rate</Text>
                <Text style={styles.calculationFormula}>
                  max(0, min(20, ({heartRate} - 60) × 0.5))
                </Text>
                <Text style={styles.calculationDetail}>
                  Higher HR = higher stress
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(calculation.hrComponent) }
              ]}>
                +{formatValue(calculation.hrComponent)}
              </Text>
            </View>

            {/* HRV Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Heart Rate Variability</Text>
                <Text style={styles.calculationFormula}>
                  max(0, min(20, (50 - {formatValue(hrv)}) × 0.4))
                </Text>
                <Text style={styles.calculationDetail}>
                  Lower HRV = higher stress
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(calculation.hrvComponent) }
              ]}>
                +{formatValue(calculation.hrvComponent)}
              </Text>
            </View>

            {/* Temperature Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Body Temperature</Text>
                <Text style={styles.calculationFormula}>
                  max(0, min(10, ({formatValue(temperature, 1)} - 36.5) × 5))
                </Text>
                <Text style={styles.calculationDetail}>
                  Higher temp = higher stress
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(calculation.tempComponent) }
              ]}>
                +{formatValue(calculation.tempComponent)}
              </Text>
            </View>

            {/* Steps Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Daily Steps</Text>
                <Text style={styles.calculationFormula}>
                  max(0, min(10, (10000 - {steps.toLocaleString()}) × 0.001))
                </Text>
                <Text style={styles.calculationDetail}>
                  Lower steps = higher stress
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(calculation.stepsComponent) }
              ]}>
                +{formatValue(calculation.stepsComponent)}
              </Text>
            </View>

            {/* Total Components */}
            <View style={[styles.calculationItem, styles.totalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Total Components</Text>
                <Text style={styles.calculationFormula}>
                  Sum of all stress factors
                </Text>
              </View>
              <Text style={styles.calculationValue}>
                +{formatValue(calculation.totalComponents)}
              </Text>
            </View>

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Stress Score</Text>
                <Text style={styles.finalFormula}>
                  max(0, min(100, {calculation.baseScore} + {formatValue(calculation.totalComponents)}))
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getStressColor(calculation.finalScore) }
              ]}>
                {calculation.finalScore}
              </Text>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                The stress score is calculated using a combination of physiological markers:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Heart Rate:</Text> Elevated heart rate indicates increased stress
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>HRV:</Text> Lower heart rate variability suggests higher stress levels
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Temperature:</Text> Body temperature rises during stress responses
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Activity:</Text> Lower daily steps may indicate stress-related fatigue
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                Each component is weighted and capped to prevent any single factor from dominating the score.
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

export default StressScoreDetailsScreen;
