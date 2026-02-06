/**
 * Majestic Health App
 * https://github.com/facebook/react-native
 *
 * @format
 */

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

// Dev helpers for testing
if (__DEV__) {
  require('./src/utils/devHelpers');
}

function App() {
  console.log('🚀🚀🚀 LATEST CODE VERSION 3.1.1 - App started with PERMISSION FLOW! 🚀🚀🚀');
  console.log('📱 Majestic Health App with onboarding-integrated permissions');
  console.log('🔧 DEV: Auto-resetting onboarding for testing');
  
  const isDarkMode = useColorScheme() === 'dark';
  const [showUploadModal, setShowUploadModal] = useState(false);
  
  // Onboarding state
  const [isLoading, setIsLoading] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Check onboarding status on mount
  useEffect(() => {
    const checkOnboarding = async () => {
      console.log('🔍 Starting onboarding check...');
      
      // DEV: Force reset onboarding on every launch (for testing permission flow)
      if (__DEV__) {
        console.log('🔄 DEV MODE: Resetting onboarding...');
        await OnboardingService.resetOnboarding();
        console.log('✅ Onboarding reset complete');
      }
      
      const shouldShow = await OnboardingService.shouldShowOnboarding();
      console.log('🔍 Should show onboarding:', shouldShow);
      
      if (shouldShow) {
        console.log('✅ Setting showOnboarding = true');
      } else {
        console.log('❌ Setting showOnboarding = false (will show home screen)');
      }
      
      setShowOnboarding(shouldShow);
      setIsLoading(false);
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
