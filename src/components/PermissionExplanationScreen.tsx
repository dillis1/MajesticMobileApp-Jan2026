/**
 * Permission Explanation Screen
 * Shows before requesting HealthKit permissions to explain what's needed and why
 * Part of onboarding flow - rendered over star background
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import HealthKitService from '../services/HealthKitBridge';
import { registerPlanObserversIfNeeded } from '../services/PlanRefreshBridge';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';
import notifee from '@notifee/react-native';

interface PermissionExplanationScreenProps {
  onPermissionsGranted: () => void;
}

const PermissionExplanationScreen: React.FC<PermissionExplanationScreenProps> = ({
  onPermissionsGranted,
}) => {
  const [isRequesting, setIsRequesting] = useState(false);
  
  console.log('🎯 PermissionExplanationScreen MOUNTED - VERSION 3.1.1');
  console.log('🔧 Architecture B: No validation, always proceed after permission request');
  
  /**
   * Request permissions - no validation due to iOS HealthKit READ permission opacity
   */
  const handleContinue = async () => {
    console.log('👆 Continue button pressed');
    setIsRequesting(true);
    
    try {
      // Request HealthKit permissions
      console.log('[Permissions v3.1.1] Requesting HealthKit permissions...');
      await HealthKitService.initialize(HEALTH_PERMISSIONS);

      // Request notification permissions — awaited sequentially after HealthKit dialog dismissed
      try {
        await notifee.requestPermission();
      } catch {
        // ignore — service guards with getNotificationSettings() before scheduling
      }

      // Wait for user to complete iOS permission dialogs
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Plan observers: register after single permission ask (no second dialog)
      registerPlanObserversIfNeeded();
      // Always proceed - cannot reliably validate READ permissions
      console.log('[Permissions v3.1.1] Permission request completed, proceeding to hydration');
      onPermissionsGranted();
    } catch (error) {
      console.error('[Permissions] Request failed:', error);
      registerPlanObserversIfNeeded();
      // Even on error, proceed (iOS may return error for privacy reasons)
      onPermissionsGranted();
    } finally {
      setIsRequesting(false);
    }
  };
  
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Health Access Required</Text>
      <Text style={styles.body}>
        Majestic requires health permissions to continue. These permissions 
        allow Majestic to calculate your health scores and insights.
      </Text>
      
      <TouchableOpacity 
        style={[styles.button, isRequesting && styles.buttonDisabled]}
        onPress={handleContinue}
        disabled={isRequesting}
      >
        {isRequesting ? (
          <ActivityIndicator color="#FFF" />
        ) : (
          <Text style={styles.buttonText}>Continue</Text>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFF',
    textAlign: 'center',
    marginBottom: 16,
  },
  body: {
    fontSize: 17,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  button: {
    backgroundColor: '#0A84FF',
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 14,
    minWidth: 200,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '600',
  },
});

export default PermissionExplanationScreen;
