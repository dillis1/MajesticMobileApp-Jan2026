/**
 * FinalizationService — Progressive Loading Plan Phase 1
 *
 * Stores sleep/readiness finalization metadata and computed payloads per date.
 * Key by date D (wake date). When no episode exists, store { hasData: false }.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const SLEEP_FINALIZATION_KEY = 'sleep_finalization_v1';

export const NO_DATA_SENTINEL = { hasData: false } as const;

export interface SleepFinalizationEntry {
  date: string; // YYYY-MM-DD
  episodeEnd: string | null; // ISO string, or null when noon fallback
  finalizeAt: string; // ISO string
  sleepSummary: Record<string, unknown> | typeof NO_DATA_SENTINEL;
  readinessResults: Record<string, unknown> | typeof NO_DATA_SENTINEL;
}

export type FinalizationStore = Record<string, SleepFinalizationEntry>;

/** Derive isFinalized at read time: now > finalizeAt */
export function isFinalized(finalizeAt: string): boolean {
  return new Date() > new Date(finalizeAt);
}

/** Get finalizeAt = episodeEnd + hours. episodeEnd in ms or ISO string. */
export function getFinalizeAt(
  episodeEnd: number | string | Date,
  hours: number
): string {
  const end = typeof episodeEnd === 'number' ? new Date(episodeEnd) : new Date(episodeEnd);
  const finalize = new Date(end.getTime() + hours * 60 * 60 * 1000);
  return finalize.toISOString();
}

/** Noon local for date D — used when no sleep episode ends on D. */
export function getNoonFinalizeAt(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  return d.toISOString();
}

/** Check if object is the no-data sentinel (works after JSON round-trip). */
export function isNoDataSentinel(obj: unknown): obj is typeof NO_DATA_SENTINEL {
  return obj !== null && typeof obj === 'object' && (obj as { hasData?: boolean }).hasData === false;
}

/** Start of local day (date + 1) — date is "final" once next calendar day has started */
export function isDateFinal(dateStr: string): boolean {
  const d = new Date(dateStr + 'T12:00:00');
  const nextDay = new Date(d);
  nextDay.setDate(nextDay.getDate() + 1);
  nextDay.setHours(0, 0, 0, 0);
  return new Date() >= nextDay;
}

export async function loadFinalizationStore(): Promise<FinalizationStore> {
  try {
    const raw = await AsyncStorage.getItem(SLEEP_FINALIZATION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export async function saveFinalizationStore(store: FinalizationStore): Promise<void> {
  try {
    await AsyncStorage.setItem(SLEEP_FINALIZATION_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export async function getFinalizationEntry(date: string): Promise<SleepFinalizationEntry | null> {
  const store = await loadFinalizationStore();
  return store[date] ?? null;
}

export async function setFinalizationEntry(entry: SleepFinalizationEntry): Promise<void> {
  const store = await loadFinalizationStore();
  store[entry.date] = entry;
  await saveFinalizationStore(store);
}
