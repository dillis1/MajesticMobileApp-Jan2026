/**
 * HealthKit Debug Helper
 * Use this to test HealthKit permissions and connectivity
 */

import { Alert, Linking } from 'react-native';
import HealthKitService from '../services/HealthKitBridge';

export class HealthKitDebugHelper {
  /**
   * Run comprehensive HealthKit diagnostics
   */
  static async runDiagnostics(): Promise<void> {
    console.log('🔍 Starting HealthKit diagnostics...');
    
    try {
      // 1. Check availability
      console.log('1️⃣ Checking HealthKit availability...');
      const isAvailable = await HealthKitService.isAvailable();
      console.log('HealthKit available:', isAvailable);
      
      if (!isAvailable) {
        Alert.alert('HealthKit Not Available', 'HealthKit is not available on this device');
        return;
      }

      // 2. Check if permissions were requested
      console.log('2️⃣ Checking if permissions were requested...');
      const hasRequested = HealthKitService.hasRequestedPermissions();
      console.log('Permissions requested:', hasRequested);

      // 3. Test data fetching
      console.log('3️⃣ Testing data fetch...');
      const canFetch = await HealthKitService.verifyPermissions();
      console.log('Can fetch data:', canFetch);

      if (canFetch) {
        // 4. Try fetching actual data
        console.log('4️⃣ Fetching sample data...');
        try {
          const steps = await HealthKitService.getSteps();
          console.log('✅ Successfully fetched steps:', steps);
          
          Alert.alert(
            'HealthKit Working! ✅',
            `Successfully fetched ${steps} steps from HealthKit. Everything is working correctly!`
          );
        } catch (dataError) {
          console.log('❌ Error fetching data:', dataError);
          Alert.alert(
            'Data Fetch Error',
            `HealthKit is available but data fetch failed: ${dataError.message}`
          );
        }
      } else {
        // 5. Guide user to settings
        console.log('5️⃣ Permissions not working - guiding user to settings');
        Alert.alert(
          'HealthKit Permissions Required',
          'Please grant Majestic access to your health data:\n\n' +
          '1. Open Settings app\n' +
          '2. Go to Health → Data Access & Devices\n' +
          '3. Select Majestic\n' +
          '4. Enable all required permissions\n\n' +
          'Then restart the app.',
          [
            { 
              text: 'Open Settings', 
              onPress: () => Linking.openSettings() 
            },
            { text: 'Cancel' }
          ]
        );
      }

    } catch (error) {
      console.log('❌ Diagnostics failed:', error);
      Alert.alert('Diagnostics Failed', `Error: ${error.message}`);
    }
  }

  /**
   * Test specific HealthKit methods
   */
  static async testHealthKitMethods(): Promise<void> {
    console.log('🧪 Testing HealthKit methods...');
    
    const methods = [
      { name: 'Steps', method: () => HealthKitService.getSteps() },
      { name: 'Distance', method: () => HealthKitService.getDistance() },
      { name: 'Calories', method: () => HealthKitService.getActiveCalories() },
      { name: 'Heart Rate', method: () => HealthKitService.getHeartRate() },
      { name: 'Weight', method: () => HealthKitService.getWeight() },
      { name: 'Height', method: () => HealthKitService.getHeight() },
    ];

    for (const { name, method } of methods) {
      try {
        console.log(`Testing ${name}...`);
        const result = await method();
        console.log(`✅ ${name}: ${result}`);
      } catch (error) {
        console.log(`❌ ${name}: ${error.message}`);
      }
    }
  }

  /**
   * Reset and reinitialize HealthKit
   */
  static async resetHealthKit(): Promise<void> {
    console.log('🔄 Resetting HealthKit...');
    
    try {
      // This would need to be implemented in the native module
      // For now, just guide user to reinstall
      Alert.alert(
        'Reset HealthKit',
        'To reset HealthKit permissions:\n\n' +
        '1. Delete the Majestic app\n' +
        '2. Reinstall from Xcode\n' +
        '3. Grant permissions when prompted\n\n' +
        'This will clear all permission states.',
        [{ text: 'OK' }]
      );
    } catch (error) {
      console.log('❌ Reset failed:', error);
    }
  }

  /**
   * Check Health app data availability
   */
  static async checkHealthAppData(): Promise<void> {
    console.log('📱 Checking Health app data...');
    
    Alert.alert(
      'Check Health App Data',
      'Please verify you have data in the Health app:\n\n' +
      '1. Open Health app\n' +
      '2. Check if you have:\n' +
      '   • Steps data\n' +
      '   • Heart rate data\n' +
      '   • Sleep data\n\n' +
      'If no data exists, try:\n' +
      '• Syncing Apple Watch\n' +
      '• Adding manual data\n' +
      '• Waiting a few minutes',
      [{ text: 'OK' }]
    );
  }

  /**
   * Show current permission status
   */
  static async showPermissionStatus(): Promise<void> {
    console.log('📊 Checking permission status...');
    
    try {
      const isAvailable = await HealthKitService.isAvailable();
      const hasRequested = HealthKitService.hasRequestedPermissions();
      const canFetch = await HealthKitService.verifyPermissions();
      
      const status = `
HealthKit Status:
• Available: ${isAvailable ? '✅' : '❌'}
• Permissions Requested: ${hasRequested ? '✅' : '❌'}
• Can Fetch Data: ${canFetch ? '✅' : '❌'}

${!canFetch ? 'Action needed: Grant permissions in Settings > Health > Data Access & Devices > Majestic' : 'All good! HealthKit is working correctly.'}
      `;
      
      Alert.alert('HealthKit Status', status);
    } catch (error) {
      Alert.alert('Status Check Failed', error.message);
    }
  }
}

// Export for easy use in components
export default HealthKitDebugHelper;
