import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import AppsScreen from './AppsScreen';
import SampleDataScreen from './SampleDataScreen';

interface ProfileScreenProps {
  onClose: () => void;
  onTrainingLoadStateChange?: () => void;
}

const ProfileScreen: React.FC<ProfileScreenProps> = ({ onClose, onTrainingLoadStateChange }) => {
  const [showApps, setShowApps] = useState(false);
  const [showSampleData, setShowSampleData] = useState(false);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Profile</Text>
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
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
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
});

export default ProfileScreen;
