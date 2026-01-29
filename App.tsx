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
import HealthMetricsComponent from './src/components/HealthMetrics';
import UploadTestResults from './src/components/UploadTestResults';
import OnboardingFlow from './src/components/onboarding/OnboardingFlow';
import OnboardingService from './src/services/OnboardingService';
import { HEALTH_COLORS } from './src/constants/healthConstants';
import AnalyticsService from './src/services/AnalyticsService';

function App() {
  console.log('🚀🚀🚀 LATEST CODE VERSION 2.0 - App started! 🚀🚀🚀');
  console.log('📱 Majestic Health App with real data, HRV permissions, and stress score UI');
  console.log('🔧 Features: No sample data, proper error handling, historical baselines');
  
  const isDarkMode = useColorScheme() === 'dark';
  const [showUploadModal, setShowUploadModal] = useState(false);
  
  // Onboarding state
  const [isLoading, setIsLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Check onboarding status on mount
  useEffect(() => {
    const checkOnboarding = async () => {
      const shouldShow = await OnboardingService.shouldShowOnboarding();
      setShowOnboarding(shouldShow);
      setIsLoading(false);
      
      // Track session start if not showing onboarding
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

  // Handle onboarding completion
  const handleOnboardingComplete = async () => {
    setShowOnboarding(false);
    // Track session when user completes onboarding
    await AnalyticsService.trackSessionStart();
  };

  // Loading state while checking onboarding
  if (isLoading) {
    return (
      <SafeAreaProvider>
        <View style={styles.loadingContainer}>
          <StatusBar barStyle="light-content" />
          <ActivityIndicator size="large" color="#0A84FF" />
        </View>
      </SafeAreaProvider>
    );
  }

  // Show onboarding if needed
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
