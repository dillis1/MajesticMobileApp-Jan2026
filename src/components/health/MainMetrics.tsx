import React, { memo, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated } from 'react-native';
import { useMetricCalculations } from '../../hooks/useMetricCalculations';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import { TrainingLoadMetrics } from '../../types/trainingLoad';
import CircularMetric from './CircularMetric';

interface MainMetricsProps {
  recovery: number;
  strain: number;
  sleep: number;
  readiness: number;
  stressScore?: number;
  stabilityScore?: number;
  fitnessScore?: number;
  trainingLoadMetrics?: TrainingLoadMetrics | null;
  majesticAge?: number | null;
  chronologicalAge?: number | null;
  onStressPress?: () => void;
  onReadinessPress?: () => void;
  onSleepPress?: () => void;
  onStabilityPress?: () => void;
  onTrainingLoadPress?: () => void;
  onFitnessPress?: () => void;
  onMajesticAgePress?: () => void;
  isReadinessDataLoaded?: boolean;
  scrollY?: Animated.Value;
}

const MainMetrics: React.FC<MainMetricsProps> = memo(({ recovery, strain, sleep, readiness, stressScore, stabilityScore, fitnessScore, trainingLoadMetrics, majesticAge, chronologicalAge, onStressPress, onReadinessPress, onSleepPress, onStabilityPress, onTrainingLoadPress, onFitnessPress, onMajesticAgePress, isReadinessDataLoaded = false, scrollY }) => {
  const { calculations, strainProgress, sleepProgress } = useMetricCalculations({
    recovery,
    strain,
    sleep,
    readiness,
    stressScore
  });

  const handleReadinessPress = useCallback(() => {
    onReadinessPress?.();
  }, [onReadinessPress]);

  const handleSleepPress = useCallback(() => {
    onSleepPress?.();
  }, [onSleepPress]);

  const handleStressPress = useCallback(() => {
    onStressPress?.();
  }, [onStressPress]);

  const handleTrainingLoadPress = useCallback(() => {
    onTrainingLoadPress?.();
  }, [onTrainingLoadPress]);

  const handleFitnessPress = useCallback(() => {
    onFitnessPress?.();
  }, [onFitnessPress]);

  // Training load helper functions
  const getTrainingLoadColor = useCallback((ratio: number) => {
    if (ratio < 0.7) return HEALTH_COLORS.readiness.poor; // Under-training
    if (ratio <= 1.3) return HEALTH_COLORS.readiness.high; // Optimal
    if (ratio <= 1.5) return HEALTH_COLORS.readiness.medium; // Overreaching
    return HEALTH_COLORS.readiness.poor; // Overtraining
  }, []);

  const getTrainingLoadStatus = useCallback((ratio: number) => {
    if (ratio < 0.7) return 'UNDER-TRAINING';
    if (ratio <= 1.3) return 'OPTIMAL';
    if (ratio <= 1.5) return 'OVERREACHING';
    return 'OVERTRAINING';
  }, []);

  // Majestic Age helper functions
  const getMajesticAgeColor = useCallback((majesticAge: number, chronologicalAge: number) => {
    const diff = majesticAge - chronologicalAge;
    if (diff < -1) return HEALTH_COLORS.majesticAge.younger;
    if (diff > 1) return HEALTH_COLORS.majesticAge.older;
    return HEALTH_COLORS.majesticAge.same;
  }, []);

  const getMajesticAgeStatus = useCallback((majesticAge: number, chronologicalAge: number) => {
    const diff = majesticAge - chronologicalAge;
    if (diff < -1) return 'YOUNGER';
    if (diff > 1) return 'OLDER';
    return 'SAME';
  }, []);

  const handleMajesticAgePress = useCallback(() => {
    onMajesticAgePress?.();
  }, [onMajesticAgePress]);

  // Hide title when scrolling
  const titleOpacity = scrollY
    ? scrollY.interpolate({
        inputRange: [0, 50],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      })
    : 1;

  // Make rings smaller when scrolling using scale transform
  const ringScale = scrollY
    ? scrollY.interpolate({
        inputRange: [0, 50],
        outputRange: [1, 0.77], // Scale from 100% to 77% (130 -> 100)
        extrapolate: 'clamp',
      })
    : 1;

  return (
    <View style={styles.container}>
      <View style={styles.headerContainer}>
        <Animated.Text style={[styles.sectionTitle, { opacity: titleOpacity }]}>
          Today's Metrics
        </Animated.Text>
      </View>
      
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={styles.scrollView}
      >
        <TouchableOpacity 
          style={styles.metricContainer}
          onPress={handleReadinessPress}
          activeOpacity={0.7}
        >
          <Animated.View style={{ transform: [{ scale: ringScale }] }}>
            <CircularMetric
              title="Readiness"
              value={readiness.toString()}
              unit="%"
              icon="target"
              progress={readiness}
              color="readiness"
              size={130}
            />
          </Animated.View>
          <Text style={[styles.statusText, { color: calculations.readiness.color }]}>
            {calculations.readiness.status}
          </Text>
        </TouchableOpacity>

        <View style={styles.metricContainer}>
          <Animated.View style={{ transform: [{ scale: ringScale }] }}>
            <CircularMetric
              title="Recovery"
              value={recovery.toString()}
              unit="%"
              icon="arrow.clockwise"
              progress={recovery}
              color="recovery"
              size={130}
            />
          </Animated.View>
          <Text style={[styles.statusText, { color: calculations.recovery.color }]}>
            {calculations.recovery.status}
          </Text>
        </View>

        <View style={styles.metricContainer}>
          <Animated.View style={{ transform: [{ scale: ringScale }] }}>
            <CircularMetric
              title="Strain"
              value={strain.toString()}
              unit="/21"
              icon="bolt.fill"
              progress={strainProgress}
              color="strain"
              size={130}
            />
          </Animated.View>
          <Text style={[styles.statusText, { color: calculations.strain.color }]}>
            {calculations.strain.status}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.metricContainer}
          onPress={handleSleepPress}
          activeOpacity={0.7}
        >
          <Animated.View style={{ transform: [{ scale: ringScale }] }}>
            <CircularMetric
              title="Sleep"
              value={sleep.toFixed(1)}
              unit="hrs"
              icon="moon.zzz.fill"
              progress={sleepProgress}
              color="sleep"
              size={130}
            />
          </Animated.View>
          <Text style={[styles.statusText, { color: calculations.sleep.color }]}>
            {calculations.sleep.status}
          </Text>
        </TouchableOpacity>

        {stressScore !== undefined && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={handleStressPress}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: ringScale }] }}>
              <CircularMetric
                title="Stress"
                value={stressScore.toString()}
                unit="%"
                icon="brain.head.profile"
                progress={stressScore}
                color="stress"
                size={130}
              />
            </Animated.View>
            <Text style={[styles.statusText, { color: calculations.stress.color }]}>
              {calculations.stress.status}
            </Text>
          </TouchableOpacity>
        )}

        {stabilityScore !== undefined && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={() => {
              console.log('🔍 Stability card pressed, score:', stabilityScore);
              onStabilityPress?.();
            }}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: ringScale }] }}>
              <CircularMetric
                title="Stability"
                value={stabilityScore.toString()}
                unit="%"
                icon="chart.bar.fill"
                progress={stabilityScore}
                color="stability"
                size={130}
              />
            </Animated.View>
            <Text style={[styles.statusText, { color: HEALTH_COLORS.stability.stable }]}>
              Stable
            </Text>
          </TouchableOpacity>
        )}

        {trainingLoadMetrics && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={handleTrainingLoadPress}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: ringScale }] }}>
              <CircularMetric
                title="Training Load"
                value={trainingLoadMetrics.loadRatio.toFixed(1)}
                unit="ratio"
                icon="dumbbell.fill"
                progress={Math.min(trainingLoadMetrics.loadRatio * 50, 100)}
                color="training"
                size={130}
              />
            </Animated.View>
            <Text style={[styles.statusText, { color: getTrainingLoadColor(trainingLoadMetrics.loadRatio) }]}>
              {getTrainingLoadStatus(trainingLoadMetrics.loadRatio)}
            </Text>
          </TouchableOpacity>
        )}

        {fitnessScore !== undefined && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={handleFitnessPress}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: ringScale }] }}>
              <CircularMetric
                title="Fitness"
                value={fitnessScore.toFixed(1)}
                unit="%"
                icon="figure.run"
                progress={fitnessScore}
                color="fitness"
                size={130}
              />
            </Animated.View>
            <Text style={[styles.statusText, { color: HEALTH_COLORS.fitness.good }]}>
              Good
            </Text>
          </TouchableOpacity>
        )}

        {chronologicalAge !== null && (
          <TouchableOpacity 
            style={styles.metricContainer}
            onPress={handleMajesticAgePress}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ scale: ringScale }] }}>
              <CircularMetric
                title="Majestic Age"
                value={majesticAge !== null ? majesticAge.toFixed(1) : '...'}
                unit="years"
                icon="dna"
                progress={majesticAge !== null ? Math.min(Math.max(majesticAge / chronologicalAge * 50, 0), 100) : 0}
                color="majesticAge"
                size={130}
              />
            </Animated.View>
            {majesticAge !== null ? (
              <Text style={[styles.statusText, { color: getMajesticAgeColor(majesticAge, chronologicalAge) }]}>
                {getMajesticAgeStatus(majesticAge, chronologicalAge)}
              </Text>
            ) : (
              <Text style={[styles.statusText, { color: HEALTH_COLORS.text.secondary }]}>
                CALCULATING
              </Text>
            )}
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    paddingVertical: 0,
    backgroundColor: 'transparent',
  },
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  scrollView: {
    height: 200,
  },
  scrollContent: {
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  metricContainer: {
    alignItems: 'center',
    marginHorizontal: 20,
    minWidth: 130,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});

export default MainMetrics;
