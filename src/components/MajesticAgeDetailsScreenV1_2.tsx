/**
 * Majestic Age Details Screen v1.2
 * 
 * Modal screen showing detailed breakdown of Majestic Age and Pace of Aging.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { PaceOfAgingResult, ContributorResult } from '../types/healthspanV1_2';
import { PaceSummaryCard } from './PaceSummaryCard';
import { HealthspanContributorBars } from './HealthspanContributorBars';
import InterpretationBlock from './ui/InterpretationBlock';
import { getMajesticAgeInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';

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

  positive: 'rgba(48,209,88,0.70)',
  negative: 'rgba(255,69,58,0.70)',
  accent: '#0A84FF',
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Find the best (most negative impact) and worst (most positive impact) contributors.
 */
function findBestWorstContributors(contributors: ContributorResult[]) {
  const included = contributors.filter(c => c.included);
  if (included.length === 0) return { best: undefined, worst: undefined };
  
  const best = included.reduce((a, b) => 
    a.ageImpactYears < b.ageImpactYears ? a : b
  );
  const worst = included.reduce((a, b) => 
    a.ageImpactYears > b.ageImpactYears ? a : b
  );
  
  return {
    best: best.ageImpactYears < 0 ? { label: best.label, ageImpactYears: best.ageImpactYears } : undefined,
    worst: worst.ageImpactYears > 0 ? { label: worst.label, ageImpactYears: worst.ageImpactYears } : undefined,
  };
}

/**
 * Map raw pace value to human-readable label.
 */
function getPaceLabel(pace: number): string {
  if (Math.abs(pace) < 0.05) return 'Normal';
  if (pace < -0.5) return 'Reversing';
  if (pace < 0) return 'Slowing';
  if (pace > 1) return 'Accelerated';
  return 'Elevated';
}

// ============================================================================
// COMPONENT
// ============================================================================

interface MajesticAgeDetailsScreenV1_2Props {
  paceResult: PaceOfAgingResult | null;
  visible: boolean;
  onClose: () => void;
  onForceRefresh?: () => void | Promise<void>;
}

