/**
 * Top Risks completion flag (client-only, per-user).
 *
 * Once a user completes the 3-step Top Risks & Tests flow (taps Done on
 * Step 2), we remember it locally so the next entry skips Step 0 and lands
 * on "Your Personalized Top Risks". Keyed by the logged-in user's email so
 * that multiple accounts on the same device don't inherit each other's
 * completion state.
 *
 * This is intentionally client-only — no server sync. If the user reinstalls
 * or clears app data they'll see Step 0 again on first run; that's fine.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getEmail } from './WebSyncService';

const PREFIX = 'topRisks:completed:';

export async function isTopRisksCompleted(): Promise<boolean> {
  const email = await getEmail();
  if (!email) return false;
  const v = await AsyncStorage.getItem(PREFIX + email);
  return v === '1';
}

export async function markTopRisksCompleted(): Promise<void> {
  const email = await getEmail();
  if (!email) return;
  try {
    await AsyncStorage.setItem(PREFIX + email, '1');
  } catch {
    // Non-fatal: worst case the user re-sees Step 0 next entry.
  }
}
