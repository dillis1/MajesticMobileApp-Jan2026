import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import HealthMetricsComponent from './HealthMetrics';
import HealthHubScreen from './HealthHubScreen';

type Tab = 'home' | 'health';

interface Props {
  onUploadPress?: () => void;
}

export default function MainTabNavigator({ onUploadPress }: Props) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<Tab>('home');

  const pillBottom = 10;
  const tabBarHeight = 64 + pillBottom;

  const activeColor = '#3b8af5';
  const inactiveColor = '#555';

  return (
    <View style={styles.root}>
      {/* Home screen */}
      <View
        style={[
          StyleSheet.absoluteFillObject,
          {
            zIndex: activeTab === 'home' ? 1 : 0,
            pointerEvents: activeTab === 'home' ? 'auto' : 'none',
          },
        ]}
      >
        <HealthMetricsComponent
          onUploadPress={onUploadPress}
          bottomTabPadding={tabBarHeight}
        />
      </View>

      {/* Health screen */}
      <View
        style={[
          StyleSheet.absoluteFillObject,
          {
            zIndex: activeTab === 'health' ? 1 : 0,
            pointerEvents: activeTab === 'health' ? 'auto' : 'none',
          },
        ]}
      >
        <HealthHubScreen
          onSwitchToHome={() => setActiveTab('home')}
          tabBarHeight={tabBarHeight}
        />
      </View>

      {/* Tab bar */}
      <View
        style={[styles.tabBar, { bottom: pillBottom }]}
      >
        <TouchableOpacity
          style={styles.tabItem}
          activeOpacity={0.7}
          onPress={() => setActiveTab('home')}
        >
          <Text style={[styles.tabIconText, { color: activeTab === 'home' ? activeColor : inactiveColor }]}>⌂</Text>
          <Text style={[styles.tabLabel, { color: activeTab === 'home' ? activeColor : inactiveColor }]}>
            Home
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          activeOpacity={0.7}
          onPress={() => setActiveTab('health')}
        >
          <Text style={[styles.tabIconText, { color: activeTab === 'health' ? activeColor : inactiveColor }]}>♥</Text>
          <Text style={[styles.tabLabel, { color: activeTab === 'health' ? activeColor : inactiveColor }]}>
            Health
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    height: 64,
    zIndex: 2,
    backgroundColor: 'rgba(12,12,24,0.95)',
    borderRadius: 32,
    borderWidth: 0.5,
    borderColor: '#2a2a3a',
    flexDirection: 'row',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabIconText: {
    fontSize: 20,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
});
