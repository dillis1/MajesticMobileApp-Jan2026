/**
 * Training Load Screen
 * Main screen for viewing training load metrics
 */

import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { useTrainingLoad } from '../../hooks/useTrainingLoad';
import TrainingLoadCard from './TrainingLoadCard';
import LoadFocusChart from './LoadFocusChart';

export const TrainingLoadScreen: React.FC = () => {
  const {
    metrics,
    userProfile,
    loading,
    error,
    initialized,
    initialize,
    refresh,
  } = useTrainingLoad();

  useEffect(() => {
    if (!initialized) {
      // Initialize with default or stored profile
      initialize();
    }
  }, [initialized, initialize]);

  const handleRefresh = async () => {
    await refresh();
  };

  if (!initialized && loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#3B82F6" />
        <Text style={styles.loadingText}>Loading training load data...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Error: {error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={handleRefresh}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!metrics) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.emptyText}>No training load data available</Text>
        <Text style={styles.emptySubtext}>
          Complete some workouts to see your training load
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={handleRefresh} />
      }
    >
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Training Load</Text>
        {userProfile && (
          <Text style={styles.headerSubtitle}>
            HRmax: {userProfile.hrMax} | HRrest: {userProfile.hrRest}
            {userProfile.vo2Max && ` | VO₂max: ${userProfile.vo2Max.toFixed(1)}`}
          </Text>
        )}
      </View>

      <TrainingLoadCard metrics={metrics} />
      <LoadFocusChart loadFocus={metrics.loadFocus} />

      {/* Additional Info */}
      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>About Training Load</Text>
        <Text style={styles.infoText}>
          Training Load uses EPOC (Excess Post-exercise Oxygen Consumption) to quantify
          workout strain. The Load Ratio compares your recent training (7-day acute load)
          to your fitness baseline (28-day chronic load).
        </Text>
        <Text style={styles.infoText}>
          • <Text style={styles.bold}>Optimal (0.8-1.3):</Text> Balanced training
        </Text>
        <Text style={styles.infoText}>
          • <Text style={styles.bold}>&lt;0.7:</Text> Detraining risk
        </Text>
        <Text style={styles.infoText}>
          • <Text style={styles.bold}>&gt;1.5:</Text> Overtraining risk
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#F9FAFB',
  },
  header: {
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#6B7280',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#6B7280',
  },
  errorText: {
    fontSize: 16,
    color: '#EF4444',
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#4B5563',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginVertical: 10,
    marginHorizontal: 10,
    marginBottom: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 12,
  },
  infoText: {
    fontSize: 14,
    color: '#4B5563',
    lineHeight: 20,
    marginBottom: 8,
  },
  bold: {
    fontWeight: '600',
  },
});

export default TrainingLoadScreen;

