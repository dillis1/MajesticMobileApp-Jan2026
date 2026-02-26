/**
 * Sleep Trace Reporter
 *
 * Async module that receives a SleepTracePayload computed synchronously by
 * SleepEfficiencyCalculator and handles all async side-effects:
 *   1. Rate-limits to once per calendar day (AsyncStorage)
 *   2. console.log for local debugging
 *   3. Fires the sleep_duration_trace analytics event (fire-and-forget)
 *
 * Lives here (not in SleepEfficiencyCalculator) to keep the calculator purely
 * synchronous and testable without mocking async dependencies.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import AnalyticsService from './AnalyticsService';
import { SleepTracePayload } from '../utils/SleepEfficiencyCalculator';

const LAST_SENT_KEY = '@majestic_sleep_trace_last_sent_at';

export const SleepTraceReporter = {
  /**
   * If payload is non-null and we haven't sent a trace today, emit a console log
   * and fire the analytics event.
   *
   * Rate limit is per calendar day (local device time) to avoid flooding
   * when the sleep calculation runs multiple times per session.
   *
   * Never throws.
   */
  async reportIfNeeded(payload: SleepTracePayload | null): Promise<void> {
    if (!payload) return;

    try {
      const today = new Date().toISOString().slice(0, 10);
      const lastSent = await AsyncStorage.getItem(LAST_SENT_KEY).catch(() => null);
      if (lastSent === today) return;

      console.log('[SLEEP_DURATION_TRACE] stage totals', payload);
      AnalyticsService.trackSleepDurationTrace(payload).catch(() => {});
      AsyncStorage.setItem(LAST_SENT_KEY, today).catch(() => {});
    } catch {
      // best-effort — never crash the caller
    }
  },
};
