// Manual HealthKit bridge implementation
import { NativeModules, Platform } from 'react-native';

// Try to get the native module directly
const { AppleHealthKit } = NativeModules;

export interface HealthKitBridge {
  isAvailable: (callback: (error: string, available: boolean) => void) => void;
  initHealthKit: (permissions: any, callback: (error: string) => void) => void;
  getStepCount: (options: any, callback: (error: string, result: any) => void) => void;
  getDistanceWalkingRunning: (options: any, callback: (error: string, result: any) => void) => void;
  getActiveEnergyBurned: (options: any, callback: (error: string, result: any) => void) => void;
  getHeartRateSamples: (options: any, callback: (error: string, result: any[]) => void) => void;
  getHeartRateVariabilitySamples: (options: any, callback: (error: string, result: any[]) => void) => void;
  getSleepSamples: (options: any, callback: (error: string, result: any[]) => void) => void;
  getBodyTemperatureSamples: (options: any, callback: (error: string, result: any[]) => void) => void;
  getWeightSamples: (options: any, callback: (error: string, result: any[]) => void) => void;
  getHeightSamples: (options: any, callback: (error: string, result: any[]) => void) => void;
}

class HealthKitService {
  private healthKit: HealthKitBridge | null = null;
  private isInitialized = false;

  constructor() {
    this.initializeHealthKit();
  }

  private initializeHealthKit() {
    console.log('🔍 Initializing HealthKit service...');
    console.log('Platform:', Platform.OS);
    console.log('Available native modules:', Object.keys(NativeModules));

    if (Platform.OS !== 'ios') {
      console.log('❌ HealthKit is only available on iOS');
      return;
    }

    if (AppleHealthKit) {
      console.log('✅ Found AppleHealthKit native module');
      console.log('AppleHealthKit methods:', Object.keys(AppleHealthKit));
      this.healthKit = AppleHealthKit;
    } else {
      console.log('❌ AppleHealthKit native module not found');
      console.log('Available modules:', Object.keys(NativeModules));
    }
  }

