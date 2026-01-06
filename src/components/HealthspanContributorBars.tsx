/**
 * Healthspan Contributor Bars Component
 * 
 * WHOOP-style bidirectional bars showing contributor impacts on biological age.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import { ContributorResult, ContributorDomain, HealthspanAgeResult } from '../types/healthspanV1_2';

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

  positive: 'rgba(48,209,88,0.70)',  // Green - younger
  negative: 'rgba(255,69,58,0.70)',  // Red - older
  track: 'rgba(255,255,255,0.22)',
};

// Domain hints
const DOMAIN_HINTS: Record<ContributorDomain, string> = {
  'Sleep Health': 'Sleep patterns have long-term effects on biological age.',
  'Physical Activity': 'Regular movement supports metabolic and cardiovascular health.',
  'Fitness': 'Cardiorespiratory and body composition markers.',
};

// Bar max years for normalization
const BAR_MAX_YEARS = 3.0;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function formatDelta(years: number): string {
  const sign = years >= 0 ? '+' : '';
  return `${sign}${years.toFixed(1)}y`;
}

function getDeltaStyle(ageImpactYears: number): object {
  if (ageImpactYears < -0.01) return styles.rowDeltaPositive;
  if (ageImpactYears > 0.01) return styles.rowDeltaNegative;
  return styles.rowDeltaNeutral;
}

// ============================================================================
// CONTRIBUTOR ROW COMPONENT
// ============================================================================

interface ContributorRowProps {
  contributor: ContributorResult;
}

function ContributorRow({ contributor }: ContributorRowProps) {
  const [expanded, setExpanded] = useState(false);

  // Calculate bar magnitude (0-1)
  const magnitude = Math.min(Math.abs(contributor.ageImpactYears), BAR_MAX_YEARS) / BAR_MAX_YEARS;
  const isNegative = contributor.ageImpactYears < 0; // Younger = green bar on left
  const isPositive = contributor.ageImpactYears > 0; // Older = red bar on right

  if (!contributor.included) {
    return (
      <View style={[styles.contributorRow, styles.rowExcluded]}>
        <View style={styles.rowHeader}>
          <Text style={styles.rowLabel}>{contributor.label}</Text>
          <Text style={styles.excludedLabel}>Missing data</Text>
        </View>
      </View>
    );
  }

  return (
    <TouchableOpacity
      style={styles.contributorRow}
      onPress={() => setExpanded(!expanded)}
      activeOpacity={0.7}
    >
      <View style={styles.rowHeader}>
        <Text style={styles.rowLabel}>{contributor.label}</Text>
        <Text style={[styles.rowDelta, getDeltaStyle(contributor.ageImpactYears)]}>
          {formatDelta(contributor.ageImpactYears)}
        </Text>
      </View>

      {/* Bar visualization */}
      <View style={styles.barContainer}>
        <View style={styles.barTrack}>
          {/* Left half (negative/younger impacts) */}
          <View style={styles.barHalfLeft}>
            {isNegative ? (
              <>
                <View style={{ flex: 1 - magnitude }} />
                <View style={[styles.barFill, styles.barFillPositive, { flex: magnitude }]} />
              </>
            ) : (
              <View style={{ flex: 1 }} />
            )}
          </View>

          {/* Center midline */}
          <View style={styles.barMidline} />

          {/* Right half (positive/older impacts) */}
          <View style={styles.barHalfRight}>
            {isPositive ? (
              <>
                <View style={[styles.barFill, styles.barFillNegative, { flex: magnitude }]} />
                <View style={{ flex: 1 - magnitude }} />
              </>
            ) : (
              <View style={{ flex: 1 }} />
            )}
          </View>
        </View>
      </View>

      {/* Metadata line */}
      <Text style={styles.rowMeta}>
        {contributor.valueText} • {contributor.referentText}
      </Text>

      {/* Expanded details */}
      {expanded && (
        <View style={styles.expanded}>
          <Text style={styles.expandedText}>
            <Text style={styles.expandedHighlight}>Your average:</Text> {contributor.valueText}
          </Text>
          <Text style={styles.expandedText}>
            <Text style={styles.expandedHighlight}>Reference:</Text> {contributor.referentText}
          </Text>
          <Text style={styles.expandedText}>
            <Text style={styles.expandedHighlight}>Estimated impact:</Text> {formatDelta(contributor.ageImpactYears)}
          </Text>
          {contributor.note && (
            <Text style={styles.expandedText}>{contributor.note}</Text>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

// ============================================================================
// DOMAIN SECTION COMPONENT
// ============================================================================

interface DomainSectionProps {
  domain: ContributorDomain;
  contributors: ContributorResult[];
}

function DomainSection({ domain, contributors }: DomainSectionProps) {
  return (
    <View style={styles.domainSection}>
      <View style={styles.domainHeader}>
        <Text style={styles.domainTitle}>{domain.toUpperCase()}</Text>
        <Text style={styles.domainHint}>{DOMAIN_HINTS[domain]}</Text>
      </View>
      {contributors.map((contributor) => (
        <ContributorRow key={contributor.id} contributor={contributor} />
      ))}
    </View>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

interface HealthspanContributorBarsProps {
  result: HealthspanAgeResult;
  title?: string;
}

export function HealthspanContributorBars({ result, title }: HealthspanContributorBarsProps) {
  // Group contributors by domain
  const sleepContributors = result.contributors.filter(c => c.domain === 'Sleep Health');
  const activityContributors = result.contributors.filter(c => c.domain === 'Physical Activity');
  const fitnessContributors = result.contributors.filter(c => c.domain === 'Fitness');

  // Calculate delta display
  const delta = result.ageYears - result.chronoAgeYears;
  const deltaSign = delta >= 0 ? '+' : '';
  const deltaColor = delta < 0 ? HealthspanColors.positive : HealthspanColors.negative;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        {title || 'Majestic Age Contributors'}
      </Text>

      {/* Summary row */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryLeft}>
          <Text style={styles.summaryValue}>{result.ageYears.toFixed(1)}</Text>
          <Text style={styles.summaryUnit}>years</Text>
          <Text style={[styles.summaryDelta, { color: deltaColor }]}>
            ({deltaSign}{delta.toFixed(1)}y)
          </Text>
        </View>
        <View style={styles.summaryRight}>
          <Text style={styles.summaryMeta}>
            {result.includedCount}/9 contributors
          </Text>
          <Text style={styles.summaryMeta}>
            {result.window === '30d' ? 'Last 30 days' : 'Last 6 months'}
          </Text>
        </View>
      </View>

      {/* Domain sections */}
      <DomainSection domain="Sleep Health" contributors={sleepContributors} />
      <DomainSection domain="Physical Activity" contributors={activityContributors} />
      <DomainSection domain="Fitness" contributors={fitnessContributors} />
    </View>
  );
}

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  // Card container
  card: {
    backgroundColor: HealthspanColors.cardBg,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  },

  // Title
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: HealthspanColors.textPrimary,
    marginBottom: 12,
  },

  // Summary section
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: HealthspanColors.divider,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  summaryValue: {
    fontSize: 28,
    fontWeight: '600',
    color: HealthspanColors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  summaryUnit: {
    fontSize: 15,
    color: HealthspanColors.textSecondary,
  },
  summaryDelta: {
    fontSize: 15,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  summaryRight: {
    alignItems: 'flex-end',
  },
  summaryMeta: {
    fontSize: 12,
    color: HealthspanColors.textTertiary,
  },

  // Domain section
  domainSection: {
    marginBottom: 16,
  },
  domainHeader: {
    marginBottom: 8,
  },
  domainTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: HealthspanColors.textSecondary,
    letterSpacing: 0.8,
  },
  domainHint: {
    fontSize: 12,
    color: HealthspanColors.textTertiary,
    marginTop: 2,
    lineHeight: 16,
  },

  // Contributor row
  contributorRow: {
    marginBottom: 10,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  rowLabel: {
    fontSize: 14,
    color: HealthspanColors.textPrimary,
    fontWeight: '500',
    flex: 1,
  },
  rowDelta: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    minWidth: 50,
    textAlign: 'right',
  },
  rowDeltaPositive: {
    color: HealthspanColors.positive,
  },
  rowDeltaNegative: {
    color: HealthspanColors.negative,
  },
  rowDeltaNeutral: {
    color: HealthspanColors.textSecondary,
  },

  // Bar visualization
  barContainer: {
    height: 26,
    flexDirection: 'row',
    marginBottom: 4,
  },
  barTrack: {
    flex: 1,
    height: 26,
    borderRadius: 10,
    backgroundColor: HealthspanColors.track,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  barHalfLeft: {
    flex: 1,
    justifyContent: 'flex-end',
    flexDirection: 'row',
  },
  barHalfRight: {
    flex: 1,
    justifyContent: 'flex-start',
    flexDirection: 'row',
  },
  barMidline: {
    width: 1,
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  barFill: {
    height: 26,
    borderRadius: 10,
  },
  barFillPositive: {
    backgroundColor: HealthspanColors.positive,
  },
  barFillNegative: {
    backgroundColor: HealthspanColors.negative,
  },

  // Row metadata
  rowMeta: {
    fontSize: 11,
    color: HealthspanColors.textTertiary,
    lineHeight: 14,
  },

  // Expanded row
  expanded: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  expandedText: {
    fontSize: 13,
    color: HealthspanColors.textSecondary,
    lineHeight: 18,
    marginBottom: 4,
  },
  expandedHighlight: {
    color: HealthspanColors.textPrimary,
    fontWeight: '500',
  },

  // Excluded row styling
  rowExcluded: {
    opacity: 0.5,
  },
  excludedLabel: {
    fontSize: 11,
    color: HealthspanColors.textTertiary,
    fontStyle: 'italic',
  },

  // Divider
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: HealthspanColors.divider,
    marginVertical: 12,
  },
});

export default HealthspanContributorBars;


