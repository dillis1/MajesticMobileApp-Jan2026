import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface ErrorStateProps {
  // Accept unknown to avoid accidentally passing non-string values into Text
  error: unknown;
  onRetry: () => void;
}

const ErrorState: React.FC<ErrorStateProps> = ({ error, onRetry }) => (
  <View style={styles.errorContainer}>
    <Text style={styles.errorText}>Unable to load data</Text>
    <Text style={styles.errorSubtext}>
      {typeof error === 'string' ? error : error instanceof Error ? error.message : String(error)}
    </Text>
    <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
      <Text style={styles.retryButtonText}>Try Again</Text>
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: HEALTH_COLORS.background,
    paddingHorizontal: 24,
  },
  errorText: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'center',
    marginBottom: 8,
  },
  errorSubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 20,
  },
  retryButton: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  retryButtonText: {
    color: HEALTH_COLORS.text.primary,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default ErrorState;
