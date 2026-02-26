/**
 * Custom Analytics Service
 *
 * Lightweight analytics tracking with zero dependencies.
 * Tracks user sessions and tile interactions using fetch() API.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// ============================================================================
// Configuration
// ============================================================================

const SUPABASE_URL = 'https://mbsymgpfrxrwajnoguve.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ic3ltZ3Bmcnhyd2Fqbm9ndXZlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk3MDgyOTYsImV4cCI6MjA4NTI4NDI5Nn0.YuWYzu0f0Aa14i2zqoPGBJTjuKWQ4fRXW5F_luyJj0w';

const ANALYTICS_ENDPOINT = `${SUPABASE_URL}/rest/v1/analytics_events`;

// New key: clean UUID (no anon_ prefix). Migration from old key handled in getUserId().
const USER_ID_KEY = '@majestic_user_id';
const OLD_USER_ID_KEY = '@majestic_analytics_user_id';
const APP_VERSION: string = require('../../package.json').version;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ============================================================================
// Types
// ============================================================================

type EventType = 'session_start' | 'tile_click' | 'health_fetch_result' | 'health_fetch_raw' | 'sleep_duration_trace' | 'debug_flags_snapshot';

interface AnalyticsEvent {
  event: EventType;
  user_id: string;
  username?: string | null;
  session_id: string;
  timestamp: string;
  platform: 'ios' | 'android';
  app_version: string;

  // For tile_click events
  tile_name?: string;
  screen?: string;

  // For health_fetch_result events (diagnostic data)
  sleep_value?: number | null;
  hrv_value?: number | null;
  readiness_value?: number | null;
  training_load_value?: number | null;
  fitness_value?: number | null;
  stress_value?: number | null;
  physical_effort_value?: number | null;
  symptom_radar_value?: number | null;
  has_zero_values?: boolean;
  time_since_permission_grant_ms?: number;

  // For health_fetch_raw, sleep_duration_trace, and debug_flags_snapshot events
  payload?: Record<string, unknown>;
}

// ============================================================================
// Service
// ============================================================================

class AnalyticsService {
  private cachedUserId: string | null = null;
  private cachedUsername: string | null = null;
  private sessionId: string | null = null;

  // ============================================================================
  // Identity
  // ============================================================================

  /**
   * Returns the stable anonymous UUID.
   * Migration path: if old @majestic_analytics_user_id exists with anon_ prefix,
   * strips prefix, validates as UUID, migrates to new key.
   * Public so AnonymousUserService can share the same identity without duplication.
   */
  public async getUserId(): Promise<string> {
    if (this.cachedUserId) return this.cachedUserId;

    try {
      // Check new key first
      const stored = await AsyncStorage.getItem(USER_ID_KEY);
      if (stored && UUID_REGEX.test(stored)) {
        this.cachedUserId = stored;
        return stored;
      }

      // Migration: check old key
      const oldId = await AsyncStorage.getItem(OLD_USER_ID_KEY);
      if (oldId) {
        const stripped = oldId.startsWith('anon_') ? oldId.slice(5) : oldId;
        if (UUID_REGEX.test(stripped)) {
          await AsyncStorage.setItem(USER_ID_KEY, stripped);
          this.cachedUserId = stripped;
          return stripped;
        }
      }

      // Generate new clean UUID
      const newId = this.generateUUID();
      await AsyncStorage.setItem(USER_ID_KEY, newId);
      this.cachedUserId = newId;
      return newId;
    } catch (error) {
      console.warn('[Analytics] Failed to get user ID:', error);
      const fallbackId = this.generateUUID();
      this.cachedUserId = fallbackId;
      return fallbackId;
    }
  }

  /**
   * Returns the human-readable username from AsyncStorage.
   * Cached in memory after first read to avoid repeated bridge I/O on every event.
   * May return null on first session_start before AnonymousUserService has written it.
   */
  private async getUsername(): Promise<string | null> {
    if (this.cachedUsername !== null) return this.cachedUsername;
    try {
      this.cachedUsername = await AsyncStorage.getItem('@majestic_username');
      return this.cachedUsername;
    } catch {
      return null;
    }
  }

  /**
   * Per-launch session ID — resets when resetSession() is called.
   */
  private getSessionId(): string {
    if (!this.sessionId) {
      this.sessionId = `sess_${this.generateUUID()}`;
    }
    return this.sessionId;
  }

  // ============================================================================
  // UUID generation
  // ============================================================================

  private generateUUID(): string {
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
    const hex = (n: number) => Math.floor(n).toString(16).padStart(2, '0');
    const r = () => (Math.random() * 0x100000000) >>> 0;
    return `${hex(r())}${hex(r())}-${hex(r())}-4${hex((r() >>> 4) & 0x0fff)}-${hex((r() >>> 2) & 0x3fff | 0x8000)}-${hex(r())}${hex(r())}${hex(r())}`;
  }

  // ============================================================================
  // Transport
  // ============================================================================

  private async sendEvent(event: AnalyticsEvent): Promise<void> {
    try {
      console.log('[Analytics] Event:', JSON.stringify(event, null, 2));

      if (!ANALYTICS_ENDPOINT) return;

      const response = await fetch(ANALYTICS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'Prefer': 'return=minimal',
        },
        body: JSON.stringify(event),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn('[Analytics] Failed to send event:', response.status, errorText);
      }
    } catch (error) {
      console.warn('[Analytics] Error sending event:', error);
    }
  }

  /**
   * Fire-and-forget RPC to recompute daily_habit_ratio for this user.
   * Called after every tile_click. Never throws.
   */
  private fireHabitRatioRpc(userId: string): void {
    fetch(`${SUPABASE_URL}/rest/v1/rpc/update_daily_habit_ratio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ p_user_id: userId }),
    }).catch(() => {});
  }

  // ============================================================================
  // Public tracking API
  // ============================================================================

  public async trackSessionStart(): Promise<void> {
    try {
      const [userId, username] = await Promise.all([this.getUserId(), this.getUsername()]);

      await this.sendEvent({
        event: 'session_start',
        user_id: userId,
        username,
        session_id: this.getSessionId(),
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
      });
    } catch (error) {
      console.warn('[Analytics] Failed to track session start:', error);
    }
  }

  public async trackTileClick(tileName: string, screen: string = 'HealthMetrics'): Promise<void> {
    try {
      const [userId, username] = await Promise.all([this.getUserId(), this.getUsername()]);

      await this.sendEvent({
        event: 'tile_click',
        user_id: userId,
        username,
        session_id: this.getSessionId(),
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
        tile_name: tileName,
        screen,
      });

      // Fire-and-forget: recompute daily_habit_ratio from analytics_events
      this.fireHabitRatioRpc(userId);
    } catch (error) {
      console.warn('[Analytics] Failed to track tile click:', error);
    }
  }

  public async trackHealthFetchResult(values: {
    sleep: number | null;
    hrv: number | null;
    readiness: number | null;
    trainingLoad: number | null;
    fitness: number | null;
    stress: number | null;
    physicalEffort: number | null;
    symptomRadar: number | null;
    timeSincePermissionGrant?: number;
  }): Promise<void> {
    try {
      const [userId, username] = await Promise.all([this.getUserId(), this.getUsername()]);

      const hasZeroValues =
        values.sleep === 0 ||
        values.fitness === 0 ||
        values.stress === 0 ||
        values.physicalEffort === 0 ||
        values.symptomRadar === 0;

      await this.sendEvent({
        event: 'health_fetch_result',
        user_id: userId,
        username,
        session_id: this.getSessionId(),
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
        sleep_value: values.sleep,
        hrv_value: values.hrv,
        readiness_value: values.readiness,
        training_load_value: values.trainingLoad,
        fitness_value: values.fitness,
        stress_value: values.stress,
        physical_effort_value: values.physicalEffort,
        symptom_radar_value: values.symptomRadar,
        has_zero_values: hasZeroValues,
        time_since_permission_grant_ms: values.timeSincePermissionGrant,
      });
    } catch (error) {
      console.warn('[Analytics] Failed to track health fetch result:', error);
    }
  }

  public async trackHealthKitRaw(rawData: {
    sleepMinutes?: number;
    heartRateBpm?: number;
    hrvMs?: number;
    vo2MaxSamples?: number;
    workoutCount?: number;
    stepsCount?: number;
    activeEnergyKcal?: number;
    hasError?: boolean;
    errorMessage?: string;
  }): Promise<void> {
    try {
      const [userId, username] = await Promise.all([this.getUserId(), this.getUsername()]);

      await this.sendEvent({
        event: 'health_fetch_raw',
        user_id: userId,
        username,
        session_id: this.getSessionId(),
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
        payload: rawData as Record<string, unknown>,
      });
    } catch (error) {
      console.warn('[Analytics] Failed to track raw HealthKit data:', error);
    }
  }

  public async trackSleepDurationTrace(payload: {
    naiveTotalHours: number;
    unionTotalHours: number;
    windowSpanHours: number;
    sampleCount: number;
    asleepSleep: number;
    coreSleep: number;
    deepSleep: number;
    remSleep: number;
    hasAsleepSamples: boolean;
    hasStageSamples: boolean;
    stageSourceBreakdown: Record<string, { count: number; durationH: number }>;
  }): Promise<void> {
    try {
      const [userId, username] = await Promise.all([this.getUserId(), this.getUsername()]);

      await this.sendEvent({
        event: 'sleep_duration_trace',
        user_id: userId,
        username,
        session_id: this.getSessionId(),
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
        payload: payload as unknown as Record<string, unknown>,
      });
    } catch (error) {
      console.warn('[Analytics] Failed to track sleep duration trace:', error);
    }
  }

  public async trackDebugFlagsSnapshot(flags: Record<string, boolean>): Promise<void> {
    try {
      const [userId, username] = await Promise.all([this.getUserId(), this.getUsername()]);

      await this.sendEvent({
        event: 'debug_flags_snapshot',
        user_id: userId,
        username,
        session_id: this.getSessionId(),
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
        payload: { flags, source: 'network' },
      });
    } catch (error) {
      console.warn('[Analytics] Failed to track debug flags snapshot:', error);
    }
  }

  public resetSession(): void {
    this.sessionId = null;
  }
}

export default new AnalyticsService();
