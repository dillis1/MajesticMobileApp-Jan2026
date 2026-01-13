/**
 * Onboarding Service
 * Manages onboarding state and persistence
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = {
  HAS_COMPLETED_ONBOARDING: 'hasCompletedOnboarding',
  FORCE_SHOW_ONBOARDING: 'forceShowOnboarding',
};

export const OnboardingService = {
  /**
   * Check if onboarding should be shown
   * Returns true if:
   * - forceShowOnboarding is true, OR
   * - hasCompletedOnboarding is not true
   */
  async shouldShowOnboarding(): Promise<boolean> {
    try {
      const [forceShow, hasCompleted] = await Promise.all([
        AsyncStorage.getItem(KEYS.FORCE_SHOW_ONBOARDING),
        AsyncStorage.getItem(KEYS.HAS_COMPLETED_ONBOARDING),
      ]);

      if (forceShow === 'true') {
        return true;
      }

      return hasCompleted !== 'true';
    } catch (error) {
      console.error('[OnboardingService] Error checking onboarding status:', error);
      // Default to showing onboarding if there's an error
      return true;
    }
  },

  /**
   * Mark onboarding as completed
   */
  async completeOnboarding(): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.HAS_COMPLETED_ONBOARDING, 'true');
      console.log('[OnboardingService] Onboarding completed');
    } catch (error) {
      console.error('[OnboardingService] Error completing onboarding:', error);
    }
  },

  /**
   * Set the force show onboarding flag (for testing)
   */
  async setForceShowOnboarding(value: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(KEYS.FORCE_SHOW_ONBOARDING, value ? 'true' : 'false');
      console.log('[OnboardingService] Force show onboarding set to:', value);
    } catch (error) {
      console.error('[OnboardingService] Error setting force show:', error);
    }
  },

  /**
   * Reset onboarding state (for testing)
   */
  async resetOnboarding(): Promise<void> {
    try {
      await Promise.all([
        AsyncStorage.removeItem(KEYS.HAS_COMPLETED_ONBOARDING),
        AsyncStorage.removeItem(KEYS.FORCE_SHOW_ONBOARDING),
      ]);
      console.log('[OnboardingService] Onboarding state reset');
    } catch (error) {
      console.error('[OnboardingService] Error resetting onboarding:', error);
    }
  },
};

export default OnboardingService;
