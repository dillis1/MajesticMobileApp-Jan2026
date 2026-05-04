import { Platform } from 'react-native';
import { getToken } from './WebSyncService';

const APP_VERSION: string = require('../../package.json').version;
const BASE_URL = 'https://majesticalpha.replit.app';

export async function submitSuggestion(message: string): Promise<void> {
  const token = await getToken();
  const res = await fetch(`${BASE_URL}/api/mobile/feature-suggestion`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      message,
      appVersion: APP_VERSION,
      platform: Platform.OS,
    }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Submission failed (${res.status})`);
  }
}
