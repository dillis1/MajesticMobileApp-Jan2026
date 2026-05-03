/**
 * Majestic Health App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import React, { useState, useEffect } from 'react';
import { StatusBar, useColorScheme, Modal, View, ActivityIndicator, StyleSheet, AppState } from 'react-native';
import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import MainTabNavigator from './src/components/MainTabNavigator';
import UploadTestResults from './src/components/UploadTestResults';
import OnboardingFlow from './src/components/onboarding/OnboardingFlow';
import OnboardingService from './src/services/OnboardingService';
import { HEALTH_COLORS } from './src/constants/healthConstants';
import { useAppBootstrap } from './src/hooks/useAppBootstrap';
import AnalyticsService from './src/services/AnalyticsService';
import { subscribeToPlanBackgroundRefresh } from './src/services/PlanRefreshBridge';
import notifee, { AuthorizationStatus } from '@notifee/react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { GOOGLE_WEB_CLIENT_ID, GOOGLE_IOS_CLIENT_ID } from './src/constants/googleAuth';

GoogleSignin.configure({
  webClientId: GOOGLE_WEB_CLIENT_ID,
  iosClientId: GOOGLE_IOS_CLIENT_ID,
  offlineAccess: false,
});

// Dev helpers for testing
if (__DEV__) {
  require('./src/utils/devHelpers');
}

function App() {
  console.log('🚀🚀🚀 LATEST CODE VERSION 3.1.1 - App started with PERMISSION FLOW! 🚀🚀🚀');
  console.log('📱 Majestic Health App with onboarding-integrated permissions');
  console.log('🔧 DEV: Setting FORCE_SHOW_ONBOARDING to false for performance testing');
  
  const isDarkMode = useColorScheme() === 'dark';
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useAppBootstrap();

  // Plan BG refresh: subscribe to native RunPlanAggregation events (iOS only)
  useEffect(() => {
    subscribeToPlanBackgroundRefresh();
  }, []);

  // Onboarding state - start optimistic (show app immediately)
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Check onboarding status in background (non-blocking)
  useEffect(() => {
    const checkOnboarding = async () => {
      console.log('🔍 Starting onboarding check...');
      
      // DEV: Set FORCE_SHOW_ONBOARDING to false so onboarding won't always show
      if (__DEV__) {
        await OnboardingService.setForceShowOnboarding(false);
      }
      
      // DEV: Force reset onboarding on every launch (for testing permission flow)
      // Commented out to allow testing home screen performance
      // if (__DEV__) {
      //   console.log('🔄 DEV MODE: Resetting onboarding...');
      //   await OnboardingService.resetOnboarding();
      //   console.log('✅ Onboarding reset complete');
      // }
      
      const shouldShow = await OnboardingService.shouldShowOnboarding();
      console.log('🔍 Should show onboarding:', shouldShow);
      
      if (shouldShow) {
        console.log('✅ Setting showOnboarding = true');
      } else {
        console.log('❌ Setting showOnboarding = false (will show home screen)');
      }
      
      setShowOnboarding(shouldShow);
      setIsLoading(false);
      if (!shouldShow) {
        await AnalyticsService.trackSessionStart();
      }
    };
    checkOnboarding();
  }, []);

  useEffect(() => {
    console.log('[Theme] Apple Dark Mode tokens active:', {
      background: HEALTH_COLORS.background,
      surface: HEALTH_COLORS.cardBackground,
      border: HEALTH_COLORS.cardBorder,
      primary: HEALTH_COLORS.primary,
      textPrimary: HEALTH_COLORS.text.primary,
      textSecondary: HEALTH_COLORS.text.secondary,
      success: HEALTH_COLORS.success,
      warning: HEALTH_COLORS.warning,
      error: HEALTH_COLORS.error,
    });
  }, []);

  // Track session when app resumes from background
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active' && !showOnboarding && !isLoading) {
        AnalyticsService.trackSessionStart();
      }
    });

    return () => subscription.remove();
  }, [showOnboarding, isLoading]);

  // Notification system readiness — derived, not stored.
  // False during loading and during onboarding; true only after both resolve.
  // Prevents notifee from initializing before the permission screen completes.
  const notificationSystemReady = !isLoading && !showOnboarding;

  useEffect(() => {
    if (!notificationSystemReady) return;
    const unsub = notifee.onForegroundEvent(async ({ type: _type, detail: _detail }) => {
      const settings = await notifee.getNotificationSettings();
      if (settings.authorizationStatus !== AuthorizationStatus.AUTHORIZED) return;
      // no-op for now — future foreground handlers go here
    });
    return unsub;
  }, [notificationSystemReady]);

  // Handle onboarding completion
  const handleOnboardingComplete = async () => {
    setShowOnboarding(false);
    // Track session when user completes onboarding
    await AnalyticsService.trackSessionStart();
  };

  // Show onboarding if needed (full-screen overlay)
  if (showOnboarding) {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <OnboardingFlow onComplete={handleOnboardingComplete} />
      </SafeAreaProvider>
    );
  }

  // Main app
  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
      <MainTabNavigator onUploadPress={() => setShowUploadModal(true)} />
      
      <Modal
        visible={showUploadModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <UploadTestResults onClose={() => setShowUploadModal(false)} />
      </Modal>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default App;
