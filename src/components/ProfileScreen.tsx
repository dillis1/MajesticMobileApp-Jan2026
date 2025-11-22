import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Alert } from 'react-native';
import Button from './ui/Button';
import { HEALTH_COLORS } from '../constants/healthConstants';
import AppsScreen from './AppsScreen';
import SampleDataScreen from './SampleDataScreen';
import { PermissionState } from '../hooks/useHealthDataConsolidated';

interface ProfileScreenProps {
  onClose: () => void;
  onTrainingLoadStateChange?: () => void;
  onRequestHealthPermissions?: () => Promise<boolean>;
  permissionState?: PermissionState;
}

const ProfileScreen: React.FC<ProfileScreenProps> = ({ 
  onClose, 
  onTrainingLoadStateChange,
  onRequestHealthPermissions,
  permissionState = 'not_requested',
}) => {
  const [showApps, setShowApps] = useState(false);
  const [showSampleData, setShowSampleData] = useState(false);
  const [requestingPermissions, setRequestingPermissions] = useState(false);

  const permissionStatusLabel = (() => {
    switch (permissionState) {
      case 'granted':
        return 'Granted';
      case 'denied':
        return 'Denied';
      case 'checking':
        return 'Checking...';
      default:
        return 'Not requested';
    }
  })();

  const handleRequestPermissions = useCallback(async () => {
    if (!onRequestHealthPermissions) {
      Alert.alert('Unavailable', 'Requesting permissions is not available right now.');
      return;
    }

    try {
      setRequestingPermissions(true);
      const granted = await onRequestHealthPermissions();
      Alert.alert(
        granted ? 'Permissions granted' : 'Permissions required',
        granted
          ? 'Majestic can now read your Health data.'
          : 'Please enable all Health permissions for Majestic to fetch records.'
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Something went wrong while requesting Health permissions.';
      Alert.alert('Permission error', message);
    } finally {
      setRequestingPermissions(false);
    }
  }, [onRequestHealthPermissions]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
        <Button title="Done" variant="secondary" onPress={onClose} />
      </View>
      
      <View style={styles.content}>
        <Text style={styles.label}>Profile</Text>
        <Text style={styles.description}>
          This is your profile screen. You can add profile information, settings, and preferences here.
        </Text>

        <View style={styles.settingsSection}>
          <Text style={styles.sectionTitle}>Settings</Text>
          
          <TouchableOpacity 
            style={styles.settingItem}
            onPress={() => setShowApps(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.settingItemText}>Apps</Text>
            <Text style={styles.settingItemArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.settingItem}
            onPress={() => setShowSampleData(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.settingItemText}>Sample Data</Text>
            <Text style={styles.settingItemArrow}>›</Text>
          </TouchableOpacity>

          <View style={styles.permissionsCard}>
            <Text style={styles.permissionsTitle}>Health App Permissions</Text>
            <Text style={styles.permissionsDescription}>
              Allow Majestic to access your Health records to fetch real-time insights.
            </Text>
            <Text
              style={[
                styles.permissionStatus,
                permissionState === 'granted' && styles.permissionStatusGranted,
                permissionState === 'denied' && styles.permissionStatusDenied,
              ]}
            >
              Status: {permissionStatusLabel}
            </Text>
            <Button
              title={requestingPermissions ? 'Requesting...' : 'Request Permissions'}
              onPress={handleRequestPermissions}
              disabled={requestingPermissions}
              style={styles.permissionButton}
            />
          </View>
        </View>
      </View>

      <Modal
        visible={showApps}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <AppsScreen onClose={() => setShowApps(false)} />
      </Modal>

      <Modal
        visible={showSampleData}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <SampleDataScreen 
          onClose={() => setShowSampleData(false)} 
          onTrainingLoadStateChange={onTrainingLoadStateChange}
        />
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: HEALTH_COLORS.background,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  closeButtonText: {
    fontSize: 18,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '600',
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    letterSpacing: -0.5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  label: {
    fontSize: 24,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  description: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 24,
    fontWeight: '500',
  },
  settingsSection: {
    marginTop: 40,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 20,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    marginBottom: 12,
  },
  settingItemText: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  settingItemArrow: {
    fontSize: 20,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '300',
  },
  permissionsCard: {
    paddingVertical: 20,
    paddingHorizontal: 20,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    marginTop: 8,
  },
  permissionsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  permissionsDescription: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    marginBottom: 12,
  },
  permissionStatus: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
  },
  permissionStatusGranted: {
    color: HEALTH_COLORS.success,
  },
  permissionStatusDenied: {
    color: HEALTH_COLORS.error,
  },
  permissionButton: {
    marginTop: 16,
  },
});

export default ProfileScreen;
