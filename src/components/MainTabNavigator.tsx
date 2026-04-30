import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cacheInvalidate, cacheInvalidatePrefix, CACHE_KEYS } from '../services/AppCache';
import {
  resetPendingSuggestionsCache,
  resetUploadsCache,
} from '../services/LabResultsService';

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
            onUploaded={() => {
              // Invalidate lab-derived caches so body systems, functional health,
              // and risk screens fetch fresh data on next mount.
              cacheInvalidate(
                CACHE_KEYS.DASHBOARD,
                CACHE_KEYS.HEALTH_AREAS,
                CACHE_KEYS.PERSONALIZED_RISKS,
                CACHE_KEYS.NEXT_TESTS,
                // Phase 2 — Lab Results caches
                CACHE_KEYS.LAB_UPLOADS,
                CACHE_KEYS.METRICS,
                CACHE_KEYS.PENDING_SUGGESTIONS,
              ).catch(() => {});
              // Per-id detail caches: clear all so each system / area refetches
              // its updated insights, context, symptoms, and trends.
              cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_DETAIL_PREFIX).catch(() => {});
              cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_SYMPTOMS_PREFIX).catch(() => {});
              cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_CONTEXT_PREFIX).catch(() => {});
              cacheInvalidatePrefix(CACHE_KEYS.SYSTEM_TRENDS_PREFIX).catch(() => {});
              cacheInvalidatePrefix(CACHE_KEYS.HEALTH_AREA_DETAIL_PREFIX).catch(() => {});
              // Phase 2 — clear in-memory module caches so the next mount of
              // useLabUploads / usePendingSuggestions doesn't show stale state
              // before the AsyncStorage refresh lands. Note: lab "upload
              // complete" here is file-upload-success, not OCR/processing
              // complete. UploadRow.processing_status surfaces 'processing'
              // visibly via existing UI in ContributingTestsCard until backend
              // finishes; this is the documented UX path A.
              resetUploadsCache();
              resetPendingSuggestionsCache();
              setHealthStack('labResults');
            }}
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
