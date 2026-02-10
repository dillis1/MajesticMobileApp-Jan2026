/**
 * Majestic Health App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import 'react-native-get-random-values'; // Must be first — polyfill for crypto.randomUUID()
import React, { useState, useEffect } from 'react';
import { StatusBar, useColorScheme, Modal, View, ActivityIndicator, StyleSheet } from 'react-native';
import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import HealthMetricsComponent from './src/components/HealthMetrics';
import UploadTestResults from './src/components/UploadTestResults';
import OnboardingFlow from './src/components/onboarding/OnboardingFlow';
import OnboardingService from './src/services/OnboardingService';
import { HEALTH_COLORS } from './src/constants/healthConstants';
import { useAppBootstrap } from './src/hooks/useAppBootstrap';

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

  useAppBootstrap();
  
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

  // Handle onboarding completion
  const handleOnboardingComplete = () => {
    setShowOnboarding(false);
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
      <HealthMetricsComponent onUploadPress={() => setShowUploadModal(true)} />
      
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
