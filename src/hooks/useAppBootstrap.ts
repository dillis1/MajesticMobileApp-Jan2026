/**
 * App bootstrap hook — initializes install identity and syncs metadata when auth is ready.
 * Runs Step 1 (install identity), then Step 3 (sync pipeline) when getAuthUserId returns a session.
 * See docs/plan-app-user-metadata.md
 */
import { useEffect } from 'react';
import { AppUserMetadataService } from '../services/AppUserMetadataService';
import { getSupabaseClient } from '../config/supabase';

export type GetAuthUserIdFn = () => Promise<string | null>;

/**
 * Bootstrap the app: run Step 1, then listen for auth and run Step 3.
 * @param getAuthUserId — returns current auth user id when not using Supabase auth, or null
 */
export function useAppBootstrap(getAuthUserId?: GetAuthUserIdFn): void {
  useEffect(() => {
    const run = async (): Promise<void> => {
      const supabase = getSupabaseClient();
      const getUserId = async (): Promise<string | null> => {
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          return data.session?.user?.id ?? null;
        }
        return getAuthUserId?.() ?? null;
      };

      await AppUserMetadataService.runBootstrap(getUserId);
    };

    run().catch((err) => {
      console.error('[useAppBootstrap] Error:', err);
    });

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data } = supabase.auth.onAuthStateChange(() => {
        run().catch((err) => console.error('[useAppBootstrap] Auth change error:', err));
      });
      return () => {
        data.subscription.unsubscribe();
      };
    }
  }, []);
}
