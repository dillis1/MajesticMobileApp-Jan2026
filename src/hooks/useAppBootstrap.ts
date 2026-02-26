/**
 * App bootstrap hook — initialises anonymous user identity and syncs metadata on launch.
 * Runs AnonymousUserService on mount. No authentication required.
 */
import { useEffect } from 'react';
import { AnonymousUserService } from '../services/AnonymousUserService';

export function useAppBootstrap(): void {
  useEffect(() => {
    AnonymousUserService.runBootstrap().catch((err) => {
      console.error('[useAppBootstrap] Error:', err);
    });
  }, []);
}
