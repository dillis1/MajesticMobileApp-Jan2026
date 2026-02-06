/**
 * Majestic Age Score Card v1.2
 * 
 * Main tile displaying Majestic Age (biological age) and Pace of Aging.
 * Styled to match the Fitness card format with centered layout.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { PaceOfAgingResult } from '../types/healthspanV1_2';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';

// ============================================================================
// DESIGN TOKENS
// ============================================================================

const Colors = {
  cardBg: '#2C2C2E',              // Slightly lighter than screen bg for contrast
  cardBorder: '#3A3A3C',          // Subtle border for tile definition
  
  textPrimary: 'rgba(255,255,255,0.90)',
  textSecondary: 'rgba(255,255,255,0.60)',
  textMuted: 'rgba(255,255,255,0.50)',
  textTertiary: 'rgba(255,255,255,0.38)',

  // Apple Dark Mode Blue for all accents
  positive: '#0A84FF',            // Apple Blue - younger/slowing
  negative: 'rgba(255,69,58,0.90)', // Red - older/accelerating  
  neutral: '#0A84FF',             // Apple Blue - normal

  badgeBg: 'rgba(255,255,255,0.08)',
  accent: '#0A84FF',
};

// ============================================================================
// COMPONENT
// ============================================================================

interface MajesticAgeScoreCardV1_2Props {
  paceResult: PaceOfAgingResult | null;
  loading?: boolean;
  onPress?: () => void;
  locked?: boolean;
}

export function MajesticAgeScoreCardV1_2({
  paceResult,
  loading = false,
  onPress,
  locked = false,
}: MajesticAgeScoreCardV1_2Props) {
  
  // Locked state - show placeholder
  if (locked || (!paceResult && !loading)) {
    return (
      <TouchableOpacity style={styles.card} disabled activeOpacity={1}>
        <View style={styles.header}>
          <Text style={styles.title}>Majestic Age</Text>
        </View>
        <View style={styles.lockedState}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.lockedTitle}>Calibrating baseline</Text>
          <Text style={styles.lockedSubtext}>Needs more health data</Text>
        </View>
      </TouchableOpacity>
    );
  }
  
  // Loading state
  if (loading) {
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => {
          console.log('[MajesticAgeCard] onPress called (loading state)');
          onPress?.();
        }}
        activeOpacity={0.7}
        disabled={!onPress}
      >
        <View style={styles.header}>
          <Text style={styles.headerLabel}>MAJESTIC AGE</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={Colors.accent} />
          <Text style={styles.loadingText}>Calculating...</Text>
        </View>
      </TouchableOpacity>
    );
  }

  // Empty state
  if (!paceResult) {
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => {
          console.log('[MajesticAgeCard] onPress called (empty state)');
          onPress?.();
        }}
        activeOpacity={0.7}
        disabled={!onPress}
      >
        <View style={styles.header}>
          <Text style={styles.headerLabel}>MAJESTIC AGE</Text>
        </View>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Collecting data...</Text>
          <Text style={styles.emptySubtext}>
            Need at least 14 days of health data
          </Text>
        </View>
      </TouchableOpacity>
    );
  }

  const { ageNow, pace, isProvisional } = paceResult;

  // Calculate display values
  const majesticAge = ageNow.ageYears;
  const chronoAge = ageNow.chronoAgeYears;
  const delta = majesticAge - chronoAge;
  const paceMultiplier = 1 + pace;

  // Determine colors based on delta and pace
  const getDeltaColor = () => {
    if (delta < -0.5) return Colors.positive;
    if (delta > 0.5) return Colors.negative;
    return Colors.neutral;
  };

  // Get pace level label
  const getPaceLabel = () => {
    if (Math.abs(pace) < 0.05) return 'Normal';
    if (pace < -0.5) return 'Reversing';
    if (pace < 0) return 'Slowing';
    if (pace > 1) return 'Accelerated';
    return 'Elevated';
  };

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => {
        console.log('[MajesticAgeCard] onPress called');
        onPress?.();
      }}
      activeOpacity={0.7}
      disabled={!onPress}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerLabel}>MAJESTIC AGE</Text>
        {isProvisional && (
          <Text style={styles.badge}>PROVISIONAL</Text>
        )}
      </View>

      {/* Main Age Display - Centered */}
      <View style={styles.mainContent}>
        <Text style={styles.ageValue}>{majesticAge.toFixed(1)}</Text>
        <Text style={styles.ageUnit}>years</Text>
      </View>

      {/* Status Label in Chip */}
      <View style={styles.statusChip}>
        <Text style={styles.statusChipText}>
          {Math.abs(delta).toFixed(1)} years {delta < 0 ? 'younger' : 'older'}
        </Text>
      </View>

      {/* Pace Row */}
      <Text style={styles.paceRow}>
        Pace: {paceMultiplier.toFixed(2)}× • {getPaceLabel()}
      </Text>

      {/* Footer */}
      <Text style={styles.footer}>
        {ageNow.includedCount}/9 contributors
      </Text>
    </TouchableOpacity>
  );
}

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  card: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginVertical: 8,
    ...CARD_BORDER,
  },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  headerLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMuted,
    letterSpacing: 1.5,
  },
  badge: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    backgroundColor: Colors.badgeBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    letterSpacing: 0.5,
  },

  // Main content - centered age display
  mainContent: {
    alignItems: 'center',
    marginBottom: 16,
  },
  ageValue: {
    fontSize: 52,
    fontWeight: '400',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  ageUnit: {
    fontSize: 16,
    color: Colors.textMuted,
    marginTop: 4,
  },

  // Status chip
  statusChip: {
    backgroundColor: '#0A84FF',
    borderRadius: 100,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignSelf: 'center',
    marginBottom: 20,
  },
  statusChipText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },

  // Pace row
  paceRow: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
  },

  // Footer
  footer: {
    fontSize: 12,
    color: Colors.textTertiary,
    textAlign: 'center',
  },

  // Loading state
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 12,
  },

  // Empty state
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 16,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  emptySubtext: {
    fontSize: 12,
    color: Colors.textTertiary,
  },
  lockedState: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  lockIcon: {
    fontSize: 32,
    marginBottom: 12,
    opacity: 0.5,
  },
  lockedTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
    textAlign: 'center',
  },
  lockedSubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
});

export default MajesticAgeScoreCardV1_2;
