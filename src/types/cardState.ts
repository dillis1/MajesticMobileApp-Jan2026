/**
 * CardState Types for Progressive Loading
 * 
 * Enables per-card loading/empty/ready states for health metrics tiles.
 */

export type CardState = 'loading' | 'empty' | 'ready';

export type EmptyReason = 
  | 'no_data' 
  | 'permissions_denied' 
  | 'error' 
  | 'timeout' 
  | 'insufficient_data';

export type PermissionState = 'checking' | 'denied' | 'granted' | 'not_requested';

/**
 * Derive card state from loading/error/data/permission state
 * 
 * Order matters:
 * 1. Loading takes precedence
 * 2. Permission checking (without data) shows loading
 * 3. Permission denied shows empty
 * 4. Error or no data shows empty
 * 5. Otherwise ready
 */
export function deriveCardState(
  loading: boolean,
  error: string | null | Error,
  data: any,
  permissionState: PermissionState
): CardState {
  // Prioritize data presence over global loading state for progressive updates
  // If data is available, show ready even if other signals are still loading
  if (data) return 'ready';
  if (loading && !data) return 'loading';
  if (permissionState === 'checking' && !data) return 'loading';
  if (permissionState === 'checking' && data) return 'ready';
  if (permissionState === 'denied') return 'empty';
  if (error || data === null || data === undefined) return 'empty';
  return 'ready';
}

/**
 * Get empty reason from error and permission state
 */
export function getEmptyReason(
  error: string | null | Error,
  permissionState: PermissionState,
  defaultReason: EmptyReason = 'no_data'
): EmptyReason {
  if (permissionState === 'denied') return 'permissions_denied';
  if (error !== null && error !== undefined) return 'error';
  return defaultReason;
}
