import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface RefreshButtonProps {
  onPress: () => void;
}

const RefreshButton: React.FC<RefreshButtonProps> = ({ onPress }) => (
  <TouchableOpacity style={styles.refreshButton} onPress={onPress}>
    <Text style={styles.refreshButtonText}>Refresh</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  refreshButton: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    marginHorizontal: 24,
    marginTop: 32,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  refreshButtonText: {
    color: HEALTH_COLORS.text.primary,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default RefreshButton;