  async isAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        console.log('❌ HealthKit not available - native module missing');
        resolve(false);
        return;
      }

      this.healthKit.isAvailable((error: string, available: boolean) => {
        if (error) {
          console.log('❌ HealthKit availability check failed:', error);
          resolve(false);
        } else {
          console.log('✅ HealthKit available:', available);
          resolve(available);
        }
      });
    });
  }

  async initialize(permissions: any): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        console.log('❌ Cannot initialize - HealthKit not available');
        resolve(false);
        return;
      }

      this.healthKit.initHealthKit(permissions, (error: string) => {
        if (error) {
          console.log('❌ HealthKit initialization failed:', error);
          resolve(false);
        } else {
          console.log('✅ HealthKit initialized successfully');
          this.isInitialized = true;
          resolve(true);
        }
      });
    });
  }

  async getSteps(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = {
        startDate: new Date(2024, 0, 1).toISOString(),
        endDate: new Date().toISOString(),
      };

      this.healthKit.getStepCount(options, (error: string, result: any) => {
        if (error) {
          console.log('Error getting steps:', error);
          resolve(0);
        } else {
          resolve(result?.value || 0);
        }
      });
    });
  }

  async getDistance(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = {
        startDate: new Date(2024, 0, 1).toISOString(),
        endDate: new Date().toISOString(),
      };

      this.healthKit.getDistanceWalkingRunning(options, (error: string, result: any) => {
        if (error) {
          console.log('Error getting distance:', error);
          resolve(0);
        } else {
          resolve(result?.value || 0);
        }
      });
    });
  }

  async getActiveCalories(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = {
        startDate: new Date(2024, 0, 1).toISOString(),
        endDate: new Date().toISOString(),
      };

      this.healthKit.getActiveEnergyBurned(options, (error: string, result: any) => {
        if (error) {
          console.log('Error getting calories:', error);
          resolve(0);
        } else {
          resolve(result?.value || 0);
        }
      });
    });
  }

  async getHeartRate(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = {
        startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date().toISOString(),
      };

      this.healthKit.getHeartRateSamples(options, (error: string, results: any[]) => {
        if (error) {
          console.log('Error getting heart rate:', error);
          resolve(0);
        } else {
          const latestHeartRate = results && results.length > 0 ? results[0].value : 0;
          resolve(latestHeartRate);
        }
      });
    });
  }

  async getWeight(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      this.healthKit.getWeightSamples({}, (error: string, results: any[]) => {
        if (error) {
          console.log('Error getting weight:', error);
          resolve(0);
        } else {
          const latestWeight = results && results.length > 0 ? results[0].value : 0;
          resolve(latestWeight);
        }
      });
    });
  }

  async getHeight(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      this.healthKit.getHeightSamples({}, (error: string, results: any[]) => {
        if (error) {
          console.log('Error getting height:', error);
          resolve(0);
        } else {
          const latestHeight = results && results.length > 0 ? results[0].value : 0;
          resolve(latestHeight);
        }
      });
    });
  }

  async getHeartRateVariability(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(0);
        return;
      }

      const options = {
        startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date().toISOString(),
      };

      this.healthKit.getHeartRateVariabilitySamples(options, (error: string, results: any[]) => {
        if (error) {
          console.log('Error getting HRV:', error);
          resolve(0);
        } else {
          const latestHRV = results && results.length > 0 ? results[0].value : 0;
          resolve(latestHRV);
        }
      });
    });
  }

  async getSleepData(): Promise<{ totalSleep: number; sleepStages: any[] }> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve({ totalSleep: 0, sleepStages: [] });
        return;
      }

      const options = {
        startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date().toISOString(),
      };

      this.healthKit.getSleepSamples(options, (error: string, results: any[]) => {
        if (error) {
          console.log('Error getting sleep data:', error);
          resolve({ totalSleep: 0, sleepStages: [] });
        } else {
          // Calculate total sleep time from sleep samples
          let totalSleep = 0;
          if (results && results.length > 0) {
            results.forEach((sample: any) => {
              const start = new Date(sample.startDate);
              const end = new Date(sample.endDate);
              totalSleep += (end.getTime() - start.getTime()) / (1000 * 60 * 60); // Convert to hours
            });
          }
          resolve({ totalSleep, sleepStages: results || [] });
        }
      });
    });
  }

  async getBodyTemperature(): Promise<number> {
    return new Promise((resolve) => {
      if (!this.healthKit) {
        resolve(36.5); // Default body temperature
        return;
      }

      const options = {
        startDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        endDate: new Date().toISOString(),
      };

      this.healthKit.getBodyTemperatureSamples(options, (error: string, results: any[]) => {
        if (error) {
          console.log('Error getting body temperature:', error);
          resolve(36.5); // Default body temperature
        } else {
          const latestTemp = results && results.length > 0 ? results[0].value : 36.5;
          resolve(latestTemp);
        }
      });
    });
  }

  async getReadiness(): Promise<number> {
    try {
      // Import the readiness calculation functions
      const { calculateReadiness, generateSampleReadinessData } = require('./ReadinessService');
      
      // For now, use sample data since we need historical data for proper calculation
      // In a real implementation, you would fetch historical data from HealthKit
      const sampleData = generateSampleReadinessData();
      const readinessComponents = calculateReadiness(sampleData);
      return readinessComponents.final;
    } catch (error) {
      console.log('Error calculating readiness:', error);
      return 0;
    }
  }

  async getReadinessComponents(): Promise<any> {
    try {
      // Import the readiness calculation functions
      const { calculateReadiness, generateSampleReadinessData } = require('./ReadinessService');
      
      // For now, use sample data since we need historical data for proper calculation
      // In a real implementation, you would fetch historical data from HealthKit
      const sampleData = generateSampleReadinessData();
      const readinessComponents = calculateReadiness(sampleData);
      return readinessComponents;
    } catch (error) {
      console.log('Error calculating readiness components:', error);
      return {
        recovery: 0,
        sleepBalance: 0,
        activityBalance: 0,
        acuteActivity: 0,
        tempPenalty: 0,
        final: 0,
      };
    }
  }

  getNativeModule() {
    return this.healthKit;
  }

  getConstants() {
    // Return basic constants since we can't access the wrapper module's constants
    return {
      Permissions: {
        Steps: 'Steps',
        DistanceWalkingRunning: 'DistanceWalkingRunning',
        ActiveEnergyBurned: 'ActiveEnergyBurned',
        HeartRate: 'HeartRate',
        HeartRateVariabilityRMSSD: 'HeartRateVariabilityRMSSD',
        SleepAnalysis: 'SleepAnalysis',
        BodyTemperature: 'BodyTemperature',
        Weight: 'Weight',
        Height: 'Height',
      }
    };
  }
}

export default new HealthKitService();

