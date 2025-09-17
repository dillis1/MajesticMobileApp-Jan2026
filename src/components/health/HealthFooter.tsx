import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface HealthFooterProps {
  onUploadPress?: () => void;
}

const HealthFooter: React.FC<HealthFooterProps> = ({ onUploadPress }) => (
  <View style={styles.footer}>
    <Text style={styles.footerText}>
      Data is fetched from Apple HealthKit. Make sure you have granted permissions.
    </Text>
    {onUploadPress && (
      <TouchableOpacity style={styles.uploadButton} onPress={onUploadPress}>
        <Text style={styles.uploadButtonText}>📊 Upload Test Results</Text>
      </TouchableOpacity>
    )}
  </View>
);

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 20,
  },
  uploadButton: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },
  uploadButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.primary,
  },
});

export default HealthFooter;
