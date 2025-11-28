// User Profile Hook
// Manages user profile state and operations

import { useState, useEffect, useCallback } from 'react';
import { userProfileService, UserProfile } from '../services/UserProfileService';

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

  /**
   * Load profile from storage
   */
  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const loadedProfile = await userProfileService.loadProfile();
      setProfile(loadedProfile);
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

