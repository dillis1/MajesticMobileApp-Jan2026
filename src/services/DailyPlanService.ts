import { getToken, getWebSyncBaseUrl } from './WebSyncService';
import type {
  DailyPlanFetchResponse,
  DailyPlanGenerateResponse,
} from '../types/dailyPlan';

async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  return fetch(`${getWebSyncBaseUrl()}${path}`, { ...init, headers });
}

export async function fetchDailyPlan(): Promise<DailyPlanFetchResponse> {
  const res = await authedFetch('/api/dashboard/daily-plan');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Failed to load plan (${res.status})`);
  }
  return res.json();
}

export async function generateDailyPlan(): Promise<DailyPlanGenerateResponse> {
  const res = await authedFetch('/api/dashboard/daily-plan/generate', { method: 'POST' });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Failed to generate plan (${res.status})`);
  }
  return res.json();
}
