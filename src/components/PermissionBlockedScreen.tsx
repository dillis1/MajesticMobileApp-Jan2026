/**
 * Permission Blocked Screen
 * Shown when user denies HealthKit permissions
 * Part of onboarding flow - rendered over star background
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking } from 'react-native';

const PermissionBlockedScreen: React.FC<{
  onRetry: () => void;
}> = ({ onRetry }) => {
  const openAppSettings = () => {
    // Opens iOS Settings app to this app's permissions page
    Linking.openSettings();
  };
  
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Health Access Required</Text>
      <Text style={styles.body}>
        Majestic requires access to your Health data to compute recovery, 
        sleep quality, stress, and training insights.
        {'\n\n'}
        Please enable Health permissions in Settings to continue.
      </Text>
      
      <Text style={styles.instructions}>
        Settings → Majestic → Health → Enable All
      </Text>
      
      <TouchableOpacity style={styles.button} onPress={openAppSettings}>
        <Text style={styles.buttonText}>Open Settings</Text>
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
        <Text style={styles.retryText}>I've Enabled Permissions</Text>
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
    marginBottom: 12,
  },
  instructions: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    marginBottom: 32,
    fontFamily: 'Menlo',
  },
  button: {
    backgroundColor: '#0A84FF',
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: 14,
    marginBottom: 16,
  },
  buttonText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '600',
  },
  retryButton: {
    paddingVertical: 12,
  },
  retryText: {
    color: '#0A84FF',
    fontSize: 17,
    fontWeight: '600',
  },
});

export default PermissionBlockedScreen;
