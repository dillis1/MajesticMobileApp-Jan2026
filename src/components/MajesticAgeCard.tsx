// Majestic Age Components
// UI components for displaying Majestic Age and Aging Score metrics

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useMajesticAge } from '../hooks/useMajesticAge';
import { Sex } from '../types/majesticAge';

interface MajesticAgeCardProps {
  chronologicalAge: number;
  sex: Sex;
  onCalculate: () => void;
}

export const MajesticAgeCard: React.FC<MajesticAgeCardProps> = ({
  chronologicalAge,
  sex,
  onCalculate,
}) => {
  const {
    majesticAge,
    paceOfAging,
    bai,
    validNights,
    loading,
    error,
    statusMessage,
    progressMessage,
    dataQuality,
    tooltips,
    calculateMajesticAge,
  } = useMajesticAge();

  const handleCalculate = async () => {
    await calculateMajesticAge(chronologicalAge, sex);
    onCalculate();
  };

  const getAgeDifference = () => {
    if (!majesticAge || !chronologicalAge) return null;
    const diff = majesticAge - chronologicalAge;
    return {
      value: Math.abs(diff),
      direction: diff > 0 ? 'older' : 'younger',
      color: diff > 0 ? '#FF6B6B' : '#4ECDC4',
    };
  };

  const getPaceDescription = () => {
    if (!paceOfAging) return 'Calculating...';
    
    if (paceOfAging < 0.8) return 'Slower than expected';
    if (paceOfAging > 1.2) return 'Faster than expected';
    return 'Normal pace';
  };

  const getPaceColor = () => {
    if (!paceOfAging) return '#666';
    
    if (paceOfAging < 0.8) return '#4ECDC4';
    if (paceOfAging > 1.2) return '#FF6B6B';
    return '#52C41A';
  };

  const ageDiff = getAgeDifference();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Majestic Age</Text>
        <TouchableOpacity 
          style={styles.infoButton}
          onPress={() => Alert.alert('Majestic Age', tooltips.majesticAge)}
        >
          <Text style={styles.infoButtonText}>ℹ️</Text>
        </TouchableOpacity>
      </View>

      {loading && (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Calculating your biological age...</Text>
        </View>
      )}

      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={handleCalculate}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {!loading && !error && majesticAge && (
        <View style={styles.content}>
          {/* Majestic Age Display */}
          <View style={styles.ageContainer}>
            <Text style={styles.ageValue}>{majesticAge.toFixed(1)}</Text>
            <Text style={styles.ageLabel}>Majestic Age</Text>
            {ageDiff && (
              <View style={styles.ageDifference}>
                <Text style={[styles.ageDiffText, { color: ageDiff.color }]}>
                  {ageDiff.value.toFixed(1)} years {ageDiff.direction} than chronological age
                </Text>
              </View>
            )}
          </View>

          {/* Pace of Aging Display */}
          {paceOfAging && (
            <View style={styles.paceContainer}>
              <View style={styles.paceHeader}>
                <Text style={styles.paceTitle}>Pace of Aging</Text>
                <TouchableOpacity 
                  style={styles.infoButton}
                  onPress={() => Alert.alert('Pace of Aging', tooltips.paceOfAging)}
                >
                  <Text style={styles.infoButtonText}>ℹ️</Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.paceValue, { color: getPaceColor() }]}>
                {paceOfAging.toFixed(2)}×
              </Text>
              <Text style={[styles.paceDescription, { color: getPaceColor() }]}>
                {getPaceDescription()}
              </Text>
            </View>
          )}

          {/* BAI Display */}
          {bai && (
            <View style={styles.baiContainer}>
              <View style={styles.baiHeader}>
                <Text style={styles.baiTitle}>Biological Autonomic Index</Text>
                <TouchableOpacity 
                  style={styles.infoButton}
                  onPress={() => Alert.alert('BAI', tooltips.bai)}
                >
                  <Text style={styles.infoButtonText}>ℹ️</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.baiValue}>{bai.toFixed(2)}</Text>
              <Text style={styles.baiDescription}>
                {bai > 0 ? 'Above average' : bai < 0 ? 'Below average' : 'Average'}
              </Text>
            </View>
          )}

          {/* Data Quality Indicators */}
          <View style={styles.qualityContainer}>
            <Text style={styles.qualityTitle}>Data Quality</Text>
            <View style={styles.qualityRow}>
              <Text style={styles.qualityLabel}>Valid Nights:</Text>
              <Text style={styles.qualityValue}>{validNights}</Text>
            </View>
            <View style={styles.qualityRow}>
              <Text style={styles.qualityLabel}>Baseline Quality:</Text>
              <Text style={[styles.qualityValue, { 
                color: dataQuality.baselineQuality === 'excellent' ? '#52C41A' :
                      dataQuality.baselineQuality === 'good' ? '#1890FF' :
                      dataQuality.baselineQuality === 'fair' ? '#FAAD14' : '#FF4D4F'
              }]}>
                {dataQuality.baselineQuality}
              </Text>
            </View>
            {dataQuality.hasIllnessNights && (
              <Text style={styles.illnessNote}>
                ⚠️ Illness-suspect nights detected and weighted appropriately
              </Text>
            )}
          </View>

          {/* Status and Progress Messages */}
          <View style={styles.statusContainer}>
            <Text style={styles.statusMessage}>{statusMessage}</Text>
            {progressMessage && (
              <Text style={styles.progressMessage}>{progressMessage}</Text>
            )}
          </View>
        </View>
      )}

      {!loading && !error && !majesticAge && (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Calculate Your Majestic Age</Text>
          <Text style={styles.emptyDescription}>
            Analyze your biological aging using HRV, heart rate, sleep, and temperature data.
          </Text>
          <TouchableOpacity style={styles.calculateButton} onPress={handleCalculate}>
            <Text style={styles.calculateButtonText}>Start Analysis</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    margin: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a1a',
  },
  infoButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoButtonText: {
    fontSize: 14,
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    color: '#FF4D4F',
    textAlign: 'center',
    marginBottom: 12,
  },
  retryButton: {
    backgroundColor: '#1890FF',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 6,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  content: {
    gap: 20,
  },
  ageContainer: {
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 20,
  },
  ageValue: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#1a1a1a',
  },
  ageLabel: {
    fontSize: 16,
    color: '#666',
    marginTop: 4,
  },
  ageDifference: {
    marginTop: 8,
  },
  ageDiffText: {
    fontSize: 14,
    fontWeight: '600',
  },
  paceContainer: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 16,
  },
  paceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  paceTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  paceValue: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  paceDescription: {
    fontSize: 14,
    fontWeight: '500',
  },
  baiContainer: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 16,
  },
  baiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  baiTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  baiValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  baiDescription: {
    fontSize: 14,
    color: '#666',
  },
  qualityContainer: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 16,
  },
  qualityTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  qualityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  qualityLabel: {
    fontSize: 14,
    color: '#666',
  },
  qualityValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  illnessNote: {
    fontSize: 12,
    color: '#FAAD14',
    marginTop: 8,
    fontStyle: 'italic',
  },
  statusContainer: {
    backgroundColor: '#f0f8ff',
    borderRadius: 8,
    padding: 12,
  },
  statusMessage: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1890FF',
    marginBottom: 4,
  },
  progressMessage: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
  },
  emptyContainer: {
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
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  calculateButton: {
    backgroundColor: '#1890FF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  calculateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
