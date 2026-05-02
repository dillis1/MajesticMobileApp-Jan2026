import AsyncStorage from '@react-native-async-storage/async-storage';
import { getEmail } from './WebSyncService';

const PREFIX = 'symptoms:signaled:';

export async function isSymptomsSignaled(): Promise<boolean> {
  const email = await getEmail();
  if (!email) return false;
  const v = await AsyncStorage.getItem(PREFIX + email);
  return v === '1';
}

export async function markSymptomsSignaled(): Promise<void> {
  const email = await getEmail();
  if (!email) return;
  try {
    await AsyncStorage.setItem(PREFIX + email, '1');
  } catch {
    // Non-fatal: worst case the user re-sees todo state next entry.
  }
}
