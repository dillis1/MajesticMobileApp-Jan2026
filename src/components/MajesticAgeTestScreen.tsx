// Majestic Age Test Screen
// Simple test screen to see the Majestic Age UI in action

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useMajesticAge } from '../hooks/useMajesticAge';
import { HEALTH_COLORS } from '../constants/healthConstants';

export const MajesticAgeTestScreen: React.FC = () => {
  const [testAge, setTestAge] = useState('35');
  const [testSex, setTestSex] = useState<'male' | 'female'>('male');
  
  const {
    majesticAge,
    chronologicalAge,
    paceOfAging,
    bai,
    validNights,
    loading,
    error,
    statusMessage,
    dataQuality,
    calculateMajesticAge,
    refresh,
  } = useMajesticAge();

  const handleCalculate = async () => {
    try {
      await calculateMajesticAge(parseInt(testAge), testSex);
    } catch (error) {
      Alert.alert('Error', 'Failed to calculate Majestic Age. Check console for details.');
    }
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

  const ageDiff = getAgeDifference();

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Majestic Age Test</Text>
        <Text style={styles.subtitle}>
          Test the Majestic Age calculation and UI
        </Text>
      </View>

      {/* Input Section */}
      <View style={styles.inputSection}>
        <Text style={styles.sectionTitle}>Test Parameters</Text>
        
        <View style={styles.inputRow}>
          <Text style={styles.label}>Age:</Text>
          <TouchableOpacity
            style={styles.ageButton}
            onPress={() => setTestAge(testAge === '35' ? '25' : '35')}
          >
            <Text style={styles.ageButtonText}>{testAge}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.inputRow}>
          <Text style={styles.label}>Sex:</Text>
          <View style={styles.sexButtons}>
            <TouchableOpacity
              style={[styles.sexButton, testSex === 'male' && styles.sexButtonActive]}
              onPress={() => setTestSex('male')}
            >
              <Text style={[styles.sexButtonText, testSex === 'male' && styles.sexButtonTextActive]}>
                Male
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.sexButton, testSex === 'female' && styles.sexButtonActive]}
              onPress={() => setTestSex('female')}
            >
              <Text style={[styles.sexButtonText, testSex === 'female' && styles.sexButtonTextActive]}>
                Female
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity 
          style={[styles.calculateButton, loading && styles.calculateButtonDisabled]}
          onPress={handleCalculate}
          disabled={loading}
        >
          <Text style={styles.calculateButtonText}>
            {loading ? 'Calculating...' : 'Calculate Majestic Age'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Results Section */}
      {error && (
        <View style={styles.errorSection}>
          <Text style={styles.errorTitle}>Error</Text>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {majesticAge && chronologicalAge && (
        <View style={styles.resultsSection}>
          <Text style={styles.sectionTitle}>Results</Text>
          
          <View style={styles.resultCard}>
            <Text style={styles.resultTitle}>Majestic Age</Text>
            <Text style={styles.resultValue}>{majesticAge.toFixed(1)} years</Text>
            {ageDiff && (
              <Text style={[styles.ageDiffText, { color: ageDiff.color }]}>
                {ageDiff.value.toFixed(1)} years {ageDiff.direction} than chronological age
              </Text>
            )}
          </View>

          {paceOfAging && (
            <View style={styles.resultCard}>
              <Text style={styles.resultTitle}>Pace of Aging</Text>
              <Text style={styles.resultValue}>{paceOfAging.toFixed(2)}×</Text>
              <Text style={styles.resultDescription}>
                {paceOfAging < 0.8 ? 'Slower than expected' :
                 paceOfAging > 1.2 ? 'Faster than expected' :
                 'Normal pace'}
              </Text>
            </View>
          )}

          {bai && (
            <View style={styles.resultCard}>
              <Text style={styles.resultTitle}>Biological Autonomic Index</Text>
              <Text style={styles.resultValue}>{bai.toFixed(2)}</Text>
              <Text style={styles.resultDescription}>
                {bai > 0 ? 'Above average' : bai < 0 ? 'Below average' : 'Average'}
              </Text>
            </View>
          )}

          <View style={styles.statusCard}>
            <Text style={styles.statusTitle}>Status</Text>
            <Text style={styles.statusText}>{statusMessage}</Text>
            <Text style={styles.statusText}>Valid Nights: {validNights}</Text>
            <Text style={styles.statusText}>
              Data Quality: {dataQuality.baselineQuality}
            </Text>
          </View>
        </View>
      )}

      {/* Instructions */}
      <View style={styles.instructionsSection}>
        <Text style={styles.sectionTitle}>Instructions</Text>
        <Text style={styles.instructionsText}>
          1. Set your test age and sex above{'\n'}
          2. Tap "Calculate Majestic Age"{'\n'}
          3. The system will collect HealthKit data{'\n'}
          4. Results will appear below{'\n'}
          5. Tap the card in the main app to see detailed breakdown
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    padding: 20,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  inputSection: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    margin: 16,
    padding: 20,
    borderRadius: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  label: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    width: 60,
  },
  ageButton: {
    backgroundColor: HEALTH_COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  ageButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
  sexButtons: {
    flexDirection: 'row',
    flex: 1,
  },
  sexButton: {
    flex: 1,
    padding: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    alignItems: 'center',
    backgroundColor: HEALTH_COLORS.cardBackground,
  },
  sexButtonActive: {
    backgroundColor: HEALTH_COLORS.primary,
    borderColor: HEALTH_COLORS.primary,
  },
  sexButtonText: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
  },
  sexButtonTextActive: {
    color: '#000',
    fontWeight: '600',
  },
  calculateButton: {
    backgroundColor: HEALTH_COLORS.primary,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  calculateButtonDisabled: {
    opacity: 0.6,
  },
  calculateButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
  },
  errorSection: {
    backgroundColor: '#FF3B30',
    margin: 16,
    padding: 16,
    borderRadius: 8,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: '#fff',
  },
  resultsSection: {
    margin: 16,
  },
  resultCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    alignItems: 'center',
  },
  resultTitle: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
  },
  resultValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  resultDescription: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  ageDiffText: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  statusCard: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  statusText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  instructionsSection: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    margin: 16,
    padding: 20,
    borderRadius: 12,
  },
  instructionsText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
});
