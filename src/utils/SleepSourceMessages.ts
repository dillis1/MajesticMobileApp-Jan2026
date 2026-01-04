/**
 * Utility functions for displaying user-friendly sleep source messages
 */

export type SleepSourceType = 
  | 'APPLE_WATCH' 
  | 'OURA_RING' 
  | 'WHOOP' 
  | 'GARMIN' 
  | 'FITBIT' 
  | 'POLAR' 
  | 'APPLE_INFERRED' 
  | 'THIRD_PARTY' 
  | 'MANUAL' 
  | null;

/**
 * Determine if source is a wearable device
 */
export function isWearableSource(sourceType: SleepSourceType): boolean {
  return sourceType === 'APPLE_WATCH' || 
         sourceType === 'OURA_RING' || 
         sourceType === 'WHOOP' || 
         sourceType === 'GARMIN' || 
         sourceType === 'FITBIT' || 
         sourceType === 'POLAR';
}

/**
 * Determine if source is iPhone-based (inferred or manual)
 */
export function isIPhoneSource(sourceType: SleepSourceType): boolean {
  return sourceType === 'APPLE_INFERRED' || 
         sourceType === 'THIRD_PARTY' || 
         sourceType === 'MANUAL';
}

/**
 * Get user-friendly source detection message
 */
export function getSourceDetectionMessage(sourceType: SleepSourceType): string | null {
  if (!sourceType) {
    return null;
  }

  if (sourceType === 'APPLE_WATCH') {
    return 'Sleep detected via Apple Watch';
  }
  
  if (isWearableSource(sourceType)) {
    return 'Sleep detected via wearable';
  }
  
  if (sourceType === 'APPLE_INFERRED') {
    return 'Sleep detected via iPhone';
  }
  
  if (sourceType === 'THIRD_PARTY' || sourceType === 'MANUAL') {
    return 'Sleep detected via iPhone';
  }
  
  return null;
}

/**
 * Get prompt message for deeper insights
 */
export function getDeeperInsightsPrompt(sourceType: SleepSourceType, hasDetailedStages: boolean): string | null {
  // Only show prompt if we don't have detailed stages from Apple Watch
  if (sourceType === 'APPLE_WATCH' && hasDetailedStages) {
    return null; // Already have best data
  }
  
  // Show prompt for iPhone-based sources or wearables without detailed stages
  if (isIPhoneSource(sourceType) || (isWearableSource(sourceType) && !hasDetailedStages)) {
    return 'Wear Apple Watch at night to unlock deeper insights';
  }
  
  return null;
}

