/**
 * SignalRingRow - Horizontal row of Oura-style signal rings
 * 
 * Displays compact signal rings for all key health metrics:
 * - Sleep, Readiness, Stress, Physical Effort
 * - Training Load, Aging, Symptom Radar, Fitness
 */

import React, { memo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import SignalRingCompact from './ui/SignalRingCompact';
import { SFIconName } from './ui/SFIcon';

interface SignalConfig {
  displayValue: string;
  fillPercent: number;
  icon: SFIconName;
  label: string;
  onPress?: () => void;
}

interface SignalRingRowProps {
  // Core signals
  sleep?: { score: number; onPress?: () => void };
  readiness?: { score: number; onPress?: () => void };
  stress?: { score: number; onPress?: () => void };
  physicalEffort?: { displayValue: number; fillPercent: number; onPress?: () => void };
  
  // Extended signals
  trainingLoad?: { score: number; onPress?: () => void };
  aging?: { score: number; onPress?: () => void };
  symptomRadar?: { score: number; onPress?: () => void };
  fitness?: { score: number; onPress?: () => void };
}

const SignalRingRow: React.FC<SignalRingRowProps> = memo(({
  sleep,
  readiness,
  stress,
  physicalEffort,
  trainingLoad,
  aging,
  symptomRadar,
  fitness,
}) => {
  // Build signal data array in display order
  const signals: SignalConfig[] = [];

  // Sleep
  if (sleep) {
    signals.push({
      displayValue: String(Math.round(sleep.score)),
      fillPercent: Math.min(Math.max(sleep.score, 0), 100),
      icon: 'moon.zzz.fill',
      label: 'Sleep',
      onPress: sleep.onPress,
    });
  }

  // Readiness
  if (readiness) {
    signals.push({
      displayValue: String(Math.round(readiness.score)),
      fillPercent: Math.min(Math.max(readiness.score, 0), 100),
      icon: 'sparkles',
      label: 'Readiness',
      onPress: readiness.onPress,
    });
  }

  // Stress (inverted - lower is better, so high score = low fill)
  if (stress) {
    signals.push({
      displayValue: String(Math.round(stress.score)),
      fillPercent: Math.min(Math.max(stress.score, 0), 100),
      icon: 'activity',
      label: 'Stress',
      onPress: stress.onPress,
    });
  }

  // Physical Effort - shows kcal as display value, % of baseline as ring fill
  if (physicalEffort) {
    signals.push({
      displayValue: String(Math.round(physicalEffort.displayValue)),
      fillPercent: Math.min(Math.max(physicalEffort.fillPercent, 0), 100),
      icon: 'shoe.fill',
      label: 'Effort',
      onPress: physicalEffort.onPress,
    });
  }

  // Training Load
  if (trainingLoad) {
    signals.push({
      displayValue: String(Math.round(trainingLoad.score)),
      fillPercent: Math.min(Math.max(trainingLoad.score, 0), 100),
      icon: 'dumbbell.fill',
      label: 'Training',
      onPress: trainingLoad.onPress,
    });
  }

  // Aging (Majestic Age - biological age in years)
  if (aging) {
    signals.push({
      displayValue: String(Math.round(aging.score)),
      fillPercent: Math.min(Math.max(aging.score, 0), 100), // Age as percentage (capped at 100)
      icon: 'dna',
      label: 'Aging',
      onPress: aging.onPress,
    });
  }

  // Symptom Radar
  if (symptomRadar) {
    signals.push({
      displayValue: String(Math.round(symptomRadar.score)),
      fillPercent: Math.min(Math.max(symptomRadar.score, 0), 100),
      icon: 'target',
      label: 'Radar',
      onPress: symptomRadar.onPress,
    });
  }

  // Fitness
  if (fitness) {
    signals.push({
      displayValue: String(Math.round(fitness.score)),
      fillPercent: Math.min(Math.max(fitness.score, 0), 100),
      icon: 'bolt.fill',
      label: 'Fitness',
      onPress: fitness.onPress,
    });
  }

  if (signals.length === 0) {
    return null;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
      style={styles.scrollView}
    >
      {signals.map((signal) => (
        <SignalRingCompact
          key={signal.label}
          displayValue={signal.displayValue}
          fillPercent={signal.fillPercent}
          icon={signal.icon}
          label={signal.label}
          onPress={signal.onPress}
        />
      ))}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  scrollView: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
});

export default SignalRingRow;
