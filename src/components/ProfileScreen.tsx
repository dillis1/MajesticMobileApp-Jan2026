import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Alert, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import Button from './ui/Button';
import { HEALTH_COLORS } from '../constants/healthConstants';
import AppsScreen from './AppsScreen';
import SampleDataScreen from './SampleDataScreen';
import SuggestFeatureScreen from './SuggestFeatureScreen';
import HealthProfileScreen from './HealthProfileScreen';
import { PermissionState } from '../hooks/useHealthDataConsolidated';
import { useUserProfile } from '../hooks/useUserProfile';
import * as WebSync from '../services/WebSyncService';
import { clearCaches as clearHealthProfileCaches } from '../services/HealthProfileService';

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
  const [showSuggestFeature, setShowSuggestFeature] = useState(false);
  const [showHealthProfile, setShowHealthProfile] = useState(false);
  const [requestingPermissions, setRequestingPermissions] = useState(false);
  
  const { profile, loading: profileLoading, updateAge, updateSex, chronologicalAge, sex } = useUserProfile();
  const [ageInput, setAgeInput] = useState(profile?.age?.toString() || '');
  const [selectedSex, setSelectedSex] = useState<'male' | 'female' | null>(profile?.sex || null);
  const [saving, setSaving] = useState(false);

  // Web sync state
  const [syncEmail, setSyncEmail] = useState<string | null>(null);
  const [syncLastSynced, setSyncLastSynced] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  useEffect(() => {
    (async () => {
      const email = await WebSync.getEmail();
      const lastSynced = await WebSync.getLastSyncedAt();
      setSyncEmail(email);
      setSyncLastSynced(lastSynced);
    })();
  }, []);

  const handleWebLogin = useCallback(async () => {
    if (!loginEmail.trim() || !loginPassword.trim()) {
      Alert.alert('Missing fields', 'Please enter your email and password.');
      return;
    }
    try {
      setSyncLoading(true);
      const { user } = await WebSync.login(loginEmail.trim(), loginPassword);
      setSyncEmail(user.email);
      setLoginEmail('');
      setLoginPassword('');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Login failed';
      Alert.alert('Sign In Failed', msg);
    } finally {
      setSyncLoading(false);
    }
  }, [loginEmail, loginPassword]);

  const handleSync = useCallback(async () => {
    try {
      setSyncLoading(true);
      const result = await WebSync.syncSignals();
      setSyncLastSynced(result.last_synced_at);
      Alert.alert('Sync Complete', `${result.points_written} data points synced.`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sync failed';
      if (msg === 'Session expired') {
        setSyncEmail(null);
        Alert.alert('Session Expired', 'Please sign in again.');
      } else {
        Alert.alert('Sync Failed', msg);
      }
    } finally {
      setSyncLoading(false);
    }
  }, []);

  const handleWebSignOut = useCallback(async () => {
    await WebSync.signOut();
    clearHealthProfileCaches();
    setSyncEmail(null);
    setSyncLastSynced(null);
  }, []);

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

  const handleSaveProfile = useCallback(async () => {
    try {
      setSaving(true);
      
      const age = parseInt(ageInput);
      if (isNaN(age) || age < 1 || age > 120) {
        Alert.alert('Invalid Age', 'Please enter a valid age between 1 and 120.');
        return;
      }

      if (!selectedSex) {
        Alert.alert('Sex Required', 'Please select your sex.');
        return;
      }

      await updateAge(age);
      await updateSex(selectedSex);
      
      Alert.alert('Profile Updated', 'Your profile has been saved successfully.');
    } catch (error) {
      Alert.alert('Error', 'Failed to save profile. Please try again.');
      console.error('Error saving profile:', error);
    } finally {
      setSaving(false);
    }
  }, [ageInput, selectedSex, updateAge, updateSex]);

  // Update local state when profile changes
  React.useEffect(() => {
    if (profile) {
      setAgeInput(profile.age?.toString() || '');
      setSelectedSex(profile.sex || null);
    }
  }, [profile]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
        <Button title="Done" variant="secondary" onPress={onClose} />
      </View>
      
      <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 48 }} showsVerticalScrollIndicator={false}>

        {/* Personal Information */}
        <View style={styles.settingsSection}>
          <Text style={styles.sectionTitle}>Personal Information</Text>
          
          <View style={styles.profileCard}>
            <Text style={styles.profileLabel}>Age</Text>
            <Text style={styles.profileDescription}>
              Your age is used for Majestic Age calculations and population norm comparisons.
            </Text>
            <TextInput
              style={styles.input}
              value={ageInput}
              onChangeText={setAgeInput}
              placeholder="Enter your age"
              placeholderTextColor={HEALTH_COLORS.text.muted}
              keyboardType="number-pad"
              maxLength={3}
            />
            {chronologicalAge && (
              <Text style={styles.currentValue}>
                Current: {chronologicalAge} years
              </Text>
            )}
          </View>

          <View style={styles.profileCard}>
            <Text style={styles.profileLabel}>Sex</Text>
            <Text style={styles.profileDescription}>
              Used for population norm comparisons and health calculations.
            </Text>
            <View style={styles.sexSelector}>
              <TouchableOpacity
                style={[
                  styles.sexOption,
                  selectedSex === 'male' && styles.sexOptionSelected,
                ]}
                onPress={() => setSelectedSex('male')}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.sexOptionText,
                    selectedSex === 'male' && styles.sexOptionTextSelected,
                  ]}
                >
                  Male
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.sexOption,
                  selectedSex === 'female' && styles.sexOptionSelected,
                ]}
                onPress={() => setSelectedSex('female')}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.sexOptionText,
                    selectedSex === 'female' && styles.sexOptionTextSelected,
                  ]}
                >
                  Female
                </Text>
              </TouchableOpacity>
            </View>
            {sex && (
              <Text style={styles.currentValue}>
                Current: {sex.charAt(0).toUpperCase() + sex.slice(1)}
              </Text>
            )}
          </View>

          <Button
            title={saving ? 'Saving...' : 'Save Profile'}
            onPress={handleSaveProfile}
            disabled={saving || profileLoading}
            style={styles.saveButton}
          />

          <TouchableOpacity
            style={styles.healthProfileLink}
            onPress={() => setShowHealthProfile(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.healthProfileLinkText}>Complete Full Health Profile →</Text>
          </TouchableOpacity>
        </View>

        {/* Suggest a Feature card */}
        <TouchableOpacity
          style={styles.suggestCard}
          onPress={() => setShowSuggestFeature(true)}
          activeOpacity={0.75}
        >
          <Text style={styles.suggestCardTitle}>💡 Suggest a Feature</Text>
          <Text style={styles.suggestCardSubtitle}>Help shape Majestic. Share your ideas →</Text>
        </TouchableOpacity>

        <View style={styles.settingsSection}>
          <Text style={styles.sectionTitle}>Settings</Text>

          {/* Sync with Majestic Web */}
          <View style={styles.syncCard}>
            <Text style={styles.syncTitle}>Sync with Majestic Web</Text>
            {syncEmail ? (
              <>
                <Text style={styles.syncStatus}>Signed in as {syncEmail}</Text>
                <Text style={styles.syncStatus}>
                  Last synced: {syncLastSynced ? new Date(syncLastSynced).toLocaleString() : 'Never'}
                </Text>
                <Button
                  title={syncLoading ? 'Syncing...' : 'Sync'}
                  onPress={handleSync}
                  disabled={syncLoading}
                  style={styles.syncButton}
                />
                <TouchableOpacity onPress={handleWebSignOut} activeOpacity={0.7} style={styles.signOutLink}>
                  <Text style={styles.signOutText}>Sign out</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TextInput
                  style={styles.syncInput}
                  value={loginEmail}
                  onChangeText={setLoginEmail}
                  placeholder="Email"
                  placeholderTextColor={HEALTH_COLORS.text.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <TextInput
                  style={styles.syncInput}
                  value={loginPassword}
                  onChangeText={setLoginPassword}
                  placeholder="Password"
                  placeholderTextColor={HEALTH_COLORS.text.muted}
                  secureTextEntry
                />
                <Button
                  title={syncLoading ? 'Signing in...' : 'Sign In'}
                  onPress={handleWebLogin}
                  disabled={syncLoading}
                  style={styles.syncButton}
                />
              </>
            )}
          </View>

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
      </ScrollView>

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

      <SuggestFeatureScreen
        visible={showSuggestFeature}
        onClose={() => setShowSuggestFeature(false)}
      />

      <Modal
        visible={showHealthProfile}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <HealthProfileScreen
          onBack={() => setShowHealthProfile(false)}
          onOpenSymptoms={() => setShowHealthProfile(false)}
          tabBarHeight={0}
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
    justifyContent: 'space-between',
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
  profileCard: {
    paddingVertical: 20,
    paddingHorizontal: 20,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    marginBottom: 16,
  },
  profileLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  profileDescription: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    marginBottom: 12,
  },
  input: {
    backgroundColor: HEALTH_COLORS.background,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  currentValue: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    fontStyle: 'italic',
  },
  sexSelector: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
  },
  sexOption: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: HEALTH_COLORS.background,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sexOptionSelected: {
    backgroundColor: HEALTH_COLORS.primary,
    borderColor: HEALTH_COLORS.primary,
  },
  sexOptionText: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  sexOptionTextSelected: {
    color: HEALTH_COLORS.text.primary,
  },
  saveButton: {
    marginTop: 8,
  },
  healthProfileLink: {
    marginTop: 14,
    alignItems: 'center',
  },
  healthProfileLinkText: {
    fontSize: 14,
    color: HEALTH_COLORS.primary,
    fontWeight: '500',
  },
  suggestCard: {
    marginTop: 24,
    paddingVertical: 18,
    paddingHorizontal: 20,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  suggestCardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  suggestCardSubtitle: {
    fontSize: 13,
    color: HEALTH_COLORS.text.secondary,
  },
  syncCard: {
    paddingVertical: 20,
    paddingHorizontal: 20,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    marginBottom: 12,
  },
  syncTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
  },
  syncStatus: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    marginBottom: 4,
  },
  syncInput: {
    backgroundColor: HEALTH_COLORS.background,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 10,
  },
  syncButton: {
    marginTop: 12,
  },
  signOutLink: {
    marginTop: 12,
    alignItems: 'center',
  },
  signOutText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textDecorationLine: 'underline',
  },
});

export default ProfileScreen;
