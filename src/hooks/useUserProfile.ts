// User Profile Hook
// Manages user profile state and operations

import { useState, useEffect, useCallback, useRef } from 'react';
import { userProfileService, UserProfile } from '../services/UserProfileService';
import HealthKitService from '../services/HealthKitBridge';

export interface UseUserProfileReturn {
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  updateAge: (age: number) => Promise<void>;
  updateSex: (sex: 'male' | 'female') => Promise<void>;
  updateDateOfBirth: (dateOfBirth: string) => Promise<void>;
  clearProfile: () => Promise<void>;
  refresh: () => Promise<void>;
  chronologicalAge: number | null;
  sex: 'male' | 'female' | null;
}

export const useUserProfile = (): UseUserProfileReturn => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Ref to prevent concurrent auto-populate attempts
  const isAutoPopulatingRef = useRef(false);

  /**
   * Load profile from storage and auto-populate from HealthKit if empty
   */
  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const loadedProfile = await userProfileService.loadProfile();
      setProfile(loadedProfile);
      
      // Auto-populate from HealthKit if fields are empty (only once per load)
      if (!isAutoPopulatingRef.current) {
        isAutoPopulatingRef.current = true;
        try {
          // Auto-populate DOB if both dateOfBirth and age are missing
          if (!loadedProfile?.dateOfBirth && !loadedProfile?.age) {
            const healthKitDOB = await HealthKitService.getDateOfBirth();
            if (healthKitDOB?.value) {
              const updatedProfile = await userProfileService.updateDateOfBirth(healthKitDOB.value);
              setProfile(updatedProfile);
            }
          }
          
          // Auto-populate sex if missing (only male/female, skip other/unknown)
          if (!loadedProfile?.sex) {
            const healthKitSex = await HealthKitService.getBiologicalSex();
            if (healthKitSex === 'male' || healthKitSex === 'female') {
              const updatedProfile = await userProfileService.updateSex(healthKitSex);
              setProfile(updatedProfile);
            }
          }
        } catch (e) {
          // Silent fail - user can enter manually
          console.log('[useUserProfile] Auto-populate from HealthKit failed:', e);
        } finally {
          isAutoPopulatingRef.current = false;
        }
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load profile';
      setError(errorMessage);
      console.error('Error loading profile:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Update age
   */
  const updateAge = useCallback(async (age: number) => {
    try {
      setError(null);
      const updatedProfile = await userProfileService.updateAge(age);
      setProfile(updatedProfile);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update age';
      setError(errorMessage);
      throw err;
    }
  }, []);

  /**
   * Update sex
   */
  const updateSex = useCallback(async (sex: 'male' | 'female') => {
    try {
      setError(null);
      const updatedProfile = await userProfileService.updateSex(sex);
      setProfile(updatedProfile);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update sex';
      setError(errorMessage);
      throw err;
    }
  }, []);

  /**
   * Update date of birth
   */
  const updateDateOfBirth = useCallback(async (dateOfBirth: string) => {
    try {
      setError(null);
      const updatedProfile = await userProfileService.updateDateOfBirth(dateOfBirth);
      setProfile(updatedProfile);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update date of birth';
      setError(errorMessage);
      throw err;
    }
  }, []);

  /**
   * Clear profile
   */
  const clearProfile = useCallback(async () => {
    try {
      setError(null);
      await userProfileService.clearProfile();
      setProfile(null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to clear profile';
      setError(errorMessage);
      throw err;
    }
  }, []);

  /**
   * Refresh profile
   */
  const refresh = useCallback(async () => {
    await loadProfile();
  }, [loadProfile]);

  // Load profile on mount
  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Calculate chronological age
  const chronologicalAge = profile?.age ?? 
    (profile?.dateOfBirth ? calculateAgeFromDateOfBirth(profile.dateOfBirth) : null);

  const sex = profile?.sex ?? null;

  return {
    profile,
    loading,
    error,
    updateAge,
    updateSex,
    updateDateOfBirth,
    clearProfile,
    refresh,
    chronologicalAge,
    sex,
  };
};

/**
 * Calculate age from date of birth
 */
function calculateAgeFromDateOfBirth(dateOfBirth: string): number {
  const birthDate = new Date(dateOfBirth);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  
  return age;
}

