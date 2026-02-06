/**
 * Permission Explanation Screen
 * Shows before requesting HealthKit permissions to explain what's needed and why
 * Part of onboarding flow - rendered over star background
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import HealthKitService from '../services/HealthKitBridge';
import { HEALTH_PERMISSIONS } from '../constants/healthConstants';

interface PermissionExplanationScreenProps {
  onPermissionsGranted: () => void;
  onPermissionsDenied: () => void;
}

const PermissionExplanationScreen: React.FC<PermissionExplanationScreenProps> = ({
  onPermissionsGranted,
  onPermissionsDenied,
}) => {
  const [isRequesting, setIsRequesting] = useState(false);
  
  console.log('🎯 PermissionExplanationScreen MOUNTED');
  
  /**
   * Request permissions and validate via functional test
   */
  const handleContinue = async () => {
    console.log('👆 Continue button pressed');
    setIsRequesting(true);
    
    try {
      // Request HealthKit permissions
      await HealthKitService.initialize(HEALTH_PERMISSIONS);
      
      // Wait for user to complete iOS permission dialog
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Validate permissions with functional data fetch
      const isValid = await validatePermissionsWithDataFetch();
      
      if (isValid) {
        onPermissionsGranted();
      } else {
        onPermissionsDenied();
      }
    } catch (error) {
      console.error('[Permissions] Request failed:', error);
      onPermissionsDenied();
    } finally {
      setIsRequesting(false);
    }
  };
  
  /**
   * Validate permissions by attempting to fetch data
   * iOS doesn't expose read permission status, so we test functionality
   */
  const validatePermissionsWithDataFetch = async (): Promise<boolean> => {
    try {
      // Test with promise-based methods only (getSleepSamples is callback-based)
      const testPromises = [
        HealthKitService.getSteps().catch(() => 0),
        HealthKitService.getHeartRate().catch(() => 0),
        HealthKitService.getHeartRateVariability().catch(() => 0),
      ];
      
      const results = await Promise.allSettled(testPromises);
      
      // Check if any fetch succeeded without error
      const hasAnySuccess = results.some(r => r.status === 'fulfilled');
      
      if (!hasAnySuccess) {
        console.log('[Permissions] All data fetches failed - permissions likely denied');
        return false;
      }
      
      console.log('[Permissions] Functional validation passed');
      return true;
    } catch (error) {
      console.error('[Permissions] Validation error:', error);
      return false;
    }
  };
  
  return (
    <View style={styles.container}>
      {/* Debug indicator */}
      <View style={styles.debugIndicator}>
        <Text style={styles.debugText}>PERMISSION SCREEN VISIBLE ✅</Text>
      </View>
      
      <Text style={styles.title}>Health Access Required</Text>
      <Text style={styles.body}>
        Majestic uses your Apple Watch data to compute recovery, 
        training load, sleep quality, and daily health insights.
        {'\n\n'}
        Health access is required to continue.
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
  debugIndicator: {
    position: 'absolute',
    top: 60,
    backgroundColor: 'rgba(0,255,0,0.8)',
    padding: 12,
    borderRadius: 8,
  },
  debugText: {
    color: '#000',
    fontWeight: 'bold',
    fontSize: 14,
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
