// Majestic Age Breakdown Screen
// Detailed view of Majestic Age components and calculations

import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useMajesticAge } from '../hooks/useMajesticAge';
import { Sex } from '../types/majesticAge';

interface MajesticAgeBreakdownScreenProps {
  chronologicalAge: number;
  sex: Sex;
  onBack: () => void;
}

export const MajesticAgeBreakdownScreen: React.FC<MajesticAgeBreakdownScreenProps> = ({
  chronologicalAge,
  sex,
  onBack,
}) => {
  const {
    majesticAgeData,
    loading,
    error,
    statusMessage,
    dataQuality,
    calculateMajesticAge,
  } = useMajesticAge();

  const handleCalculate = async () => {
    await calculateMajesticAge(chronologicalAge, sex);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Analyzing your biological age...</Text>
        <Text style={styles.loadingSubtext}>This may take a few moments</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorTitle}>Analysis Failed</Text>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={handleCalculate}>
          <Text style={styles.retryButtonText}>Try Again</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!majesticAgeData) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyTitle}>No Analysis Available</Text>
        <Text style={styles.emptyDescription}>
          Start your Majestic Age analysis to see detailed breakdowns of your biological aging.
        </Text>
        <TouchableOpacity style={styles.startButton} onPress={handleCalculate}>
          <Text style={styles.startButtonText}>Start Analysis</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { majesticAgeComponents, paceComponents, baiComponents, baselines, norms } = majesticAgeData;

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Majestic Age Breakdown</Text>
      </View>

      {/* Status Overview */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Analysis Status</Text>
        <View style={styles.statusCard}>
          <Text style={styles.statusText}>{statusMessage}</Text>
          <View style={styles.statusIndicators}>
            <View style={styles.indicator}>
              <Text style={styles.indicatorLabel}>Majestic Age</Text>
              <Text style={[styles.indicatorValue, { 
                color: majesticAgeComponents.status === 'stable' ? '#52C41A' : '#FAAD14' 
              }]}>
                {majesticAgeComponents.status}
              </Text>
            </View>
            <View style={styles.indicator}>
              <Text style={styles.indicatorLabel}>Pace of Aging</Text>
              <Text style={[styles.indicatorValue, { 
                color: paceComponents.status === 'stable' ? '#52C41A' : '#FAAD14' 
              }]}>
                {paceComponents.status}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Majestic Age Details */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Majestic Age Calculation</Text>
        <View style={styles.calculationCard}>
          <View style={styles.calculationRow}>
            <Text style={styles.calculationLabel}>Chronological Age</Text>
            <Text style={styles.calculationValue}>{majesticAgeComponents.chronologicalAge}</Text>
          </View>
          <View style={styles.calculationRow}>
            <Text style={styles.calculationLabel}>Biological Autonomic Index (BAI)</Text>
            <Text style={styles.calculationValue}>{majesticAgeComponents.bai.toFixed(3)}</Text>
          </View>
          <View style={styles.calculationRow}>
            <Text style={styles.calculationLabel}>Age Multiplier</Text>
            <Text style={styles.calculationValue}>3.0</Text>
          </View>
          <View style={styles.calculationRow}>
            <Text style={styles.calculationLabel}>Raw Majestic Age</Text>
            <Text style={styles.calculationValue}>{majesticAgeComponents.majesticAge.toFixed(1)}</Text>
          </View>
          <View style={styles.calculationRow}>
            <Text style={styles.calculationLabel}>Clamped Majestic Age</Text>
            <Text style={[styles.calculationValue, styles.finalValue]}>
              {majesticAgeComponents.clampedAge.toFixed(1)}
            </Text>
          </View>
          <Text style={styles.calculationNote}>
            * Clamped to chronological age ± 8 years
          </Text>
        </View>
      </View>

      {/* BAI Components */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Biological Autonomic Index (BAI)</Text>
        <View style={styles.calculationCard}>
          <Text style={styles.baiFormula}>
            BAI = −0.55×zHRV + 0.45×zRHR − 0.20×zSE − 0.20×zSTV
          </Text>
          
          <View style={styles.zScoreContainer}>
            <View style={styles.zScoreRow}>
              <Text style={styles.zScoreLabel}>HRV Z-Score</Text>
              <Text style={styles.zScoreValue}>{baiComponents.zScores.zHrv.toFixed(2)}</Text>
              <Text style={styles.zScoreWeight}>× -0.55</Text>
            </View>
            <View style={styles.zScoreRow}>
              <Text style={styles.zScoreLabel}>RHR Z-Score</Text>
              <Text style={styles.zScoreValue}>{baiComponents.zScores.zRhr.toFixed(2)}</Text>
              <Text style={styles.zScoreWeight}>× +0.45</Text>
            </View>
            <View style={styles.zScoreRow}>
              <Text style={styles.zScoreLabel}>Sleep Efficiency Z-Score</Text>
              <Text style={styles.zScoreValue}>{baiComponents.zScores.zSleepEff.toFixed(2)}</Text>
              <Text style={styles.zScoreWeight}>× -0.20</Text>
            </View>
            <View style={styles.zScoreRow}>
              <Text style={styles.zScoreLabel}>Sleep Timing Variability Z-Score</Text>
              <Text style={styles.zScoreValue}>{baiComponents.zScores.zStv.toFixed(2)}</Text>
              <Text style={styles.zScoreWeight}>× -0.20</Text>
            </View>
          </View>
          
          <View style={styles.baiResult}>
            <Text style={styles.baiResultLabel}>BAI =</Text>
            <Text style={styles.baiResultValue}>{baiComponents.bai.toFixed(3)}</Text>
          </View>
        </View>
      </View>

      {/* Pace of Aging Details */}
      {paceComponents.pace && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Pace of Aging</Text>
          <View style={styles.calculationCard}>
            <Text style={styles.paceFormula}>
              Pace = 1.0 + λ₁×slope + λ₂×delta_rb
            </Text>
            
            <View style={styles.paceContainer}>
              <View style={styles.paceRow}>
                <Text style={styles.paceLabel}>Base Rate</Text>
                <Text style={styles.paceValue}>1.0</Text>
              </View>
              <View style={styles.paceRow}>
                <Text style={styles.paceLabel}>Slope Component</Text>
                <Text style={styles.paceValue}>
                  {paceComponents.slope.toFixed(3)} × 0.20 = {(paceComponents.slope * 0.20).toFixed(3)}
                </Text>
              </View>
              <View style={styles.paceRow}>
                <Text style={styles.paceLabel}>Recent vs Baseline</Text>
                <Text style={styles.paceValue}>
                  {paceComponents.deltaRb.toFixed(3)} × 0.10 = {(paceComponents.deltaRb * 0.10).toFixed(3)}
                </Text>
              </View>
            </View>
            
            <View style={styles.paceResult}>
              <Text style={styles.paceResultLabel}>Pace of Aging =</Text>
              <Text style={styles.paceResultValue}>{paceComponents.pace.toFixed(3)}×</Text>
            </View>
            
            <Text style={styles.paceDescription}>
              {paceComponents.pace < 0.8 ? 'Slower than expected aging' :
               paceComponents.pace > 1.2 ? 'Faster than expected aging' :
               'Normal aging pace'}
            </Text>
          </View>
        </View>
      )}

      {/* Personal Baselines */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Personal Baselines (28-day rolling)</Text>
        <View style={styles.baselineCard}>
          <View style={styles.baselineRow}>
            <Text style={styles.baselineLabel}>HRV (SDNN)</Text>
            <Text style={styles.baselineValue}>{baselines.hrv28d.toFixed(1)} ms</Text>
          </View>
          <View style={styles.baselineRow}>
            <Text style={styles.baselineLabel}>Resting Heart Rate</Text>
            <Text style={styles.baselineValue}>{baselines.rhr28d.toFixed(1)} bpm</Text>
          </View>
          <View style={styles.baselineRow}>
            <Text style={styles.baselineLabel}>Sleep Efficiency</Text>
            <Text style={styles.baselineValue}>{baselines.sleepEff28d.toFixed(1)}%</Text>
          </View>
          <View style={styles.baselineRow}>
            <Text style={styles.baselineLabel}>Sleep Timing Variability</Text>
            <Text style={styles.baselineValue}>{baselines.stv28d.toFixed(1)} min</Text>
          </View>
          <Text style={styles.baselineNote}>
            Quality: {baselines.isLowQuality ? 'Low (carry forward)' : 'Good'}
          </Text>
        </View>
      </View>

      {/* Population Norms */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Population Norms ({norms.sex}, {norms.decade}s)</Text>
        <View style={styles.normsCard}>
          <View style={styles.normsRow}>
            <Text style={styles.normsLabel}>HRV</Text>
            <Text style={styles.normsValue}>
              {norms.hrv.mean.toFixed(1)} ± {norms.hrv.std.toFixed(1)} ms
            </Text>
          </View>
          <View style={styles.normsRow}>
            <Text style={styles.normsLabel}>Resting Heart Rate</Text>
            <Text style={styles.normsValue}>
              {norms.rhr.mean.toFixed(1)} ± {norms.rhr.std.toFixed(1)} bpm
            </Text>
          </View>
          <View style={styles.normsRow}>
            <Text style={styles.normsLabel}>Sleep Efficiency</Text>
            <Text style={styles.normsValue}>
              {norms.sleepEfficiency.mean.toFixed(1)} ± {norms.sleepEfficiency.std.toFixed(1)}%
            </Text>
          </View>
          <View style={styles.normsRow}>
            <Text style={styles.normsLabel}>Sleep Timing Variability</Text>
            <Text style={styles.normsValue}>
              {norms.sleepTimingVariability.mean.toFixed(1)} ± {norms.sleepTimingVariability.std.toFixed(1)} min
            </Text>
          </View>
        </View>
      </View>

      {/* Data Quality */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Data Quality</Text>
        <View style={styles.qualityCard}>
          <View style={styles.qualityRow}>
            <Text style={styles.qualityLabel}>Valid Nights</Text>
            <Text style={styles.qualityValue}>{majesticAgeComponents.validNights}</Text>
          </View>
          <View style={styles.qualityRow}>
            <Text style={styles.qualityLabel}>Baseline Quality</Text>
            <Text style={[styles.qualityValue, { 
              color: dataQuality.baselineQuality === 'excellent' ? '#52C41A' :
                    dataQuality.baselineQuality === 'good' ? '#1890FF' :
                    dataQuality.baselineQuality === 'fair' ? '#FAAD14' : '#FF4D4F'
            }]}>
              {dataQuality.baselineQuality}
            </Text>
          </View>
          <View style={styles.qualityRow}>
            <Text style={styles.qualityLabel}>Illness Nights Detected</Text>
            <Text style={styles.qualityValue}>
              {dataQuality.hasIllnessNights ? 'Yes' : 'No'}
            </Text>
          </View>
          <View style={styles.qualityRow}>
            <Text style={styles.qualityLabel}>Data Gaps</Text>
            <Text style={styles.qualityValue}>
              {dataQuality.hasDataGaps ? 'Yes' : 'No'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Last updated: {new Date(majesticAgeData.lastUpdated).toLocaleString()}
        </Text>
        <Text style={styles.footerText}>
          Calculation version: {majesticAgeData.calculationVersion}
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  loadingSubtext: {
    fontSize: 14,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FF4D4F',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  emptyDescription: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 22,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e8e8e8',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginLeft: 16,
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: '#1890FF',
  },
  retryButton: {
    backgroundColor: '#1890FF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 6,
    marginBottom: 12,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  startButton: {
    backgroundColor: '#1890FF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  startButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  section: {
    margin: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 12,
  },
  statusCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
  },
  statusText: {
    fontSize: 16,
    color: '#1a1a1a',
    marginBottom: 12,
  },
  statusIndicators: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  indicator: {
    alignItems: 'center',
  },
  indicatorLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  indicatorValue: {
    fontSize: 14,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  calculationCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
  },
  calculationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  calculationLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  calculationValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  finalValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1890FF',
  },
  calculationNote: {
    fontSize: 12,
    color: '#999',
    fontStyle: 'italic',
    marginTop: 8,
  },
  baiFormula: {
    fontSize: 14,
    fontFamily: 'monospace',
    color: '#666',
    marginBottom: 16,
    textAlign: 'center',
  },
  zScoreContainer: {
    marginBottom: 16,
  },
  zScoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  zScoreLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  zScoreValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
    marginRight: 8,
  },
  zScoreWeight: {
    fontSize: 12,
    color: '#999',
  },
  baiResult: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e8e8e8',
  },
  baiResultLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginRight: 8,
  },
  baiResultValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1890FF',
  },
  paceFormula: {
    fontSize: 14,
    fontFamily: 'monospace',
    color: '#666',
    marginBottom: 16,
    textAlign: 'center',
  },
  paceContainer: {
    marginBottom: 16,
  },
  paceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  paceLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  paceValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  paceResult: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e8e8e8',
  },
  paceResultLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginRight: 8,
  },
  paceResultValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#52C41A',
  },
  paceDescription: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
    fontStyle: 'italic',
  },
  baselineCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
  },
  baselineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  baselineLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  baselineValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  baselineNote: {
    fontSize: 12,
    color: '#999',
    fontStyle: 'italic',
    marginTop: 8,
  },
  normsCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
  },
  normsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  normsLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  normsValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  qualityCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
  },
  qualityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  qualityLabel: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  qualityValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    padding: 16,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: '#999',
    marginBottom: 4,
  },
});
