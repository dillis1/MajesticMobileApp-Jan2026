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

// Supabase configuration
const SUPABASE_URL = 'https://mbsymgpfrxrwajnoguve.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ic3ltZ3Bmcnhyd2Fqbm9ndXZlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk3MDgyOTYsImV4cCI6MjA4NTI4NDI5Nn0.YuWYzu0f0Aa14i2zqoPGBJTjuKWQ4fRXW5F_luyJj0w';

// Endpoint
const ANALYTICS_ENDPOINT = `${SUPABASE_URL}/rest/v1/analytics_events`;

const USER_ID_KEY = '@majestic_analytics_user_id';
const APP_VERSION = require('../../package.json').version;

// ============================================================================
// Types
// ============================================================================

type EventType = 'session_start' | 'tile_click' | 'health_fetch_result' | 'health_fetch_raw';

interface AnalyticsEvent {
  event: EventType;  // Changed from event_type to match Supabase DB column
  user_id: string;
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
  
  // For health_fetch_raw events (raw HealthKit data before calculation)
  payload?: {
    sleepMinutes?: number;
    heartRateBpm?: number;
    hrvMs?: number;
    vo2MaxSamples?: number;
    workoutCount?: number;
    stepsCount?: number;
    activeEnergyKcal?: number;
    hasError?: boolean;
    errorMessage?: string;
  };
}

// ============================================================================
// Service
// ============================================================================

class AnalyticsService {
  private userId: string | null = null;
  private sessionId: string | null = null;

  /**
   * Generate a random ID (UUID-like)
   */
  private generateId(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Get or create persistent anonymous user ID
   */
  private async getUserId(): Promise<string> {
    if (this.userId) return this.userId;

    try {
      let userId = await AsyncStorage.getItem(USER_ID_KEY);
      if (!userId) {
        userId = `anon_${this.generateId()}`;
        await AsyncStorage.setItem(USER_ID_KEY, userId);
      }
      this.userId = userId;
      return userId;
    } catch (error) {
      console.warn('[Analytics] Failed to get user ID:', error);
      // Fallback: use non-persistent ID
      const fallbackId = `anon_${this.generateId()}`;
      this.userId = fallbackId;
      return fallbackId;
    }
  }

  /**
   * Get or create session ID (per app launch)
   */
  private getSessionId(): string {
    if (!this.sessionId) {
      this.sessionId = `sess_${this.generateId()}`;
    }
    return this.sessionId;
  }

  /**
   * Send event to backend or log to console
   */
  private async sendEvent(event: AnalyticsEvent): Promise<void> {
    try {
      // Always log to console for debugging
      console.log('[Analytics] Event:', JSON.stringify(event, null, 2));
      
      if (!ANALYTICS_ENDPOINT) {
        // Testing mode: console only
        return;
      }

      // Send to Supabase
      const response = await fetch(ANALYTICS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'Prefer': 'return=minimal',  // Don't return inserted row (faster)
        },
        body: JSON.stringify(event),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn('[Analytics] Failed to send event:', response.status, errorText);
      }
    } catch (error) {
      // Silent failure - never crash the app
      console.warn('[Analytics] Error sending event:', error);
    }
  }

  /**
   * Track app session start
   */
  public async trackSessionStart(): Promise<void> {
    try {
      const userId = await this.getUserId();
      const sessionId = this.getSessionId();

      const event: AnalyticsEvent = {
        event: 'session_start',  // Changed from event_type
        user_id: userId,
        session_id: sessionId,
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
      };

      await this.sendEvent(event);
    } catch (error) {
      console.warn('[Analytics] Failed to track session start:', error);
    }
  }

  /**
   * Track tile click
   */
  public async trackTileClick(tileName: string, screen: string = 'HealthMetrics'): Promise<void> {
    try {
      const userId = await this.getUserId();
      const sessionId = this.getSessionId();

      const event: AnalyticsEvent = {
        event: 'tile_click',  // Changed from event_type
        user_id: userId,
        session_id: sessionId,
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
        tile_name: tileName,
        screen,
      };

      await this.sendEvent(event);
    } catch (error) {
      console.warn('[Analytics] Failed to track tile click:', error);
    }
  }

  /**
   * Track health data fetch result (for diagnosing 0-value issues)
   */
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
      const userId = await this.getUserId();
      const sessionId = this.getSessionId();
      
      const hasZeroValues = 
        values.sleep === 0 ||
        values.fitness === 0 ||
        values.stress === 0 ||
        values.physicalEffort === 0 ||
        values.symptomRadar === 0;

      const event: AnalyticsEvent = {
        event: 'health_fetch_result',
        user_id: userId,
        session_id: sessionId,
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
      };

      await this.sendEvent(event);
    } catch (error) {
      console.warn('[Analytics] Failed to track health fetch result:', error);
    }
  }

  /**
   * Track raw HealthKit data (before calculation) for debugging
   */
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
      const userId = await this.getUserId();
      const sessionId = this.getSessionId();

      const event: AnalyticsEvent = {
        event: 'health_fetch_raw',
        user_id: userId,
        session_id: sessionId,
        timestamp: new Date().toISOString(),
        platform: Platform.OS as 'ios' | 'android',
        app_version: APP_VERSION,
        payload: rawData,
      };

      await this.sendEvent(event);
    } catch (error) {
      console.warn('[Analytics] Failed to track raw HealthKit data:', error);
    }
  }

  /**
   * Reset session (e.g., when app comes back from background after long time)
   */
  public resetSession(): void {
    this.sessionId = null;
  }
}

// Export singleton instance
export default new AnalyticsService();
