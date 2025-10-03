import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, Alert } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface HealthPermissionsProps {
  onRequestPermissions: () => void;
  onRetry: () => void;
  onResetPermissions?: () => void;
}

const HealthPermissions: React.FC<HealthPermissionsProps> = ({ 
  onRequestPermissions, 
  onRetry,
  onResetPermissions
}) => {
  const handleOpenSettings = () => {
    Alert.alert(
      'Open Health Settings',
      'To enable Health data access, please go to Settings > Privacy & Security > Health > Majestic and enable all permissions.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Open Settings', 
          onPress: () => Linking.openURL('App-prefs:Privacy&path=HEALTH')
        }
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.iconContainer}>
        <Text style={styles.icon}>🏥</Text>
      </View>
      
      <Text style={styles.title}>Health Data Access Required</Text>
      
      <Text style={styles.description}>
        To provide you with accurate health insights, Majestic needs access to your Health data including:
      </Text>
      
      <View style={styles.permissionsList}>
        <Text style={styles.permissionItem}>• Steps and Activity</Text>
        <Text style={styles.permissionItem}>• Heart Rate and HRV</Text>
        <Text style={styles.permissionItem}>• Sleep Analysis</Text>
        <Text style={styles.permissionItem}>• Body Measurements</Text>
        <Text style={styles.permissionItem}>• Active Energy</Text>
      </View>
      
      <Text style={styles.privacyNote}>
        Your health data stays on your device and is never shared with third parties.
      </Text>
      
      <View style={styles.buttonContainer}>
        <TouchableOpacity 
          style={styles.primaryButton} 
          onPress={onRequestPermissions}
        >
          <Text style={styles.primaryButtonText}>Grant Permissions</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.secondaryButton} 
          onPress={handleOpenSettings}
        >
          <Text style={styles.secondaryButtonText}>Open Settings</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={styles.retryButton} 
          onPress={onRetry}
        >
          <Text style={styles.retryButtonText}>Try Again</Text>
        </TouchableOpacity>
        
        {onResetPermissions && (
          <TouchableOpacity 
            style={styles.resetButton} 
            onPress={onResetPermissions}
          >
            <Text style={styles.resetButtonText}>Reset Permissions</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: HEALTH_COLORS.background,
    paddingHorizontal: 24,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: HEALTH_COLORS.cardBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  icon: {
    fontSize: 40,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'center',
    marginBottom: 16,
  },
  description: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
  },
  permissionsList: {
    alignSelf: 'stretch',
    marginBottom: 24,
  },
  permissionItem: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
    paddingLeft: 8,
  },
  privacyNote: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginBottom: 32,
    fontStyle: 'italic',
  },
  buttonContainer: {
    alignSelf: 'stretch',
    gap: 12,
  },
  primaryButton: {
    backgroundColor: HEALTH_COLORS.primary,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: HEALTH_COLORS.background,
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  secondaryButtonText: {
    color: HEALTH_COLORS.text.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  retryButton: {
    backgroundColor: 'transparent',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
  },
  retryButtonText: {
    color: HEALTH_COLORS.text.secondary,
    fontSize: 14,
    fontWeight: '500',
  },
  resetButton: {
    backgroundColor: 'transparent',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  resetButtonText: {
    color: HEALTH_COLORS.warning,
    fontSize: 12,
    fontWeight: '500',
  },
});

export default HealthPermissions;