export function MajesticAgeDetailsScreenV1_2({
  paceResult,
  visible,
  onClose,
  onForceRefresh,
}: MajesticAgeDetailsScreenV1_2Props) {
  // Hooks MUST be called before any early returns (React Rules of Hooks)
  const [interpretation, setInterpretation] = useState<SignalInterpretation | null>(null);

  useEffect(() => {
    // Handle null case inside effect
    if (!paceResult) {
      setInterpretation(null);
      return;
    }
    
    async function loadInterpretation() {
      const { ageNow } = paceResult!;
      const { best, worst } = findBestWorstContributors(ageNow.contributors);
      const paceValue = paceResult!.paceClamped ?? paceResult!.pace;
      const interp = await getMajesticAgeInterpretation({
        majesticAge: ageNow.ageYears,
        chronoAge: ageNow.chronoAgeYears,
        delta: ageNow.deltaYears,
        pace: paceValue,
        paceLabel: getPaceLabel(paceValue),
        isProvisional: paceResult!.isProvisional,
        bestContributor: best,
        worstContributor: worst,
      });
      setInterpretation(interp);
    }
    loadInterpretation();
  }, [paceResult]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Majestic Age</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>Done</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Empty state */}
          {!paceResult ? (
            <View style={styles.emptyStateContainer}>
              <Text style={styles.emptyStateTitle}>Collecting Data</Text>
              <Text style={styles.emptyStateText}>
                Majestic Age requires at least 14 days of health data to calculate.
              </Text>
              <Text style={styles.emptyStateSubtext}>
                Make sure you're syncing data from HealthKit and have sufficient data across sleep, activity, and fitness metrics.
              </Text>
              
              {/* Methodology note */}
              <View style={styles.methodologySection}>
                <Text style={styles.methodologyTitle}>About Majestic Age</Text>
                <Text style={styles.methodologyText}>
                  Majestic Age estimates your biological age based on 9 health contributors
                  across Sleep, Activity, and Fitness domains. Each contributor's impact is
                  derived from published hazard ratio research.
                </Text>
                <Text style={styles.methodologyText}>
                  Pace of Aging compares your recent 30-day trajectory to your 6-month
                  baseline to show whether your behaviors are accelerating or slowing aging.
                </Text>
                <Text style={styles.methodologyVersion}>
                  Model v1.2
                </Text>
              </View>
            </View>
          ) : (
            <>
              {/* Pace Summary */}
              <PaceSummaryCard result={paceResult} />

              {/* Interpretation Block */}
              {interpretation && (
                <InterpretationBlock 
                  interpretation={interpretation}
                  containerStyle={{ marginHorizontal: 0 }}
                />
              )}

              {/* Trust indicators */}
              <View style={styles.trustSection}>
                <Text style={styles.trustTitle}>Calculation Details</Text>
                <View style={styles.trustRow}>
                  <Text style={styles.trustLabel}>Contributors included:</Text>
                  <Text style={styles.trustValue}>{paceResult.ageNow.includedCount}/9</Text>
                </View>
                <View style={styles.trustRow}>
                  <Text style={styles.trustLabel}>SEM adjustment:</Text>
                  <Text style={styles.trustValue}>
                    {paceResult.ageNow.includedCount === 9 ? 'Applied' : 'Skipped (incomplete data)'}
                  </Text>
                </View>
                {paceResult.ageNow.omitted.length > 0 && (
                  <View style={styles.trustRow}>
                    <Text style={styles.trustLabel}>Omitted:</Text>
                    <Text style={styles.trustValue}>
                      {paceResult.ageNow.omitted.map(o => o.id.replace('_', ' ')).join(', ')}
                    </Text>
                  </View>
                )}
              </View>

              {/* Divider */}
              <View style={styles.sectionDivider} />

              {/* Current Age Contributors (180d) */}
              <HealthspanContributorBars
                result={paceResult.ageNow}
                title="Current Age Contributors (6 months)"
              />

              {/* Divider */}
              <View style={styles.sectionDivider} />

              {/* Projected Contributors (30d) */}
              <HealthspanContributorBars
                result={paceResult.ageProj}
                title="Projected Contributors (30 days)"
              />

              {/* Methodology note */}
              <View style={styles.methodologySection}>
                <Text style={styles.methodologyTitle}>About Majestic Age</Text>
                <Text style={styles.methodologyText}>
                  Majestic Age estimates your biological age based on 9 health contributors
                  across Sleep, Activity, and Fitness domains. Each contributor's impact is
                  derived from published hazard ratio research.
                </Text>
                <Text style={styles.methodologyText}>
                  Pace of Aging compares your recent 30-day trajectory to your 6-month
                  baseline to show whether your behaviors are accelerating or slowing aging.
                </Text>
                <Text style={styles.methodologyVersion}>
                  Model v1.2
                </Text>
              </View>

              {/* Provisional banner - at bottom */}
              {paceResult.isProvisional && (
                <View style={styles.provisionalBanner}>
                  <Text style={styles.provisionalText}>
                    Provisional results based on limited data. Score will stabilize with more days of health data.
                  </Text>
                </View>
              )}

              {__DEV__ && onForceRefresh && (
                <TouchableOpacity
                  onPress={() => onForceRefresh()}
                  style={styles.devForceRefreshButton}
                >
                  <Text style={styles.devForceRefreshText}>Force Refresh (Dev)</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HealthspanColors.screenBg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: HealthspanColors.divider,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: HealthspanColors.textPrimary,
  },
  closeButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  closeButtonText: {
    fontSize: 17,
    color: HealthspanColors.accent,
    fontWeight: '600',
  },

  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },

  // Provisional banner
  provisionalBanner: {
    backgroundColor: 'rgba(255,165,10,0.15)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  provisionalText: {
    fontSize: 13,
    color: 'rgba(255,165,10,0.9)',
    lineHeight: 18,
  },

  // Trust indicators
  trustSection: {
    backgroundColor: HealthspanColors.cardBg,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  trustTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: HealthspanColors.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  trustRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  trustLabel: {
    fontSize: 13,
    color: HealthspanColors.textTertiary,
  },
  trustValue: {
    fontSize: 13,
    color: HealthspanColors.textSecondary,
    fontWeight: '500',
  },

  // Section divider
  sectionDivider: {
    height: 1,
    backgroundColor: HealthspanColors.divider,
    marginVertical: 8,
  },

  // Methodology section
  methodologySection: {
    backgroundColor: HealthspanColors.cardBg,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  methodologyTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: HealthspanColors.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  methodologyText: {
    fontSize: 13,
    color: HealthspanColors.textTertiary,
    lineHeight: 18,
    marginBottom: 8,
  },
  methodologyVersion: {
    fontSize: 11,
    color: HealthspanColors.textTertiary,
    marginTop: 8,
    fontStyle: 'italic',
  },
  devForceRefreshButton: {
    marginTop: 16,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  devForceRefreshText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '600',
    letterSpacing: 0.2,
  },

  // Empty state
  emptyStateContainer: {
    flex: 1,
    paddingTop: 40,
  },
  emptyStateTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: HealthspanColors.textPrimary,
    marginBottom: 16,
    textAlign: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    color: HealthspanColors.textSecondary,
    lineHeight: 24,
    marginBottom: 12,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: HealthspanColors.textTertiary,
    lineHeight: 20,
    marginBottom: 32,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});

export default MajesticAgeDetailsScreenV1_2;

