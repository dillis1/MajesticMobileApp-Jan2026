import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Menu } from 'lucide-react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface HealthHeaderProps {
  onProfilePress?: () => void;
}

const HealthHeader: React.FC<HealthHeaderProps> = ({ onProfilePress }) => (
  <View style={styles.header}>
    <View style={styles.headerContent}>
      <View style={styles.titleContainer} />
      <TouchableOpacity 
        style={styles.profileIcon} 
        onPress={onProfilePress}
        activeOpacity={0.7}
      >
        <Menu size={24} color="#FFFFFF" strokeWidth={2} />
      </TouchableOpacity>
    </View>
  </View>
);

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: 'transparent',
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
    letterSpacing: -0.5,
  },
  profileIcon: {
    padding: 8,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default HealthHeader;
