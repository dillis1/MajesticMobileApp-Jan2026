import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';

interface MajesticAgeScoreCardProps {
  majesticAge: number;
  chronologicalAge: number;
  paceOfAging?: number | null; // Pace of aging ratio (optional, will calculate if not provided)
  isRealData?: boolean;
  onPress?: () => void;
}

// Pace of Aging Level Mapping and Advice
interface PaceOfAgingLevelInfo {
  label: string;
  cue: string;
  advice: string;
}

const getPaceOfAgingLevel = (paceScore: number): PaceOfAgingLevelInfo => {
  if (paceScore <= 0.90) {
    return {
      label: 'Regenerative Pace',
      cue: "You're aging slower than average — a sign of strong recovery balance.",
      advice: 'Exceptional resilience — your body is renewing efficiently.',
    };
  } else if (paceScore <= 1.00) {
    return {
      label: 'Balanced Pace',
      cue: "You're aging slower than average — a sign of strong recovery balance.",
      advice: 'Stable and healthy rhythm — consistent recovery keeps this steady.',
    };
  } else if (paceScore <= 1.10) {
    return {
      label: 'Slight Acceleration',
      cue: 'Your current pace is slightly above average — often linked to stress or recovery gaps.',
      advice: 'Mild strain detected — extra rest and recovery will restore balance.',
    };
  } else {
    return {
      label: 'Accelerated Pace',
      cue: 'Your current pace is slightly above average — often linked to stress or recovery gaps.',
      advice: 'System under load — focus on quality sleep, nutrition, and lower stress.',
    };
  }
};

const MajesticAgeScoreCard: React.FC<MajesticAgeScoreCardProps> = memo(({
  majesticAge,
  chronologicalAge,
  paceOfAging,
  isRealData = false,
  onPress,
}) => {
  const ageDifference = majesticAge - chronologicalAge;
  
  // Calculate pace score: use provided paceOfAging or calculate from age ratio
  const paceScore = useMemo(() => {
    if (paceOfAging !== null && paceOfAging !== undefined) {
      return paceOfAging;
    }
    // Fallback: calculate from age ratio
    return chronologicalAge > 0 ? majesticAge / chronologicalAge : 1.0;
  }, [paceOfAging, majesticAge, chronologicalAge]);

  // Get pace level info
  const paceLevel = useMemo(() => {
    return getPaceOfAgingLevel(paceScore);
  }, [paceScore]);

  // Calculate conditional subtext
  const subtext = useMemo(() => {
    const diff = Math.abs(ageDifference);
    if (ageDifference < -1) {
      // Majestic Age is younger than chronological age
      return `${Math.abs(ageDifference).toFixed(1)} years younger than your chronological age.`;
    } else if (ageDifference > 1) {
      // Majestic Age is older than chronological age → no text
      return null;
    } else if (diff <= 1) {
      // Within ± 1 year
      return 'In line with your chronological age.';
    }
    return null;
  }, [ageDifference]);
  
  const scoreColor = useMemo(() => {
    if (ageDifference < -1) return HEALTH_COLORS.majesticAge.younger;
    if (ageDifference > 1) return HEALTH_COLORS.majesticAge.older;
    return HEALTH_COLORS.majesticAge.same;
  }, [ageDifference]);

  const CardContent = () => (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Header with title */}
        <View style={styles.header}>
          <Text style={styles.title}>MAJESTIC AGE / PACE OF AGING</Text>
        </View>

        {/* Large Age Score Display */}
        <View style={styles.scoreRow}>
          <Text style={styles.scoreLabel}>Majestic Age </Text>
          <Text style={[styles.scoreValue, { color: scoreColor }]}>
            {majesticAge.toFixed(1)}
          </Text>
        </View>
        
        {/* Conditional Subtext */}
        {subtext && (
          <Text style={styles.subtext}>{subtext}</Text>
        )}

        {/* Pace of Aging Label */}
        <Text style={styles.paceLabel}>Pace of Aging</Text>
        
        {/* Level Info */}
        <View style={styles.levelInfo}>
          <Text style={styles.primaryLabel}>{paceLevel.label}</Text>
          <Text style={styles.secondaryLabel}>{paceLevel.cue}</Text>
          <Text style={styles.shortAdvice}>{paceLevel.advice}</Text>
        </View>
        
        {/* Sample Data Indicator */}
        {!isRealData && (
          <Text style={styles.sampleDataText}>Sample Data</Text>
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} style={styles.touchable} activeOpacity={0.6}>
        <CardContent />
      </TouchableOpacity>
    );
  }

  return <CardContent />;
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 16,
    marginVertical: 8,
    overflow: 'hidden',
  },
  touchable: {
    borderRadius: 16,
  },
  content: {
    padding: 20,
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
    justifyContent: 'center',
  },
  scoreLabel: {
    fontSize: 24,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginRight: 8,
  },
  scoreValue: {
    fontSize: 48,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    letterSpacing: -1,
    lineHeight: 54,
  },
  scoreUnit: {
    fontSize: 20,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginLeft: 4,
  },
  subtext: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 16,
    textAlign: 'center',
  },
  paceLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  levelInfo: {
    alignItems: 'center',
    marginTop: 8,
  },
  primaryLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  secondaryLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
    textAlign: 'center',
  },
  shortAdvice: {
    fontSize: 13,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  sampleDataText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 8,
  },
});

export default MajesticAgeScoreCard;

