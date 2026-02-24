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
  locked?: boolean;
}

interface SignalRingRowProps {
  // Core signals - add locked property
  sleep?: { score: number; onPress?: () => void; locked?: boolean };
  readiness?: { score: number; onPress?: () => void; locked?: boolean };
  stress?: { score: number; onPress?: () => void; locked?: boolean };
  physicalEffort?: { displayValue: number; fillPercent: number; onPress?: () => void; locked?: boolean };
  
  // Extended signals
  plan?: { score: number; onPress?: () => void; locked?: boolean };
  trainingLoad?: { score: number; onPress?: () => void; locked?: boolean };
  aging?: { score: number; onPress?: () => void; locked?: boolean };
  symptomRadar?: { score: number; onPress?: () => void; locked?: boolean };
  fitness?: { score: number; onPress?: () => void; locked?: boolean };
  /** When provided, tiles are rendered in this order (keys match prop names). */
  tileOrder?: (keyof SignalRingRowProps)[];
}

export const DEFAULT_TILE_ORDER: (keyof SignalRingRowProps)[] = [
  'sleep', 'readiness', 'plan', 'stress', 'physicalEffort', 'trainingLoad', 'aging', 'symptomRadar', 'fitness',
];

export const NO_SLEEP_TILE_ORDER: (keyof SignalRingRowProps)[] = [
  'plan', 'stress', 'physicalEffort', 'trainingLoad', 'aging', 'symptomRadar', 'fitness', 'sleep', 'readiness',
];

const SignalRingRow: React.FC<SignalRingRowProps> = memo(({
  sleep,
  readiness,
  stress,
  physicalEffort,
  plan,
  trainingLoad,
  aging,
  symptomRadar,
  fitness,
  tileOrder = DEFAULT_TILE_ORDER,
}) => {
  type TileKey = 'sleep' | 'readiness' | 'stress' | 'physicalEffort' | 'plan' | 'trainingLoad' | 'aging' | 'symptomRadar' | 'fitness';
  const buildConfigs = (): Partial<Record<TileKey, SignalConfig>> => {
    const c: Partial<Record<TileKey, SignalConfig>> = {};
    if (sleep) c.sleep = { displayValue: sleep.locked ? '--' : String(Math.round(sleep.score)), fillPercent: sleep.locked ? 0 : Math.min(Math.max(sleep.score, 0), 100), icon: 'moon.zzz.fill', label: 'Sleep', onPress: sleep.locked ? undefined : sleep.onPress, locked: sleep.locked };
    if (readiness) c.readiness = { displayValue: readiness.locked ? '--' : String(Math.round(readiness.score)), fillPercent: readiness.locked ? 0 : Math.min(Math.max(readiness.score, 0), 100), icon: 'sparkles', label: 'Readiness', onPress: readiness.locked ? undefined : readiness.onPress, locked: readiness.locked };
    if (plan) c.plan = { displayValue: plan.locked ? '--' : String(Math.round(plan.score)), fillPercent: plan.locked ? 0 : Math.min(Math.max(plan.score, 0), 100), icon: 'checklist', label: 'Plan', onPress: plan.locked ? undefined : plan.onPress, locked: plan.locked };
    if (stress) c.stress = { displayValue: stress.locked ? '--' : String(Math.round(stress.score)), fillPercent: stress.locked ? 0 : Math.min(Math.max(stress.score, 0), 100), icon: 'activity', label: 'Stress', onPress: stress.locked ? undefined : stress.onPress, locked: stress.locked };
    if (physicalEffort) c.physicalEffort = { displayValue: physicalEffort.locked ? '--' : String(Math.round(physicalEffort.displayValue)), fillPercent: physicalEffort.locked ? 0 : Math.min(Math.max(physicalEffort.fillPercent, 0), 100), icon: 'shoe.fill', label: 'Effort', onPress: physicalEffort.locked ? undefined : physicalEffort.onPress, locked: physicalEffort.locked };
    if (trainingLoad) c.trainingLoad = { displayValue: trainingLoad.locked ? '--' : String(Math.round(trainingLoad.score)), fillPercent: trainingLoad.locked ? 0 : Math.min(Math.max(trainingLoad.score, 0), 100), icon: 'dumbbell.fill', label: 'Training', onPress: trainingLoad.locked ? undefined : trainingLoad.onPress, locked: trainingLoad.locked };
    if (aging) c.aging = { displayValue: aging.locked ? '--' : String(Math.round(aging.score)), fillPercent: aging.locked ? 0 : Math.min(Math.max(aging.score, 0), 100), icon: 'dna', label: 'Aging', onPress: aging.locked ? undefined : aging.onPress, locked: aging.locked };
    if (symptomRadar) c.symptomRadar = { displayValue: symptomRadar.locked ? '--' : String(Math.round(symptomRadar.score)), fillPercent: symptomRadar.locked ? 0 : Math.min(Math.max(symptomRadar.score, 0), 100), icon: 'target', label: 'Radar', onPress: symptomRadar.locked ? undefined : symptomRadar.onPress, locked: symptomRadar.locked };
    if (fitness) c.fitness = { displayValue: fitness.locked ? '--' : String(Math.round(fitness.score)), fillPercent: fitness.locked ? 0 : Math.min(Math.max(fitness.score, 0), 100), icon: 'bolt.fill', label: 'Fitness', onPress: fitness.locked ? undefined : fitness.onPress, locked: fitness.locked };
    return c;
  };
  const configs = buildConfigs();
  const order = (tileOrder || DEFAULT_TILE_ORDER).filter((k): k is TileKey => k !== 'tileOrder' && configs[k as TileKey] != null);
  const signals: SignalConfig[] = order.map((key) => configs[key]).filter((c): c is SignalConfig => c != null);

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
          locked={signal.locked}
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
