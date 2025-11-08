// Majestic Age Integration Demo
// Shows how the Majestic Age card appears in the existing metrics grid

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import CircularMetric from './health/CircularMetric';

interface MajesticAgeDemoProps {
  onPress?: () => void;
}

export const MajesticAgeDemo: React.FC<MajesticAgeDemoProps> = ({ onPress }) => {
  const [majesticAge] = useState(32.5); // Example Majestic Age
  const [chronologicalAge] = useState(35); // Example chronological age

  const getMajesticAgeColor = (majesticAge: number, chronologicalAge: number) => {
    const diff = majesticAge - chronologicalAge;
    if (diff < -1) return HEALTH_COLORS.majesticAge.younger;
    if (diff > 1) return HEALTH_COLORS.majesticAge.older;
    return HEALTH_COLORS.majesticAge.same;
  };

  const getMajesticAgeStatus = (majesticAge: number, chronologicalAge: number) => {
    const diff = majesticAge - chronologicalAge;
    if (diff < -1) return 'YOUNGER';
    if (diff > 1) return 'OLDER';
    return 'SAME';
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Majestic Age Card Integration</Text>
      <Text style={styles.subtitle}>
        This is how the Majestic Age card will appear in your existing metrics grid
      </Text>
      
      <View style={styles.metricContainer}>
        <TouchableOpacity 
          style={styles.metricWrapper}
          onPress={onPress}
          activeOpacity={0.7}
        >
          <CircularMetric
            title="Majestic Age"
            value={majesticAge.toFixed(1)}
            unit="years"
            icon="🧬"
            progress={Math.min(Math.max(majesticAge / chronologicalAge * 50, 0), 100)}
            color="majesticAge"
            size={160}
          />
          <Text style={[styles.statusText, { color: getMajesticAgeColor(majesticAge, chronologicalAge) }]}>
            {getMajesticAgeStatus(majesticAge, chronologicalAge)}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoContainer}>
        <Text style={styles.infoTitle}>Integration Details:</Text>
        <Text style={styles.infoText}>
          • Added to existing horizontal scroll view{'\n'}
          • Uses same CircularMetric component{'\n'}
          • Color-coded based on age difference{'\n'}
          • Tappable to show detailed breakdown{'\n'}
          • Only shows when Majestic Age is calculated
        </Text>
      </View>

      <TouchableOpacity 
        style={styles.button}
        onPress={() => Alert.alert('Majestic Age', 'This would open the detailed breakdown screen')}
      >
        <Text style={styles.buttonText}>Test Tap Action</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
    padding: 20,
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 30,
    textAlign: 'center',
    lineHeight: 22,
  },
  metricContainer: {
    alignItems: 'center',
    marginBottom: 30,
  },
  metricWrapper: {
    alignItems: 'center',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  infoContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
    width: '100%',
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
  },
  infoText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
  button: {
    backgroundColor: HEALTH_COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});


