// User Profile Service
// Manages user profile data including age, sex, and other personal information

import AsyncStorage from '@react-native-async-storage/async-storage';

export interface UserProfile {
  age: number | null;
  sex: 'male' | 'female' | null;
  dateOfBirth: string | null; // ISO date string
  lastUpdated: string; // ISO timestamp
}

const PROFILE_STORAGE_KEY = 'majestic_user_profile';

class UserProfileService {
  private static instance: UserProfileService;
  private profile: UserProfile | null = null;

  private constructor() {}

  static getInstance(): UserProfileService {
    if (!UserProfileService.instance) {
      UserProfileService.instance = new UserProfileService();
    }
    return UserProfileService.instance;
  }

  /**
   * Load user profile from storage
   */
  async loadProfile(): Promise<UserProfile | null> {
    try {
      const stored = await AsyncStorage.getItem(PROFILE_STORAGE_KEY);
      if (stored) {
        this.profile = JSON.parse(stored);
        return this.profile;
      }
      return null;
    } catch (error) {
      console.error('Error loading user profile:', error);
      return null;
    }
  }

  /**
   * Save user profile to storage
   */
  async saveProfile(profile: Partial<UserProfile>): Promise<UserProfile> {
    try {
      const existingProfile = await this.loadProfile();
      const updatedProfile: UserProfile = {
        age: profile.age ?? existingProfile?.age ?? null,
        sex: profile.sex ?? existingProfile?.sex ?? null,
        dateOfBirth: profile.dateOfBirth ?? existingProfile?.dateOfBirth ?? null,
        lastUpdated: new Date().toISOString(),
      };

      // Calculate age from date of birth if provided
      if (updatedProfile.dateOfBirth && !updatedProfile.age) {
        updatedProfile.age = this.calculateAgeFromDateOfBirth(updatedProfile.dateOfBirth);
      }

      // Calculate date of birth from age if provided
      if (updatedProfile.age && !updatedProfile.dateOfBirth) {
        // Approximate date of birth (January 1st of birth year)
        const currentYear = new Date().getFullYear();
        const birthYear = currentYear - updatedProfile.age;
        updatedProfile.dateOfBirth = `${birthYear}-01-01`;
      }

      await AsyncStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(updatedProfile));
      this.profile = updatedProfile;
      return updatedProfile;
    } catch (error) {
      console.error('Error saving user profile:', error);
      throw error;
    }
  }

  /**
   * Get current profile (from memory or storage)
   */
  async getProfile(): Promise<UserProfile | null> {
    if (this.profile) {
      return this.profile;
    }
    return await this.loadProfile();
  }

  /**
   * Update age
   */
  async updateAge(age: number): Promise<UserProfile> {
    return await this.saveProfile({ age });
  }

  /**
   * Update sex
   */
  async updateSex(sex: 'male' | 'female'): Promise<UserProfile> {
    return await this.saveProfile({ sex });
  }

  /**
   * Update date of birth
   */
  async updateDateOfBirth(dateOfBirth: string): Promise<UserProfile> {
    return await this.saveProfile({ dateOfBirth });
  }

  /**
   * Clear profile
   */
  async clearProfile(): Promise<void> {
    try {
      await AsyncStorage.removeItem(PROFILE_STORAGE_KEY);
      this.profile = null;
    } catch (error) {
      console.error('Error clearing user profile:', error);
      throw error;
    }
  }

  /**
   * Calculate age from date of birth
   */
  private calculateAgeFromDateOfBirth(dateOfBirth: string): number {
    const birthDate = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    
    return age;
  }

  /**
   * Get chronological age (from age or calculated from date of birth)
   */
  async getChronologicalAge(): Promise<number | null> {
    const profile = await this.getProfile();
    if (!profile) return null;

    if (profile.age) {
      return profile.age;
    }

    if (profile.dateOfBirth) {
      return this.calculateAgeFromDateOfBirth(profile.dateOfBirth);
    }

    return null;
  }
}

// Export singleton instance
export const userProfileService = UserProfileService.getInstance();
export default userProfileService;

