import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import HealthKitService from '../../services/HealthKitBridge';
import { HEALTH_COLORS } from '../../constants/healthConstants';

interface HealthKitDebugProps {
  onClose: () => void;
}

const HealthKitDebug: React.FC<HealthKitDebugProps> = ({ onClose }) => {
  const [logs, setLogs] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);

  const addLog = (message: string) => {
    setLogs(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  };

  const runDiagnostics = async () => {
    setIsRunning(true);
    setLogs([]);
    
    addLog('🔍 Starting HealthKit diagnostics...');
    
    try {
      // Test 1: Check if HealthKit module is available
      addLog('📱 Checking HealthKit module availability...');
      const isAvailable = await HealthKitService.isAvailable();
      addLog(`HealthKit available: ${isAvailable}`);
      
      // Test 2: Test connection
      addLog('🧪 Testing HealthKit connection...');
      const connectionTest = await HealthKitService.testHealthKitConnection();
      addLog(`Connection test: ${JSON.stringify(connectionTest)}`);
      
      // Test 3: Try to get permissions
      addLog('🔐 Testing permission request...');
      const permissions = {
        permissions: {
          read: ['StepCount', 'HeartRate'],
          write: [],
        },
      };
      
      const initResult = await HealthKitService.initialize(permissions);
      addLog(`Permission initialization: ${JSON.stringify(initResult)}`);
      
      // Test 4: Skip permission checks and test data fetch directly
      addLog('🧪 Testing data fetch directly (skipping permission checks)...');
      const permissionTest = await HealthKitService.testPermissionsWithDataFetch();
      addLog(`Direct data fetch test: ${JSON.stringify(permissionTest)}`);
      
      // Test 5: Check permissions (for debugging purposes)
      addLog('🔍 Checking authorization status (for debugging)...');
      const permissionCheck = await HealthKitService.checkPermissions();
      addLog(`Authorization status: ${JSON.stringify(permissionCheck)}`);
      
      // Test 6: Test permission structure (for debugging) - REMOVED due to TypeScript error
      addLog('🧪 Permission structure test removed due to TypeScript error');
      
      // Test 7: Always try comprehensive data type testing (skip permission checks)
      addLog('📊 Testing comprehensive data fetch (skipping permission checks)...');
      
      // Test all data types with broad ranges
      await HealthKitService.testAllDataTypes();
      
      addLog('📊 Testing individual data fetch...');
      
      const steps = await HealthKitService.getSteps();
      addLog(`Steps (7 days): ${steps}`);
      
      const heartRate = await HealthKitService.getHeartRate();
      addLog(`Heart Rate (7 days): ${heartRate}`);
      
      const calories = await HealthKitService.getActiveCalories();
      addLog(`Calories (7 days): ${calories}`);
      
      const distance = await HealthKitService.getDistance();
      addLog(`Distance (7 days): ${distance}`);
      
      addLog('✅ Diagnostics complete!');
      
    } catch (error) {
      addLog(`❌ Error during diagnostics: ${error}`);
    }
    
    setIsRunning(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>HealthKit Diagnostics</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
      </View>
      
      <ScrollView style={styles.logsContainer}>
        {logs.map((log, index) => (
          <Text key={index} style={styles.logText}>{log}</Text>
        ))}
      </ScrollView>
      
      <TouchableOpacity 
        style={[styles.button, isRunning && styles.buttonDisabled]} 
        onPress={runDiagnostics}
        disabled={isRunning}
      >
        <Text style={styles.buttonText}>
          {isRunning ? 'Running Diagnostics...' : 'Run Diagnostics'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: HEALTH_COLORS.cardBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    color: HEALTH_COLORS.text.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  logsContainer: {
    flex: 1,
    padding: 20,
  },
  logText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
    fontFamily: 'monospace',
  },
  button: {
    backgroundColor: HEALTH_COLORS.primary,
    paddingVertical: 16,
    paddingHorizontal: 24,
    margin: 20,
    borderRadius: 16,
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: HEALTH_COLORS.text.muted,
  },
  buttonText: {
    color: HEALTH_COLORS.background,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default HealthKitDebug;
