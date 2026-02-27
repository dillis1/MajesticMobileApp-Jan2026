/**
 * ActivityNotificationService
 *
 * State-based daily nudges combining Physical Effort pace and Plan progress.
 * 3 slots: Morning (8–10), Midday (12–14), Evening (17–20).
 * Prefs and send-tracking are loaded internally — caller only passes live data.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AuthorizationStatus, TriggerType } from '@notifee/react-native';
import type { TimestampTrigger } from '@notifee/react-native';
import { WorkoutDataFetcher } from './WorkoutDataFetcher';
import type { PhysicalEffortPace } from '../types/physicalEffort';

// ─── Storage keys ────────────────────────────────────────────────────────────

const PREFS_KEY = '@activity_notification_prefs';
const SENDS_KEY = '@activity_notification_sends';

// ─── Types ───────────────────────────────────────────────────────────────────

type NotificationPrefs = {
  masterOn: boolean;
  morningOn: boolean;
  middayOn: boolean;
  eveningOn: boolean;
};

type NotificationSendRecord = {
  date: string;            // YYYY-MM-DD local
  morningSent: boolean;
  middaySent: boolean;
  eveningSent: boolean;
  lastEvaluatedAt: number; // epoch ms — per-window cooldown
};

type SlotKey = 'morning' | 'midday' | 'evening';

type Slot = {
  key: SlotKey;
  startHour: number;
  startMin: number;
  endHour: number;
  endMin: number;
  prefKey: keyof NotificationPrefs;
  sentKey: keyof NotificationSendRecord;
};

// ─── Constants ───────────────────────────────────────────────────────────────

const SLOTS: Slot[] = [
  { key: 'morning', startHour: 8, startMin: 0, endHour: 10, endMin: 0, prefKey: 'morningOn', sentKey: 'morningSent' },
  { key: 'midday',  startHour: 12, startMin: 0, endHour: 14, endMin: 0, prefKey: 'middayOn', sentKey: 'middaySent' },
  { key: 'evening', startHour: 17, startMin: 0, endHour: 20, endMin: 0, prefKey: 'eveningOn', sentKey: 'eveningSent' },
];

const MET_TABLE: Record<string, number> = {
  walking: 5, running: 10, cycling: 8, strength: 6,
  hiking: 5, swimming: 8, rowing: 8, elliptical: 7,
};
const DEFAULT_CAL_PER_MIN = 5;
const TARGET_PCT = 95;
const COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes

// ─── Helpers ─────────────────────────────────────────────────────────────────

function localDateStr(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function isInsideWindow(slot: Slot, nowMin: number): boolean {
  const start = slot.startHour * 60 + slot.startMin;
  const end = slot.endHour * 60 + slot.endMin;
  return nowMin >= start && nowMin < end;
}

function isInsideAnyWindow(nowMin: number): boolean {
  return SLOTS.some(s => isInsideWindow(s, nowMin));
}

async function loadPrefs(): Promise<NotificationPrefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    if (raw) return JSON.parse(raw) as NotificationPrefs;
  } catch {}
  return { masterOn: false, morningOn: true, middayOn: true, eveningOn: true };
}

async function loadSendRecord(): Promise<NotificationSendRecord> {
  const today = localDateStr();
  try {
    const raw = await AsyncStorage.getItem(SENDS_KEY);
    if (raw) {
      const rec = JSON.parse(raw) as NotificationSendRecord;
      if (rec.date === today) return rec;
    }
  } catch {}
  return { date: today, morningSent: false, middaySent: false, eveningSent: false, lastEvaluatedAt: 0 };
}

async function saveSendRecord(rec: NotificationSendRecord): Promise<void> {
  try {
    await AsyncStorage.setItem(SENDS_KEY, JSON.stringify(rec));
  } catch {}
}

function computeDelaySeconds(slot: Slot): number {
  const end = new Date();
  end.setHours(slot.endHour, slot.endMin, 0, 0);
  const latest = end.getTime() - 60_000;                       // windowEnd - 1 min
  const candidate = Date.now() + Math.random() * 10 * 60_000; // now + 0–10 min
  const fireMs = Math.min(candidate, latest);
  return Math.max(10, Math.floor((fireMs - Date.now()) / 1000));
}

async function getDominantActivity(): Promise<string> {
  const now = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  try {
    const fetchPromise = WorkoutDataFetcher.fetchWorkouts(sevenDaysAgo, now);
    const timeoutPromise = new Promise<null>(resolve => setTimeout(() => resolve(null), 2000));
    const result = await Promise.race([fetchPromise, timeoutPromise]);

    if (result && result.length > 0) {
      const counts: Record<string, number> = {};
      const durations: Record<string, number> = {};
      for (const w of result) {
        const t = (w.type as string) ?? 'walking';
        counts[t] = (counts[t] ?? 0) + 1;
        durations[t] = (durations[t] ?? 0) + w.duration;
      }
      const top = Object.keys(counts).sort((a, b) =>
        counts[b] !== counts[a] ? counts[b] - counts[a] : durations[b] - durations[a]
      )[0];
      if (top) return top;
    }
  } catch {
    // fallback — keep walking
  }
  return 'walking';
}

function buildMessage(
  slot: SlotKey,
  pace: PhysicalEffortPace,
  minutesNeeded: number,
  activity: string,
  remainingPlanMin: number | null,
): string {
  const raw = pace.timeNormalizedPct;
  const X = Number.isFinite(raw) ? Math.round(raw) : 0;
  const N = minutesNeeded;
  const activityLower = (activity ?? 'walking').toLowerCase();
  const R =
    remainingPlanMin != null && remainingPlanMin > 0
      ? Math.max(1, Math.min(180, Math.round(remainingPlanMin)))
      : null;
  const rContext = R != null && R >= 5 && R <= 25 ? ` You still have ~${R} minutes planned today.` : '';

  if (slot === 'morning') {
    if (X >= 75) return `You're already at ${X}% of your usual pace. A few minutes of movement this morning will keep your day on track.`;
    if (X >= 40) return `A short walk this morning is an easy way to get your momentum going.`;
    return `Good morning. Even a few minutes of movement makes a difference today.`;
  }

  if (slot === 'midday') {
    if (R != null) return `You're at ${X}% of your usual pace. ${N} minutes of ${activityLower} will move you toward today's plan.${rContext}`;
    return `You're at ${X}% of your usual pace. ${N} minutes of ${activityLower} would put you back on track.`;
  }

  // evening — 5 branches, evaluated in order
  if (R != null && R <= 15) {
    return `You're close to today's plan. Just ~${R} more minutes will finish strong.`;
  }
  if (X >= 75 && R != null) {
    return `You're close to your usual pace. ${N} minutes of ${activityLower} will help.${rContext}`;
  }
  if (X >= 75) {
    return `You're close to your usual pace. Just ${N} more minutes of ${activityLower} will finish strong.`;
  }
  if (R != null) {
    return `You're at ${X}% of your usual pace. ${N} minutes of ${activityLower} now will finish the day strong.${rContext}`;
  }
  return `You're at ${X}% of your usual pace. ${N} minutes of ${activityLower} before bed would finish strong.`;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export const ActivityNotificationService = {
  async evaluateAndSchedule(
    pace: PhysicalEffortPace,
    todayCalories: number,
    remainingPlanMin: number | null,
  ): Promise<void> {
    // Fast exit — no async work outside windows
    const nowMin = nowMinutes();
    if (!isInsideAnyWindow(nowMin)) return;

    // Load prefs and send record internally
    const [prefs, sendRecord] = await Promise.all([loadPrefs(), loadSendRecord()]);

    // Master toggle off — nothing to do
    if (!prefs.masterOn) return;

    // Cooldown — prevent re-evaluation within 10 min of last check
    if (Date.now() - sendRecord.lastEvaluatedAt < COOLDOWN_MS) return;
    sendRecord.lastEvaluatedAt = Date.now();

    // Permission check — exit without marking sent
    const settings = await notifee.getNotificationSettings();
    if (settings.authorizationStatus !== AuthorizationStatus.AUTHORIZED) {
      await saveSendRecord(sendRecord);
      return;
    }

    // Trigger conditions common to all slots
    if (pace.timeNormalizedPct >= 90) {
      await saveSendRecord(sendRecord);
      return;
    }
    if (todayCalories < 50) {
      await saveSendRecord(sendRecord);
      return;
    }

    // Dominant activity (only fetch if inside a window — already confirmed above)
    const dominantActivity = await getDominantActivity();

    // Minutes needed to reach 95% pace
    if (pace.timeNormalizedPct <= 0) {
      await saveSendRecord(sendRecord);
      return;
    }
    const neededCal = Math.max(0, todayCalories * (TARGET_PCT / pace.timeNormalizedPct - 1));
    const calPerMin = MET_TABLE[dominantActivity] ?? DEFAULT_CAL_PER_MIN;
    let minutesNeeded = Math.round(neededCal / calPerMin);
    minutesNeeded = Math.max(5, Math.min(25, minutesNeeded));

    let updated = false;

    for (const slot of SLOTS) {
      if (!isInsideWindow(slot, nowMin)) continue;
      if (!prefs[slot.prefKey]) continue;
      if (sendRecord[slot.sentKey] as boolean) continue;

      // neededCal === 0 means already at/above target — skip this slot
      if (neededCal === 0) continue;

      const body = buildMessage(slot.key, pace, minutesNeeded, dominantActivity, remainingPlanMin);
      const delaySeconds = computeDelaySeconds(slot);

      try {
        const trigger: TimestampTrigger = {
          type: TriggerType.TIMESTAMP,
          timestamp: Date.now() + delaySeconds * 1000,
        };
        await notifee.createTriggerNotification(
          {
            title: 'Majestic',
            body,
            ios: { sound: 'default' },
          },
          trigger,
        );
        if (slot.sentKey === 'morningSent') sendRecord.morningSent = true;
        else if (slot.sentKey === 'middaySent') sendRecord.middaySent = true;
        else if (slot.sentKey === 'eveningSent') sendRecord.eveningSent = true;
        updated = true;
        console.log(`[ActivityNotifications] Scheduled ${slot.key} in ${delaySeconds}s: ${body}`);
      } catch (err) {
        console.warn(`[ActivityNotifications] Failed to schedule ${slot.key}:`, err);
      }
    }

    if (updated || sendRecord.lastEvaluatedAt > 0) {
      await saveSendRecord(sendRecord);
    }
  },

  async savePrefs(prefs: NotificationPrefs): Promise<void> {
    try {
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {}
  },

  async loadPrefs(): Promise<NotificationPrefs> {
    return loadPrefs();
  },
};

export type { NotificationPrefs };
