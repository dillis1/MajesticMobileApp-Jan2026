// src/utils/getBackgroundVariant.ts
// Time-based background variant selection

export type BackgroundVariant = 'morning' | 'day' | 'night';

/**
 * Determines which background variant to use based on local device time.
 * - Morning: 5am - 10am
 * - Day: 10am - 6pm
 * - Night: 6pm - 5am
 */
export function getBackgroundVariant(date = new Date()): BackgroundVariant {
  const hour = date.getHours();
  if (hour >= 5 && hour < 10) return 'morning';
  if (hour >= 10 && hour < 18) return 'day';
  return 'night';
}

// Background images - require() evaluated at build time
export const BACKGROUND_IMAGES = {
  morning: require('../assets/backgrounds/morning.png'),
  day: require('../assets/backgrounds/day.png'),
  night: require('../assets/backgrounds/night.png'),
} as const;
