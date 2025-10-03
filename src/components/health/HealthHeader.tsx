import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface HealthHeaderProps {
  onProfilePress?: () => void;
}

const HealthHeader: React.FC<HealthHeaderProps> = ({ onProfilePress }) => (
  <View style={styles.header}>
    <View style={styles.headerContent}>
      <View style={styles.titleContainer}>
        <Text style={styles.headerTitle}>Majestic</Text>
        <Text style={styles.headerSubtitle}>Your health insights</Text>
      </View>
      <TouchableOpacity 
        style={styles.profileIcon} 
        onPress={onProfilePress}
        activeOpacity={0.7}
      >
        <View style={styles.profileIconInner} />
      </TouchableOpacity>
    </View>
  </View>
);

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: HEALTH_COLORS.background,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleContainer: {
    flex: 1,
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
  profileIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  profileIconInner: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: HEALTH_COLORS.text.secondary,
  },
});

export default HealthHeader;
