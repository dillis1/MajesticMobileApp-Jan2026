/**
 * HealthKit Debug Component
 * Add this to your app for easy HealthKit troubleshooting
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import HealthKitDebugHelper from '../utils/HealthKitDebugHelper';

interface HealthKitDebugProps {
  onClose?: () => void;
}

export const HealthKitDebug: React.FC<HealthKitDebugProps> = ({ onClose }) => {
  const runDiagnostics = () => {
    HealthKitDebugHelper.runDiagnostics();
  };

  const testMethods = () => {
    HealthKitDebugHelper.testHealthKitMethods();
  };

  const showStatus = () => {
    HealthKitDebugHelper.showPermissionStatus();
  };

  const checkHealthData = () => {
    HealthKitDebugHelper.checkHealthAppData();
  };

  const resetHealthKit = () => {
    HealthKitDebugHelper.resetHealthKit();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>HealthKit Debug</Text>
      
      <TouchableOpacity style={styles.button} onPress={runDiagnostics}>
        <Text style={styles.buttonText}>🔍 Run Diagnostics</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.button} onPress={showStatus}>
        <Text style={styles.buttonText}>📊 Show Status</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.button} onPress={testMethods}>
        <Text style={styles.buttonText}>🧪 Test Methods</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.button} onPress={checkHealthData}>
        <Text style={styles.buttonText}>📱 Check Health Data</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.button} onPress={resetHealthKit}>
        <Text style={styles.buttonText}>🔄 Reset HealthKit</Text>
      </TouchableOpacity>

      {onClose && (
        <TouchableOpacity style={styles.closeButton} onPress={onClose}>
          <Text style={styles.closeButtonText}>Close</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    margin: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 20,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginBottom: 12,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  closeButton: {
    backgroundColor: '#6B7280',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginTop: 10,
  },
  closeButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
});

export default HealthKitDebug;
