import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabPulse } from '../hooks/useTabPulse';

import HealthMetricsComponent from './HealthMetrics';
import HealthHubScreen from './HealthHubScreen';
import DailyPlanScreen from './DailyPlanScreen';
import TopRisksScreen from './TopRisksScreen';
import SymptomsScreen from './SymptomsScreen';
import FunctionalHealthScreen from './FunctionalHealthScreen';
import BodySystemsScreen from './BodySystemsScreen';
import HealthProfileScreen from './HealthProfileScreen';
import LabResultsSummaryScreen from './LabResultsSummaryScreen';
import LabUploadScreen from './LabUploadScreen';
import LabReviewScreen from './LabReviewScreen';

type Tab = 'home' | 'health';
type HealthStack =
  | 'hub'
  | 'dailyPlan'
  | 'topRisks'
  | 'symptoms'
  | 'functionalHealth'
  | 'bodySystems'
  | 'healthProfile'
  | 'labResults'
  | 'labUpload'
  | 'labReview';

interface Props {
  onUploadPress?: () => void;
}

export default function MainTabNavigator({ onUploadPress }: Props) {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [healthStack, setHealthStack] = useState<HealthStack>('hub');

  const pillBottom = 10;
  const tabBarHeight = 64 + pillBottom;

  const activeColor = '#3b8af5';
  const inactiveColor = '#555';

  // Pulse animation — glow circle only, icon/label unchanged
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim  = useRef(new Animated.Value(0)).current;
  const { shouldPulse, markEngaged } = useTabPulse();

  useEffect(() => {
    if (!shouldPulse) return;

    const animation = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.05, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1.0,  duration: 600, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(glowAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
          Animated.timing(glowAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
        ]),
      ]),
      { iterations: 3 }
    );

    animation.start();
    const timeout = setTimeout(() => {
      animation.stop();
      pulseAnim.setValue(1);
      glowAnim.setValue(0);
    }, 4000);

    return () => {
      animation.stop();
      pulseAnim.setValue(1);
      glowAnim.setValue(0);
      clearTimeout(timeout);
    };
  }, [shouldPulse]);

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.20],
  });

  const handleHealthTabPress = useCallback(() => {
    markEngaged();
    setActiveTab('health');
  }, [markEngaged]);

  const handleOpenHealthStack = useCallback((screen: 'topRisks' | 'healthProfile' | 'symptoms' | 'dailyPlan') => {
    setActiveTab('health');
    setHealthStack(screen);
  }, []);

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
          onSwitchToHealth={() => setActiveTab('health')}
          onOpenHealthStack={handleOpenHealthStack}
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
        {healthStack === 'hub' && (
          <HealthHubScreen
            onSwitchToHome={() => setActiveTab('home')}
            onOpenDailyPlan={() => setHealthStack('dailyPlan')}
            onOpenTopRisks={() => setHealthStack('topRisks')}
            onOpenSymptoms={() => setHealthStack('symptoms')}
            onOpenFunctionalHealth={() => setHealthStack('functionalHealth')}
            onOpenBodySystems={() => setHealthStack('bodySystems')}
            onOpenHealthProfile={() => setHealthStack('healthProfile')}
            onOpenLabResults={() => setHealthStack('labResults')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'healthProfile' && (
          <HealthProfileScreen
            onBack={() => setHealthStack('hub')}
            onOpenSymptoms={() => setHealthStack('symptoms')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'dailyPlan' && (
          <DailyPlanScreen
            onBack={() => setHealthStack('hub')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'topRisks' && (
          <TopRisksScreen
            onBack={() => setHealthStack('hub')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'symptoms' && (
          <SymptomsScreen
            onBack={() => setHealthStack('hub')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'functionalHealth' && (
          <FunctionalHealthScreen
            onBack={() => setHealthStack('hub')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'bodySystems' && (
          <BodySystemsScreen
            onBack={() => setHealthStack('hub')}
            onOpenUpload={() => setHealthStack('labUpload')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'labResults' && (
          <LabResultsSummaryScreen
            onBack={() => setHealthStack('hub')}
            onOpenUpload={() => setHealthStack('labUpload')}
            onOpenReview={() => setHealthStack('labReview')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'labUpload' && (
          <LabUploadScreen
            onBack={() => setHealthStack('labResults')}
            onUploaded={() => setHealthStack('labResults')}
            tabBarHeight={tabBarHeight}
          />
        )}
        {healthStack === 'labReview' && (
          <LabReviewScreen
            onBack={() => setHealthStack('labResults')}
            tabBarHeight={tabBarHeight}
          />
        )}
      </View>

      {/* Tab bar */}
      <View style={[styles.tabBar, { bottom: pillBottom }]}>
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
          onPress={handleHealthTabPress}
        >
          {/* Glow circle — purely additive, does not affect icon or label */}
          <View style={styles.iconWrapper}>
            <Animated.View style={[styles.glowCircle, { opacity: glowOpacity, transform: [{ scale: pulseAnim }] }]} />
            <Text style={[styles.tabIconText, { color: activeTab === 'health' ? activeColor : inactiveColor }]}>♥</Text>
          </View>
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
  iconWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 36,
    height: 24,
  },
  glowCircle: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0A84FF',
  },
  tabIconText: {
    fontSize: 20,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
});
