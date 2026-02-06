/**
 * Dev Helpers
 * Utility functions for development and testing
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';

/**
 * Reset onboarding to test first-time user flow
 * Only available in DEV builds
 */
export const resetOnboarding = async (): Promise<void> => {
  if (!__DEV__) {
    console.warn('resetOnboarding only available in DEV mode');
    return;
  }

  try {
    await AsyncStorage.removeItem('hasCompletedOnboarding');
    console.log('✅ Onboarding reset successfully');
    Alert.alert(
      'Onboarding Reset',
      'Close and reopen the app to see onboarding flow.',
      [{ text: 'OK' }]
    );
  } catch (error) {
    console.error('Failed to reset onboarding:', error);
    Alert.alert('Error', 'Failed to reset onboarding');
  }
};

/**
 * Make devHelpers available globally in DEV
 */
if (__DEV__) {
  (global as any).devHelpers = {
    resetOnboarding,
  };
  console.log('🔧 Dev helpers loaded. Use: devHelpers.resetOnboarding()');
}
