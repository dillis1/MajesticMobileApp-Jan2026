/**
 * Pace Summary Card Component
 * 
 * Displays the Pace of Aging summary with a multiplier format.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PaceOfAgingResult } from '../types/healthspanV1_2';

// ============================================================================
// DESIGN TOKENS
// ============================================================================

const HealthspanColors = {
  screenBg: '#000000',
  cardBg: '#1C1C1E',
  divider: '#2C2C2E',

  textPrimary: 'rgba(255,255,255,0.90)',
  textSecondary: 'rgba(255,255,255,0.60)',
  textTertiary: 'rgba(255,255,255,0.38)',

  positive: 'rgba(48,209,88,0.70)',  // Green - younger/slowing
  negative: 'rgba(255,69,58,0.70)',  // Red - older/accelerating
  neutral: 'rgba(10,132,255,0.70)',  // Blue - normal
};

// ============================================================================
// COMPONENT
// ============================================================================

interface PaceSummaryCardProps {
  result: PaceOfAgingResult;
}

export function PaceSummaryCard({ result }: PaceSummaryCardProps) {
  // Calculate display multiplier (1.0× = normal)
  const multiplier = result.paceMultiplierClamped ?? (1 + result.pace);

  // Determine pace interpretation
  const paceValue = result.paceClamped ?? result.pace;
  const isNormal = Math.abs(paceValue) < 0.01;
  const isSlowing = paceValue < -0.01;
  const isAccelerating = paceValue > 0.01;

  // Get color based on pace
  const getPaceColor = () => {
    if (isSlowing) return HealthspanColors.positive;
    if (isAccelerating) return HealthspanColors.negative;
    return HealthspanColors.neutral;
  };

  // Get subtitle text
  const getSubtitle = () => {
    if (isNormal) return 'Aging at normal rate';
    if (isSlowing) return `Reversing ${Math.abs(paceValue).toFixed(1)} years/year`;
    return `Aging ${paceValue.toFixed(1)} extra years/year`;
  };

  const delta = result.ageNow.deltaYears;
  const absDelta = Math.abs(delta);
  const youngerOlderText =
    absDelta < 0.05
      ? 'On pace with chronological age'
      : `${absDelta.toFixed(1)} years ${delta < 0 ? 'younger' : 'older'}`;

  return (
    <View style={styles.card}>
      <Text style={styles.heroNumber}>{result.ageNow.ageYears.toFixed(1)}</Text>
      <Text style={styles.heroLabel}>Majestic Age</Text>
      <Text style={styles.youngerOlder}>{youngerOlderText}</Text>

      <View style={styles.trendRow}>
        <Text style={styles.trendLabel}>
          30 Day Aging Trend: {multiplier.toFixed(2)}×
        </Text>
        <View style={styles.subtitleChip}>
          <Text style={styles.subtitleChipText}>{getSubtitle()}</Text>
        </View>
      </View>

      <Text style={styles.meta}>
        Δ {result.deltaYearsIn6Months >= 0 ? '+' : ''}
        {result.deltaYearsIn6Months.toFixed(2)}y projected (6mo) •{' '}
        Based on {result.basedOnDays.age}d/{result.basedOnDays.pace}d
        {result.isProvisional ? ' • Provisional' : ''}
      </Text>
    </View>
  );
}

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  card: {
    padding: 16,
    marginBottom: 16,
  },
  heroNumber: {
    fontSize: 56,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  heroLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: HealthspanColors.textSecondary,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 6,
  },
  youngerOlder: {
    fontSize: 15,
    fontWeight: '500',
    color: HealthspanColors.textPrimary,
    textAlign: 'center',
    marginBottom: 16,
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  trendLabel: {
    fontSize: 13,
    color: HealthspanColors.textSecondary,
    flex: 1,
  },
  subtitleChip: {
    backgroundColor: '#0A84FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    flexShrink: 0,
  },
  subtitleChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  meta: {
    fontSize: 12,
    color: HealthspanColors.textTertiary,
    lineHeight: 16,
    textAlign: 'center',
  },
});

export default PaceSummaryCard;


