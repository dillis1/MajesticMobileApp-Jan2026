import React from 'react';
import { View, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Menu, RotateCcw } from 'lucide-react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface HealthHeaderProps {
  onProfilePress?: () => void;
  onRefreshPress?: () => void;
  isRefreshing?: boolean;
}

const HealthHeader: React.FC<HealthHeaderProps> = ({
  onProfilePress,
  onRefreshPress,
  isRefreshing = false,
}) => (
  <View style={styles.header}>
    <View style={styles.headerContent}>
      <View style={styles.titleContainer} />
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={onRefreshPress}
          activeOpacity={0.7}
          disabled={isRefreshing}
        >
          {isRefreshing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <RotateCcw size={22} color="#FFFFFF" strokeWidth={2} />
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={onProfilePress}
          activeOpacity={0.7}
        >
          <Menu size={24} color="#FFFFFF" strokeWidth={2} />
        </TouchableOpacity>
      </View>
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
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconButton: {
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 40,
    minHeight: 40,
  },
});

export default HealthHeader;
