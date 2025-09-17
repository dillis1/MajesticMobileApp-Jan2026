import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

const LoadingState: React.FC = () => (
  <View style={styles.loadingContainer}>
    <ActivityIndicator size="large" color={HEALTH_COLORS.primary} />
    <Text style={styles.loadingText}>Loading your data</Text>
  </View>
);

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: HEALTH_COLORS.background,
  },
  loadingText: {
    marginTop: 20,
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
  },
});

export default LoadingState;
