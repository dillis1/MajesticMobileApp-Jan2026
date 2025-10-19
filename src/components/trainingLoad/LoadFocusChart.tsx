/**
 * Load Focus Chart Component
 * Displays load distribution across training zones
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LoadFocusDistribution } from '../../types/trainingLoad';

interface LoadFocusChartProps {
  loadFocus: LoadFocusDistribution;
}

export const LoadFocusChart: React.FC<LoadFocusChartProps> = ({ loadFocus }) => {
  const total = loadFocus.lowAerobic + loadFocus.highAerobic + loadFocus.anaerobic;

  if (total === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Load Focus</Text>
        <Text style={styles.emptyText}>No training load data available</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Load Focus</Text>
      <Text style={styles.subtitle}>Where your training load came from</Text>

      {/* Stacked Bar Chart */}
      <View style={styles.barContainer}>
        {loadFocus.lowAerobicPct > 0 && (
          <View
            style={[
              styles.barSegment,
              styles.lowAerobic,
              { flex: loadFocus.lowAerobicPct },
            ]}
          />
        )}
        {loadFocus.highAerobicPct > 0 && (
          <View
            style={[
              styles.barSegment,
              styles.highAerobic,
              { flex: loadFocus.highAerobicPct },
            ]}
          />
        )}
        {loadFocus.anaerobicPct > 0 && (
          <View
            style={[
              styles.barSegment,
              styles.anaerobic,
              { flex: loadFocus.anaerobicPct },
            ]}
          />
        )}
      </View>

      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, styles.lowAerobic]} />
          <View style={styles.legendText}>
            <Text style={styles.legendLabel}>Low Aerobic</Text>
            <Text style={styles.legendValue}>
              {Math.round(loadFocus.lowAerobic)} EPOC ({loadFocus.lowAerobicPct.toFixed(0)}%)
            </Text>
          </View>
        </View>

        <View style={styles.legendItem}>
          <View style={[styles.legendDot, styles.highAerobic]} />
          <View style={styles.legendText}>
            <Text style={styles.legendLabel}>High Aerobic</Text>
            <Text style={styles.legendValue}>
              {Math.round(loadFocus.highAerobic)} EPOC ({loadFocus.highAerobicPct.toFixed(0)}%)
            </Text>
          </View>
        </View>

        <View style={styles.legendItem}>
          <View style={[styles.legendDot, styles.anaerobic]} />
          <View style={styles.legendText}>
            <Text style={styles.legendLabel}>Anaerobic</Text>
            <Text style={styles.legendValue}>
              {Math.round(loadFocus.anaerobic)} EPOC ({loadFocus.anaerobicPct.toFixed(0)}%)
            </Text>
          </View>
        </View>
      </View>

      {/* Zone Descriptions */}
      <View style={styles.descriptions}>
        <Text style={styles.descriptionText}>
          <Text style={styles.bold}>Low Aerobic:</Text> 60-75% HRR - Base endurance
        </Text>
        <Text style={styles.descriptionText}>
          <Text style={styles.bold}>High Aerobic:</Text> 75-90% HRR - Tempo/threshold
        </Text>
        <Text style={styles.descriptionText}>
          <Text style={styles.bold}>Anaerobic:</Text> &gt;90% HRR - High intensity
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 20,
  },
  emptyText: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    paddingVertical: 20,
  },
  barContainer: {
    flexDirection: 'row',
    height: 40,
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 20,
  },
  barSegment: {
    height: '100%',
  },
  lowAerobic: {
    backgroundColor: '#3B82F6',
  },
  highAerobic: {
    backgroundColor: '#F59E0B',
  },
  anaerobic: {
    backgroundColor: '#EF4444',
  },
  legend: {
    marginBottom: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 12,
  },
  legendText: {
    flex: 1,
  },
  legendLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
  },
  legendValue: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  descriptions: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 16,
  },
  descriptionText: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 6,
  },
  bold: {
    fontWeight: '600',
    color: '#4B5563',
  },
});

export default LoadFocusChart;

