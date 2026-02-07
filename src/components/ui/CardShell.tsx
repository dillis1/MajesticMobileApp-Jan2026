/**
 * CardShell Components for Progressive Loading
 * 
 * Provides reusable loading skeleton and empty state components for health tiles.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { HEALTH_COLORS, CARD_BORDER } from '../../constants/healthConstants';
import { EmptyReason } from '../../types/cardState';

interface CardLoadingSkeletonProps {
  title?: string;
}

export const CardLoadingSkeleton: React.FC<CardLoadingSkeletonProps> = ({ title }) => {
  console.log('🎯 [PROGRESSIVE LOADING] CardLoadingSkeleton rendered for:', title);
  return (
    <View style={styles.container}>
      {title && (
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
        </View>
      )}
      <View style={styles.loadingContent}>
        <ActivityIndicator size="large" color={HEALTH_COLORS.primary} />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    </View>
  );
};

interface CardEmptyStateProps {
  reason: EmptyReason;
  onRetry?: () => void;
}

const EMPTY_MESSAGES: Record<EmptyReason, { title: string; subtitle: string }> = {
  no_data: {
    title: 'No data available',
    subtitle: 'Wear your Apple Watch to collect data',
  },
  permissions_denied: {
    title: 'Health permissions required',
    subtitle: 'Enable permissions in Settings',
  },
  error: {
    title: 'Unable to load data',
    subtitle: 'Tap to retry',
  },
  timeout: {
    title: 'Loading timed out',
    subtitle: 'Tap to retry',
  },
  insufficient_data: {
    title: 'Insufficient data',
    subtitle: 'Need more days of data',
  },
};

export const CardEmptyState: React.FC<CardEmptyStateProps> = ({ reason, onRetry }) => {
  const message = EMPTY_MESSAGES[reason];
  const showRetry = onRetry && (reason === 'error' || reason === 'timeout');
  const showLock = reason === 'no_data' || reason === 'permissions_denied';
  
  return (
    <View style={styles.container}>
      <View style={styles.emptyContent}>
        {showLock && <Text style={styles.lockIcon}>🔒</Text>}
        <Text style={styles.emptyTitle}>{message.title}</Text>
        <Text style={styles.emptySubtitle}>{message.subtitle}</Text>
        {showRetry && (
          <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 20,
    ...CARD_BORDER,
    overflow: 'hidden',
    minHeight: 200,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  loadingContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    fontSize: 15,
    color: HEALTH_COLORS.text.secondary,
    marginTop: 12,
  },
  emptyContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: HEALTH_COLORS.primary,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  lockIcon: {
    fontSize: 32,
    marginBottom: 12,
    opacity: 0.5,
  },
});
