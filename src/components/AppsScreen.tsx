import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import HealthAppScreen from './HealthAppScreen';

interface AppsScreenProps {
  onClose: () => void;
}

const AppsScreen: React.FC<AppsScreenProps> = ({ onClose }) => {
  const [showHealthApp, setShowHealthApp] = useState(false);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Apps</Text>
      </View>
      
      <View style={styles.content}>
        <Text style={styles.label}>Apps</Text>
        <Text style={styles.description}>
          This is the Apps screen. You can manage connected apps and integrations here.
        </Text>

        <View style={styles.appsSection}>
          <Text style={styles.sectionTitle}>Connected Apps</Text>
          
          <TouchableOpacity 
            style={styles.appItem}
            onPress={() => setShowHealthApp(true)}
            activeOpacity={0.7}
          >
            <View style={styles.appItemLeft}>
              <View style={styles.appIcon}>
                <Text style={styles.appIconText}>🏥</Text>
              </View>
              <View style={styles.appInfo}>
                <Text style={styles.appName}>Health App</Text>
                <Text style={styles.appDescription}>Manage health data and permissions</Text>
              </View>
            </View>
            <Text style={styles.appItemArrow}>›</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Modal
        visible={showHealthApp}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <HealthAppScreen onClose={() => setShowHealthApp(false)} />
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
  appsSection: {
    marginTop: 40,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  appItem: {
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
  },
  appItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  appIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: HEALTH_COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  appIconText: {
    fontSize: 24,
  },
  appInfo: {
    flex: 1,
  },
  appName: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  appDescription: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
  },
  appItemArrow: {
    fontSize: 20,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '300',
  },
});

export default AppsScreen;
