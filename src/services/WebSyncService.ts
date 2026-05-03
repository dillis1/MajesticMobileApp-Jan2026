/**
 * Web Sync Service
 *
 * Handles authentication with the Majestic web app and pushing
 * health signal summaries via POST /api/mobile/signals/sync.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { SleepScoreHistoryService, SleepScoreHistoryEntry } from './SleepScoreHistoryService';
import { ReadinessScoreHistoryService } from './ReadinessScoreHistoryService';
import { StressTimeSeriesHistoryService, getLocalDateString } from './StressTimeSeriesHistoryService';
import { SymptomRadarHistoryService } from './SymptomRadarHistoryService';
import { MajesticAgeHistoryService } from './MajesticAgeHistoryService';
import { planService } from './PlanService';
import { userProfileService } from './UserProfileService';
import HealthKitService from './HealthKitBridge';
import {
  loadPlanCache,
  aggregatePlanZoneData,
  aggregatePlanStepsData,
  aggregateHealthspanInputs,
} from './healthspanV1_2/HealthspanAggregator';
import { computePaceOfAging } from './healthspanV1_2/HealthspanServiceV1_2';
import type { Sex } from '../types/healthspanV1_2';

const APP_VERSION: string = require('../../package.json').version;

const TOKEN_KEY = '@majestic_web_token';
const EMAIL_KEY = '@majestic_web_email';
const LAST_SYNCED_KEY = '@majestic_web_last_synced';
const PLAN_SNAPSHOT_PREFIX = 'majestic_plan_snapshot_';

// Must be set before use (e.g. from env/config)
let BASE_URL = 'https://majesticalpha.replit.app';

export function setWebSyncBaseUrl(url: string) {
  BASE_URL = url.replace(/\/$/, '');
}

export function getWebSyncBaseUrl(): string {
  return BASE_URL;
}

// ============================================================================
// Auth
// ============================================================================

export interface WebUser {
  id: number;
  email: string;
  name: string;
  avatar_url?: string;
}

interface LoginResponse {
  success: boolean;
  token: string;
  user: WebUser;
}

export async function login(email: string, password: string): Promise<{ token: string; user: WebUser }> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (res.status === 401) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Invalid email or password');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Login failed (${res.status})`);
  }

  const data: LoginResponse = await res.json();
  await AsyncStorage.setItem(TOKEN_KEY, data.token);
  await AsyncStorage.setItem(EMAIL_KEY, data.user.email);
  return { token: data.token, user: data.user };
}

export async function loginWithGoogle(idToken: string): Promise<{ token: string; user: WebUser }> {
  const res = await fetch(`${BASE_URL}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: idToken }),
  });

  if (res.status === 409) throw new Error('This email is already linked to another Google account');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Google sign-in failed (${res.status})`);
  }

  const data: LoginResponse = await res.json();
  await AsyncStorage.setItem(TOKEN_KEY, data.token);
  await AsyncStorage.setItem(EMAIL_KEY, data.user.email);
  return { token: data.token, user: data.user };
}

export async function signup(
  email: string,
  password: string,
  username?: string,
): Promise<{ token: string; user: WebUser }> {
  const res = await fetch(`${BASE_URL}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, username }),
  });

  if (res.status === 409) throw new Error('Email already registered');
  if (res.status === 400) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Password must be at least 8 characters');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Signup failed (${res.status})`);
  }

  const data: LoginResponse = await res.json();
  await AsyncStorage.setItem(TOKEN_KEY, data.token);
  await AsyncStorage.setItem(EMAIL_KEY, data.user.email);
  return { token: data.token, user: data.user };
}

export async function getToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function getEmail(): Promise<string | null> {
  return AsyncStorage.getItem(EMAIL_KEY);
}

export async function getLastSyncedAt(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_SYNCED_KEY);
}

export async function clearAuth(): Promise<void> {
  await AsyncStorage.multiRemove([TOKEN_KEY, EMAIL_KEY]);
}

export async function signOut(): Promise<void> {
  await AsyncStorage.multiRemove([TOKEN_KEY, EMAIL_KEY, LAST_SYNCED_KEY]);
}

export async function validateToken(): Promise<WebUser | null> {
  const token = await getToken();
  if (!token) return null;

  try {
    const res = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      await clearAuth();
      return null;
    }
    if (!res.ok) return null;
    return (await res.json()).user as WebUser;
  } catch {
    return null;
  }
}

// ============================================================================
// Sync
// ============================================================================

export interface SyncResult {
  last_synced_at: string;
  points_written: number;
  points_skipped: number;
}

export async function syncSignals(): Promise<SyncResult> {
  const token = await getToken();
  if (!token) throw new Error('Not signed in');

  const since = await getLastSyncedAt();
  const sinceDate = since ? getLocalDateString(Date.parse(since)) : null;

  const signals = await gatherSignals(sinceDate);

  const syncId = generateUUID();
  const body = {
    synced_at: new Date().toISOString(),
    sync_id: syncId,
    ...(since ? { since } : {}),
    source: Platform.OS,
    app_version: APP_VERSION,
    signals,
  };

  const res = await fetch(`${BASE_URL}/api/mobile/signals/sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (res.status === 401) {
    await clearAuth();
    throw new Error('Session expired');
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: `Sync failed (${res.status})` }));
    throw new Error(errBody.error || `Sync failed (${res.status})`);
  }

  const result: SyncResult = await res.json();
  await AsyncStorage.setItem(LAST_SYNCED_KEY, result.last_synced_at);
  return result;
}

// ============================================================================
// Data Gathering
// ============================================================================

async function gatherSignals(sinceDate: string | null): Promise<Record<string, unknown>> {
  const signals: Record<string, unknown> = {};

  const [sleepData, readinessData, stressData, vo2maxData, radarData, planData, ageData] =
    await Promise.allSettled([
      gatherSleep(sinceDate),
      gatherReadiness(sinceDate),
      gatherStress(sinceDate),
      gatherVO2Max(sinceDate),
      gatherSymptomRadar(sinceDate),
      gatherPlan(),
      gatherMajesticAge(),
    ]);

  if (sleepData.status === 'fulfilled' && sleepData.value.length > 0) signals.sleep = sleepData.value;
  if (readinessData.status === 'fulfilled' && readinessData.value.length > 0) signals.readiness = readinessData.value;
  if (stressData.status === 'fulfilled' && stressData.value.length > 0) signals.stress = stressData.value;
  if (vo2maxData.status === 'fulfilled' && vo2maxData.value.length > 0) signals.vo2max = vo2maxData.value;
  if (radarData.status === 'fulfilled' && radarData.value.length > 0) signals.symptom_radar = radarData.value;
  if (planData.status === 'fulfilled' && planData.value.length > 0) signals.plan = planData.value;
  if (ageData.status === 'fulfilled' && ageData.value) signals.majestic_age = ageData.value;

  return signals;
}

async function gatherSleep(sinceDate: string | null) {
  const history = await SleepScoreHistoryService.getHistoryForRange(180);
  const filtered = sinceDate ? history.filter(h => h.date >= sinceDate) : history;

  return filtered.map((h: SleepScoreHistoryEntry) => {
    const entry: Record<string, unknown> = { date: h.date };
    if (h.score != null) entry.score = h.score;
    if (h.duration != null) entry.total_minutes = h.duration;
    if (h.core_min != null) entry.core_min = h.core_min;
    if (h.deep_min != null) entry.deep_min = h.deep_min;
    if (h.rem_min != null) entry.rem_min = h.rem_min;
    return entry;
  });
}

async function gatherReadiness(sinceDate: string | null) {
  const history = await ReadinessScoreHistoryService.getHistory();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 180);
  const cutoffStr = cutoff.toISOString().split('T')[0];

  return history
    .filter(h => h.date >= cutoffStr)
    .filter(h => !sinceDate || h.date >= sinceDate)
    .map(h => ({ date: h.date, score: h.score }));
}

async function gatherStress(sinceDate: string | null) {
  const allDates = await StressTimeSeriesHistoryService.getAvailableDates();
  const dates = sinceDate ? allDates.filter(d => d >= sinceDate) : allDates;

  const results: { date: string; score: number }[] = [];

  for (const dateStr of dates) {
    const windows = await StressTimeSeriesHistoryService.getWindowsForDate(dateStr);
    for (const w of windows) {
      if (w.stressScore !== null && w.stressScore >= 50) {
        results.push({ date: dateStr, score: w.stressScore });
      }
    }
  }

  return results;
}

async function gatherVO2Max(sinceDate: string | null) {
  const samples = await HealthKitService.getVO2MaxSamples(90);

  const byDate = new Map<string, { date: string; value: number; ts: number }>();

  for (const s of samples) {
    const val = typeof s.value === 'number' ? s.value : parseFloat(String(s.value));
    if (isNaN(val) || val < 10 || val > 80) continue;

    const date = getLocalDateString(Date.parse(s.startDate));
    if (sinceDate && date < sinceDate) continue;

    const ts = Date.parse(s.startDate);
    const existing = byDate.get(date);
    if (!existing || ts > existing.ts) {
      byDate.set(date, { date, value: val, ts });
    }
  }

  return Array.from(byDate.values()).map(({ date, value }) => ({ date, value }));
}

async function gatherSymptomRadar(sinceDate: string | null) {
  const history = await SymptomRadarHistoryService.getHistory();

  return history
    .filter(h => h.radarLevel === 'minor_signs' || h.radarLevel === 'major_signs')
    .filter(h => !sinceDate || h.date >= sinceDate)
    .map(h => {
      const statusMap: Record<string, string> = { minor_signs: 'minor_signs_detected', major_signs: 'major_signs_detected' };
      const entry: Record<string, unknown> = { date: h.date, status: statusMap[h.radarLevel] || h.radarLevel };
      if (h.radarScore != null) entry.radar_score = h.radarScore;
      return entry;
    });
}

async function buildPlanWeeks(
  zoneData: { thisWeekCompleted: { zone1: number; zones2to3: number; zones4to5: number; strength: number }; lastWeekCompleted: { zone1: number; zones2to3: number; zones4to5: number; strength: number } },
  stepsData: { stepsThisWeek: number; stepsLastWeek: number },
): Promise<Record<string, unknown>[]> {
  const thisWeekStart = getWeekStartStr(new Date());
  const lastWeekDate = new Date();
  lastWeekDate.setDate(lastWeekDate.getDate() - 7);
  const lastWeekStart = getWeekStartStr(lastWeekDate);

  const planState = await planService.loadPlan();
  const currentTargets = planState.weeklyTargets;
  await savePlanSnapshot(thisWeekStart, currentTargets);

  const thisSnapshot = await loadPlanSnapshot(thisWeekStart);
  const lastSnapshot = await loadPlanSnapshot(lastWeekStart);

  const buildWeek = (
    weekStart: string,
    completed: { zone1: number; zones2to3: number; zones4to5: number; strength: number },
    steps: number,
    snapshot: typeof currentTargets | null,
  ) => {
    const week: Record<string, unknown> = {
      week_start: weekStart,
      zone1: completed.zone1,
      zones2to3: completed.zones2to3,
      zones4to5: completed.zones4to5,
      strength: completed.strength,
      steps,
    };
    if (snapshot) {
      week.planned = {
        zone1: snapshot.zone1,
        zones2to3: snapshot.zones2to3,
        zones4to5: snapshot.zones4to5,
        strength: snapshot.strength,
        steps: snapshot.stepsPerWeek,
      };
    }
    return week;
  };

  // Plan data is cumulative weekly totals that change throughout the day.
  // Unlike historical signals (sleep, readiness), plan is always re-sent in
  // full on every sync so the server has the latest step/zone/strength counts.
  // The server upserts by (user_id, week_start) so duplicate writes are safe.
  return [
    buildWeek(thisWeekStart, zoneData.thisWeekCompleted, stepsData.stepsThisWeek, thisSnapshot),
    buildWeek(lastWeekStart, zoneData.lastWeekCompleted, stepsData.stepsLastWeek, lastSnapshot),
  ];
}

async function gatherPlan() {
  const age = await userProfileService.getChronologicalAge();
  if (age === null) {
    console.warn('[WebSync] Skipping plan: no chronological age');
    return [];
  }

  const cached = await loadPlanCache({ skipInvalidation: true });
  if (cached) {
    console.log('[WebSync] Using cached plan data');
    return buildPlanWeeks(cached.zoneData, cached.stepsData);
  }

  console.warn('[WebSync] No plan cache, falling back to HealthKit');

  const [zoneData, stepsData] = await Promise.all([
    aggregatePlanZoneData(age),
    aggregatePlanStepsData(),
  ]);

  const cm = zoneData.thisWeekCompleted;
  const lm = zoneData.lastWeekCompleted;
  const freshTotal =
    cm.zone1 + cm.zones2to3 + cm.zones4to5 + cm.strength +
    lm.zone1 + lm.zones2to3 + lm.zones4to5 + lm.strength +
    stepsData.stepsThisWeek + stepsData.stepsLastWeek;

  if (freshTotal === 0) {
    console.warn('[WebSync] HealthKit fallback returned all zeros, skipping plan sync');
    return [];
  }

  console.log('[WebSync] Using fresh HealthKit data');
  return buildPlanWeeks(zoneData, stepsData);
}

async function gatherMajesticAge(): Promise<Record<string, unknown> | null> {
  const age = await userProfileService.getChronologicalAge();
  const profile = await userProfileService.getProfile();
  const sex: Sex | null = profile?.sex === 'female' ? 'female' : profile?.sex === 'male' ? 'male' : null;

  if (age === null || sex === null) {
    console.warn('[WebSync] Skipping majestic_age: no age or sex');
    return null;
  }

  try {
    const aggregatorResult = await aggregateHealthspanInputs(age, sex);
    const paceResult = computePaceOfAging(aggregatorResult.inputs, aggregatorResult.basedOnDays);

    const points = await MajesticAgeHistoryService.getHistory();

    return {
      points: points.map(p => ({ date: p.date, age_years: p.age_years })),
      current_pace_of_aging: paceResult.pace,
    };
  } catch (error) {
    console.error('[WebSync] Error computing majestic_age:', error);
    return null;
  }
}

// ============================================================================
// Plan Snapshots
// ============================================================================

async function savePlanSnapshot(weekStart: string, targets: { zone1: number; zones2to3: number; zones4to5: number; strength: number; stepsPerWeek?: number }): Promise<void> {
  try {
    await AsyncStorage.setItem(`${PLAN_SNAPSHOT_PREFIX}${weekStart}`, JSON.stringify(targets));
  } catch (error) {
    console.error('[WebSync] Error saving plan snapshot:', error);
  }
}

async function loadPlanSnapshot(weekStart: string): Promise<{ zone1: number; zones2to3: number; zones4to5: number; strength: number; stepsPerWeek?: number } | null> {
  try {
    const stored = await AsyncStorage.getItem(`${PLAN_SNAPSHOT_PREFIX}${weekStart}`);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

// ============================================================================
// Utilities
// ============================================================================

function getWeekStartStr(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  d.setHours(0, 0, 0, 0);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
