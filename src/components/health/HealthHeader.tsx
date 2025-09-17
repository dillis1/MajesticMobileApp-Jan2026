import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

const HealthHeader: React.FC = () => (
  <View style={styles.header}>
    <Text style={styles.headerTitle}>Majestic</Text>
    <Text style={styles.headerSubtitle}>Your health insights</Text>
  </View>
);

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: HEALTH_COLORS.background,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
  },
});

export default HealthHeader;
