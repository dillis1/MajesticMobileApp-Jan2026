import React from 'react';
import { View, StyleSheet, SafeAreaView, Text } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { ReadinessComponents } from '../types/health';
import ReadinessBreakdown from './health/ReadinessBreakdown';
import Button from './ui/Button';

interface ReadinessBreakdownScreenProps {
  readinessComponents: ReadinessComponents;
  readinessScore: number;
  onClose: () => void;
}

const ReadinessBreakdownScreen: React.FC<ReadinessBreakdownScreenProps> = ({
  readinessComponents,
  readinessScore,
  onClose
}) => {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Readiness Breakdown</Text>
        <Button title="Done" variant="secondary" onPress={onClose} />
      </View>
      
      <View style={styles.content}>
        <ReadinessBreakdown 
          readinessComponents={readinessComponents}
          readinessScore={readinessScore}
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
    backgroundColor: HEALTH_COLORS.cardBackground,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  content: {
    flex: 1,
  },
});

export default ReadinessBreakdownScreen;
