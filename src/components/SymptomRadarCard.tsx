/**
 * Symptom Radar Card v1.4
 *
 * Tile component for the Symptom Radar health signal.
 * Displays ONLY categorical state text - no numeric scores, rings, or charts.
 */

import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { HEALTH_COLORS, CARD_BORDER } from '../constants/healthConstants';
import {
  RadarLevel,
  RadarStatus,
} from '../types/symptomRadar';

// ============================================================================
// Color Constants
// ============================================================================

export const RADAR_COLORS = {
  no_signs: HEALTH_COLORS.cardBackground,
  minor_signs: '#F59E0B', // mild amber
  major_signs: '#DC2626', // restrained red
};

// ============================================================================
// Display Text Constants
// ============================================================================

const LEVEL_DISPLAY: Record<RadarLevel, string> = {
  no_signs: 'No Signs',
  minor_signs: 'Minor Signs',
  major_signs: 'Major Signs',
};

const STATUS_SUBTEXT: Record<RadarStatus, string> = {
  active: 'Based on recent sleep data',
  provisional: 'Preliminary signals',
  calibrating: 'Learning your baseline',
  collecting: 'Collecting data...',
  insufficient_data: 'Not enough data today',
  frozen_due_to_gap: 'Data paused',
};

// ============================================================================
// Props Interface
// ============================================================================

interface SymptomRadarCardProps {
  radarLevel: RadarLevel;
  status: RadarStatus;
  onPress?: () => void;
  locked?: boolean;
}

// ============================================================================
// Component
// ============================================================================

const SymptomRadarCard: React.FC<SymptomRadarCardProps> = memo(
  ({ radarLevel, status, onPress, locked = false }) => {
    // Locked state - show placeholder
    if (locked) {
      return (
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>Symptom Radar</Text>
          </View>
          <View style={styles.lockedState}>
            <Text style={styles.lockIcon}>🔒</Text>
            <Text style={styles.lockedTitle}>No symptom data yet</Text>
            <Text style={styles.lockedSubtext}>Needs sleep data to detect signs</Text>
          </View>
        </View>
      );
    }

    // Get display text based on status
    const displayText = useMemo(() => {
      if (status === 'collecting' || status === 'calibrating') {
        return status === 'collecting' ? 'Collecting...' : 'Calibrating...';
      }
      if (status === 'frozen_due_to_gap') {
        return 'Paused';
      }
      if (status === 'insufficient_data') {
        return 'No Data';
      }
      return LEVEL_DISPLAY[radarLevel];
    }, [status, radarLevel]);

    // Get subtext
    const subtext = useMemo(() => {
      // For active status with no_signs, use different subtext
      if (status === 'active' && radarLevel === 'no_signs') {
        return 'Based on recent sleep data';
      }
      return STATUS_SUBTEXT[status];
    }, [status, radarLevel]);

    // Get background color based on level
    const backgroundColor = useMemo(() => {
      // Only use colored background for active/provisional with actual signs
      if (
        (status === 'active' || status === 'provisional') &&
        radarLevel !== 'no_signs'
      ) {
        return RADAR_COLORS[radarLevel];
      }
      return HEALTH_COLORS.cardBackground;
    }, [status, radarLevel]);

    // Text color adjusts for colored backgrounds
    const textColor = useMemo(() => {
      if (backgroundColor !== HEALTH_COLORS.cardBackground) {
        return '#FFFFFF';
      }
      return HEALTH_COLORS.text.primary;
    }, [backgroundColor]);

    const secondaryTextColor = useMemo(() => {
      if (backgroundColor !== HEALTH_COLORS.cardBackground) {
        return 'rgba(255, 255, 255, 0.8)';
      }
      return HEALTH_COLORS.text.secondary;
    }, [backgroundColor]);

    return (
      <TouchableOpacity
        onPress={onPress}
        style={styles.touchable}
        activeOpacity={0.6}
        disabled={!onPress}
      >
        <View style={[styles.container, { backgroundColor }]}>
          <View style={styles.content}>
            {/* Header with title and arrow */}
            <View style={styles.header}>
              <Text style={[styles.title, { color: secondaryTextColor }]}>
                SYMPTOM RADAR
              </Text>
              {onPress && (
                <TouchableOpacity onPress={onPress} style={styles.arrowButton}>
                  <Text style={[styles.arrow, { color: secondaryTextColor }]}>→</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Center Content - Categorical State Text ONLY */}
            <View style={styles.centerContent}>
              <Text style={[styles.levelText, { color: textColor }]}>
                {displayText}
              </Text>
            </View>

            {/* Subtext */}
            <Text style={[styles.subtext, { color: secondaryTextColor }]}>
              {subtext}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }
);

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  touchable: {
    borderRadius: 16,
  },
  container: {
    borderRadius: 16,
    marginVertical: 8,
    overflow: 'hidden',
    ...CARD_BORDER,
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
    marginBottom: 12,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  arrowButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    fontSize: 20,
  },
  centerContent: {
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelText: {
    fontSize: 32,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtext: {
    fontSize: 14,
    fontWeight: '400',
    textAlign: 'center',
    marginTop: 8,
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

export default SymptomRadarCard;











