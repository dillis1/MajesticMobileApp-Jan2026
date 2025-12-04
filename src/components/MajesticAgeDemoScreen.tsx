// Majestic Age Demo Screen
// Demo screen showcasing the Majestic Age and Aging Score functionality

import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { MajesticAgeCard } from '../components/MajesticAgeCard';
import { MajesticAgeBreakdownScreen } from '../components/MajesticAgeBreakdownScreen';
import { Sex } from '../types/majesticAge';

export const MajesticAgeDemoScreen: React.FC = () => {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [chronologicalAge, setChronologicalAge] = useState('35');
  const [sex, setSex] = useState<Sex>('male');
  const [hasCalculated, setHasCalculated] = useState(false);

  const handleCalculate = () => {
    setHasCalculated(true);
  };

  const handleShowBreakdown = () => {
    if (!hasCalculated) {
      Alert.alert('Analysis Required', 'Please calculate your Majestic Age first to view the detailed breakdown.');
      return;
    }
    setShowBreakdown(true);
  };

  const handleBack = () => {
    setShowBreakdown(false);
  };

  if (showBreakdown) {
    return (
      <MajesticAgeBreakdownScreen
        chronologicalAge={parseInt(chronologicalAge)}
        sex={sex}
        onBack={handleBack}
      />
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Majestic Age & Aging Score</Text>
        <Text style={styles.subtitle}>
          Advanced biological aging analysis using HRV, heart rate, sleep, and temperature data
        </Text>
      </View>

      {/* User Input Section */}
      <View style={styles.inputSection}>
        <Text style={styles.inputTitle}>User Information</Text>
        
        <View style={styles.inputRow}>
          <Text style={styles.inputLabel}>Chronological Age:</Text>
          <TextInput
            style={styles.input}
            value={chronologicalAge}
            onChangeText={setChronologicalAge}
            keyboardType="numeric"
            placeholder="35"
          />
        </View>

        <View style={styles.inputRow}>
          <Text style={styles.inputLabel}>Sex:</Text>
          <View style={styles.sexButtons}>
            <TouchableOpacity
              style={[styles.sexButton, sex === 'male' && styles.sexButtonActive]}
              onPress={() => setSex('male')}
            >
              <Text style={[styles.sexButtonText, sex === 'male' && styles.sexButtonTextActive]}>
                Male
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.sexButton, sex === 'female' && styles.sexButtonActive]}
              onPress={() => setSex('female')}
            >
              <Text style={[styles.sexButtonText, sex === 'female' && styles.sexButtonTextActive]}>
                Female
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Majestic Age Card */}
      <MajesticAgeCard
        chronologicalAge={parseInt(chronologicalAge) || 35}
        sex={sex}
        onCalculate={handleCalculate}
      />

      {/* Action Buttons */}
      <View style={styles.actionSection}>
        <TouchableOpacity style={styles.breakdownButton} onPress={handleShowBreakdown}>
          <Text style={styles.breakdownButtonText}>View Detailed Breakdown</Text>
        </TouchableOpacity>
      </View>

      {/* Information Section */}
      <View style={styles.infoSection}>
        <Text style={styles.infoTitle}>About Majestic Age</Text>
        
        <View style={styles.infoCard}>
          <Text style={styles.infoCardTitle}>🧬 Biological Autonomic Index (BAI)</Text>
          <Text style={styles.infoCardText}>
            A composite measure combining HRV, resting heart rate, sleep efficiency, and sleep timing variability. 
            Lower BAI indicates better autonomic nervous system health.
          </Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.infoCardTitle}>🎂 Majestic Age</Text>
          <Text style={styles.infoCardText}>
            Your biological age calculated as: Chronological Age + 3.0 × BAI. 
            Clamped to ±8 years from chronological age for stability.
          </Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.infoCardTitle}>⏱️ Pace of Aging</Text>
          <Text style={styles.infoCardText}>
            A hybrid model tracking how fast your physiology is changing over time. 
            1.0 = expected pace, {'<'}1.0 = slower aging, {'>'}1.0 = faster aging.
          </Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.infoCardTitle}>📊 Data Requirements</Text>
          <Text style={styles.infoCardText}>
            • ≥30 nights for Majestic Age calculation{'\n'}
            • ≥90 days for stable Pace of Aging{'\n'}
            • Minimum 3 hours in bed per night{'\n'}
            • Illness-suspect nights are weighted appropriately
          </Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.infoCardTitle}>🔬 HealthKit Data Sources</Text>
          <Text style={styles.infoCardText}>
            • HRV: HeartRateVariabilitySDNN (nightly median preferred){'\n'}
            • RHR: RestingHeartRate (5th percentile sleep HR fallback){'\n'}
            • Sleep: SleepAnalysis with stages{'\n'}
            • Temperature: AppleSleepingWristTemperature (BodyTemperature fallback)
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Majestic Age uses advanced algorithms to analyze your biological aging patterns.
        </Text>
        <Text style={styles.footerText}>
          Results are for informational purposes only and should not replace medical advice.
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
  header: {
    backgroundColor: '#fff',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e8e8e8',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    lineHeight: 22,
  },
  inputSection: {
    backgroundColor: '#fff',
    margin: 16,
    padding: 20,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  inputTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 16,
    color: '#666',
    width: 120,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d9d9d9',
    borderRadius: 6,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  sexButtons: {
    flexDirection: 'row',
    flex: 1,
  },
  sexButton: {
    flex: 1,
    padding: 12,
    borderWidth: 1,
    borderColor: '#d9d9d9',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  sexButtonActive: {
    backgroundColor: '#1890FF',
    borderColor: '#1890FF',
  },
  sexButtonText: {
    fontSize: 16,
    color: '#666',
  },
  sexButtonTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  actionSection: {
    margin: 16,
  },
  breakdownButton: {
    backgroundColor: '#52C41A',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  breakdownButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  infoSection: {
    margin: 16,
  },
  infoTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 16,
  },
  infoCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  infoCardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  infoCardText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  footer: {
    padding: 20,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
    marginBottom: 4,
    lineHeight: 16,
  },
});



