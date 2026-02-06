/**
 * Data Hydration Screen
 * Waits for HealthKit to sync Apple Watch data
 * Checks for watch-quality data at 10s, 15s, and 30s intervals
 * Part of onboarding flow - rendered over star background
 */

import React, { useEffect, useRef } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import HealthKitService from '../services/HealthKitBridge';

const DataHydrationScreen: React.FC<{
  onDataReady: () => void;
  onTimeout: () => void;
}> = ({ onDataReady, onTimeout }) => {
  const mountedRef = useRef(true);
  const timerIdsRef = useRef<NodeJS.Timeout[]>([]);
  
  useEffect(() => {
    // Check data at 10s, 15s, 30s
    const checkTimes = [10000, 15000, 30000];
    
    checkTimes.forEach((delay, index) => {
      const timerId = setTimeout(async () => {
        // Guard: Don't execute if component unmounted
        if (!mountedRef.current) return;
        
        const hasData = await checkDataHydrated();
        
        if (!mountedRef.current) return; // Check again after async
        
        if (hasData) {
          onDataReady();
        } else if (index === checkTimes.length - 1) {
          // Last check (30s) - timeout
          onTimeout();
        }
      }, delay);
      
      timerIdsRef.current.push(timerId);
    });
    
    // Cleanup
    return () => {
      mountedRef.current = false;
      timerIdsRef.current.forEach(id => clearTimeout(id));
    };
  }, [onDataReady, onTimeout]);
  
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#0A84FF" />
      <Text style={styles.title}>Setting Up Majestic...</Text>
    </View>
  );
};

/**
 * Check if HealthKit has hydrated with WATCH-QUALITY data
 * 
 * CRITICAL: Must check for watch-specific metrics, not just iPhone data
 * - Steps alone = iPhone (not sufficient)
 * - Sleep without stages = iPhone (not sufficient)
 * - Need HRV or sleep stages (watch-only)
 */
const checkDataHydrated = async (): Promise<boolean> => {
  try {
    // Fetch watch-quality metrics
    const [sleepData, heartRate, hrvData] = await Promise.allSettled([
      HealthKitService.getDetailedSleepData(),
      HealthKitService.getHeartRate(),
      HealthKitService.getHeartRateVariability(),
    ]);
    
    // Check for WATCH-QUALITY sleep (has stages, not just time in bed)
    const hasWatchSleep = 
      sleepData.status === 'fulfilled' && 
      sleepData.value?.timeInBed > 0 &&
      // Must have sleep stages (watch-only feature)
      (sleepData.value.deepSleep > 0 || 
       sleepData.value.remSleep > 0 || 
       sleepData.value.coreSleep > 0);
    
    // Check for heart rate data
    const hasHR = heartRate.status === 'fulfilled' && 
                  heartRate.value > 0;
    
    // Check for HRV (watch-only metric)
    const hasHRV = hrvData.status === 'fulfilled' &&
                   hrvData.value > 0;
    
    // Require AT LEAST heart rate + one watch-quality metric
    // This ensures we have real Apple Watch data, not just iPhone
    const hasWatchData = hasHR && (hasWatchSleep || hasHRV);
    
    console.log('[DataHydration] Check:', {
      hasWatchSleep,
      hasHR,
      hasHRV,
      result: hasWatchData,
    });
    
    return hasWatchData;
  } catch (error) {
    console.error('[DataHydration] Check failed:', error);
    return false;
  }
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    color: '#FFF',
    marginTop: 20,
  },
});

export default DataHydrationScreen;
