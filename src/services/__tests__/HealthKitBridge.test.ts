import HealthKitService from '../HealthKitBridge';

// Mock React Native modules
jest.mock('react-native', () => ({
  NativeModules: {
    AppleHealthKit: {
      isAvailable: jest.fn(),
      initHealthKit: jest.fn(),
      getStepCount: jest.fn(),
      getDistanceWalkingRunning: jest.fn(),
      getActiveEnergyBurned: jest.fn(),
      getHeartRateSamples: jest.fn(),
      getHeartRateVariabilitySamples: jest.fn(),
      getSleepSamples: jest.fn(),
      getBodyTemperatureSamples: jest.fn(),
      getWeightSamples: jest.fn(),
      getHeightSamples: jest.fn(),
    },
  },
  Platform: {
    OS: 'ios',
  },
}));

// Mock ReadinessService
jest.mock('../ReadinessService', () => ({
  calculateReadiness: jest.fn(() => ({
    recovery: 75,
    sleepBalance: 80,
    activityBalance: 70,
    acuteActivity: -2,
    tempPenalty: 5,
    final: 78,
  })),
  generateSampleReadinessData: jest.fn(() => ({
    RHR_min: 50,
    RHR_min_base: 52,
    TTN: 3,
    TTN_base: 3.5,
    RMSSD: 40,
    RMSSD_base: 38,
    sleep14: 8,
    sleep60_median: 7.5,
    debt7: 2,
    load7: 2500,
    load14: 5000,
    load60_avg: 2500,
    metYesterday: 3000,
    tempNight: 36.8,
    tempBase: 36.7,
  })),
}));

describe('HealthKitBridge', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('isAvailable', () => {
    it('should return true when HealthKit is available', async () => {
      const mockCallback = jest.fn((callback) => callback(null, true));
      require('react-native').NativeModules.AppleHealthKit.isAvailable = mockCallback;

      const result = await HealthKitService.isAvailable();
      expect(result).toBe(true);
      expect(mockCallback).toHaveBeenCalled();
    });

    it('should return false when HealthKit is not available', async () => {
      const mockCallback = jest.fn((callback) => callback('Not available', false));
      require('react-native').NativeModules.AppleHealthKit.isAvailable = mockCallback;

      const result = await HealthKitService.isAvailable();
      expect(result).toBe(false);
    });

    it('should return false when native module is missing', async () => {
      // Mock missing native module
      const originalNativeModules = require('react-native').NativeModules;
      require('react-native').NativeModules = {};

      const result = await HealthKitService.isAvailable();
      expect(result).toBe(false);

      // Restore original
      require('react-native').NativeModules = originalNativeModules;
    });
  });

  describe('initialize', () => {
    it('should initialize HealthKit successfully', async () => {
      const mockCallback = jest.fn((permissions, callback) => callback(null));
      require('react-native').NativeModules.AppleHealthKit.initHealthKit = mockCallback;

      const permissions = {
        permissions: {
          read: ['Steps', 'HeartRate'],
          write: [],
        },
      };

      const result = await HealthKitService.initialize(permissions);
      expect(result).toBe(true);
      expect(mockCallback).toHaveBeenCalledWith(permissions, expect.any(Function));
    });

    it('should return false when initialization fails', async () => {
      const mockCallback = jest.fn((permissions, callback) => callback('Permission denied'));
      require('react-native').NativeModules.AppleHealthKit.initHealthKit = mockCallback;

      const permissions = {
        permissions: {
          read: ['Steps'],
          write: [],
        },
      };

      const result = await HealthKitService.initialize(permissions);
      expect(result).toBe(false);
    });
  });

  describe('getSteps', () => {
    it('should return step count successfully', async () => {
      const mockCallback = jest.fn((options, callback) => callback(null, { value: 8500 }));
      require('react-native').NativeModules.AppleHealthKit.getStepCount = mockCallback;

      const result = await HealthKitService.getSteps();
      expect(result).toBe(8500);
      expect(mockCallback).toHaveBeenCalled();
    });

    it('should return 0 when error occurs', async () => {
      const mockCallback = jest.fn((options, callback) => callback('Error', null));
      require('react-native').NativeModules.AppleHealthKit.getStepCount = mockCallback;

      const result = await HealthKitService.getSteps();
      expect(result).toBe(0);
    });
  });

  describe('getDistance', () => {
    it('should return distance successfully', async () => {
      const mockCallback = jest.fn((options, callback) => callback(null, { value: 5.2 }));
      require('react-native').NativeModules.AppleHealthKit.getDistanceWalkingRunning = mockCallback;

      const result = await HealthKitService.getDistance();
      expect(result).toBe(5.2);
    });

    it('should return 0 when error occurs', async () => {
      const mockCallback = jest.fn((options, callback) => callback('Error', null));
      require('react-native').NativeModules.AppleHealthKit.getDistanceWalkingRunning = mockCallback;

      const result = await HealthKitService.getDistance();
      expect(result).toBe(0);
    });
  });

  describe('getActiveCalories', () => {
    it('should return calories successfully', async () => {
      const mockCallback = jest.fn((options, callback) => callback(null, { value: 450 }));
      require('react-native').NativeModules.AppleHealthKit.getActiveEnergyBurned = mockCallback;

      const result = await HealthKitService.getActiveCalories();
      expect(result).toBe(450);
    });

    it('should return 0 when error occurs', async () => {
      const mockCallback = jest.fn((options, callback) => callback('Error', null));
      require('react-native').NativeModules.AppleHealthKit.getActiveEnergyBurned = mockCallback;

      const result = await HealthKitService.getActiveCalories();
      expect(result).toBe(0);
    });
  });

  describe('getHeartRate', () => {
    it('should return latest heart rate successfully', async () => {
      const mockCallback = jest.fn((options, callback) => 
        callback(null, [{ value: 72, startDate: '2024-01-01', endDate: '2024-01-01' }])
      );
      require('react-native').NativeModules.AppleHealthKit.getHeartRateSamples = mockCallback;

      const result = await HealthKitService.getHeartRate();
      expect(result).toBe(72);
    });

    it('should return 0 when no samples available', async () => {
      const mockCallback = jest.fn((options, callback) => callback(null, []));
      require('react-native').NativeModules.AppleHealthKit.getHeartRateSamples = mockCallback;

      const result = await HealthKitService.getHeartRate();
      expect(result).toBe(0);
    });

    it('should return 0 when error occurs', async () => {
      const mockCallback = jest.fn((options, callback) => callback('Error', null));
      require('react-native').NativeModules.AppleHealthKit.getHeartRateSamples = mockCallback;

      const result = await HealthKitService.getHeartRate();
      expect(result).toBe(0);
    });
  });

  describe('getWeight', () => {
    it('should return latest weight successfully', async () => {
      const mockCallback = jest.fn((options, callback) => 
        callback(null, [{ value: 70.5, startDate: '2024-01-01', endDate: '2024-01-01' }])
      );
      require('react-native').NativeModules.AppleHealthKit.getWeightSamples = mockCallback;

      const result = await HealthKitService.getWeight();
      expect(result).toBe(70.5);
    });

    it('should return 0 when no samples available', async () => {
      const mockCallback = jest.fn((options, callback) => callback(null, []));
      require('react-native').NativeModules.AppleHealthKit.getWeightSamples = mockCallback;

      const result = await HealthKitService.getWeight();
      expect(result).toBe(0);
    });
  });

  describe('getHeight', () => {
    it('should return latest height successfully', async () => {
      const mockCallback = jest.fn((options, callback) => 
        callback(null, [{ value: 175, startDate: '2024-01-01', endDate: '2024-01-01' }])
      );
      require('react-native').NativeModules.AppleHealthKit.getHeightSamples = mockCallback;

      const result = await HealthKitService.getHeight();
      expect(result).toBe(175);
    });

    it('should return 0 when no samples available', async () => {
      const mockCallback = jest.fn((options, callback) => callback(null, []));
      require('react-native').NativeModules.AppleHealthKit.getHeightSamples = mockCallback;

      const result = await HealthKitService.getHeight();
      expect(result).toBe(0);
    });
  });

  describe('getHeartRateVariability', () => {
    it('should return HRV successfully', async () => {
      const mockCallback = jest.fn((options, callback) => 
        callback(null, [{ value: 42, startDate: '2024-01-01', endDate: '2024-01-01' }])
      );
      require('react-native').NativeModules.AppleHealthKit.getHeartRateVariabilitySamples = mockCallback;

      const result = await HealthKitService.getHeartRateVariability();
      expect(result).toBe(42);
    });

    it('should return 0 when error occurs', async () => {
      const mockCallback = jest.fn((options, callback) => callback('Error', null));
      require('react-native').NativeModules.AppleHealthKit.getHeartRateVariabilitySamples = mockCallback;

      const result = await HealthKitService.getHeartRateVariability();
      expect(result).toBe(0);
    });
  });

  describe('getSleepData', () => {
    it('should return sleep data successfully', async () => {
      const mockSamples = [
        { startDate: '2024-01-01T22:00:00Z', endDate: '2024-01-02T06:00:00Z' },
        { startDate: '2024-01-02T06:00:00Z', endDate: '2024-01-02T06:30:00Z' },
      ];
      const mockCallback = jest.fn((options, callback) => callback(null, mockSamples));
      require('react-native').NativeModules.AppleHealthKit.getSleepSamples = mockCallback;

      const result = await HealthKitService.getSleepData();
      expect(result.totalSleep).toBeCloseTo(8.5, 1); // 8.5 hours
      expect(result.sleepStages).toEqual(mockSamples);
    });

    it('should return empty data when error occurs', async () => {
      const mockCallback = jest.fn((options, callback) => callback('Error', null));
      require('react-native').NativeModules.AppleHealthKit.getSleepSamples = mockCallback;

      const result = await HealthKitService.getSleepData();
      expect(result.totalSleep).toBe(0);
      expect(result.sleepStages).toEqual([]);
    });
  });

  describe('getBodyTemperature', () => {
    it('should return body temperature successfully', async () => {
      const mockCallback = jest.fn((options, callback) => 
        callback(null, [{ value: 36.8, startDate: '2024-01-01', endDate: '2024-01-01' }])
      );
      require('react-native').NativeModules.AppleHealthKit.getBodyTemperatureSamples = mockCallback;

      const result = await HealthKitService.getBodyTemperature();
      expect(result).toBe(36.8);
    });

    it('should return default temperature when error occurs', async () => {
      const mockCallback = jest.fn((options, callback) => callback('Error', null));
      require('react-native').NativeModules.AppleHealthKit.getBodyTemperatureSamples = mockCallback;

      const result = await HealthKitService.getBodyTemperature();
      expect(result).toBe(36.5);
    });
  });

  describe('getReadiness', () => {
    it('should return readiness score successfully', async () => {
      const result = await HealthKitService.getReadiness();
      expect(result).toBe(78);
    });

    it('should return 0 when error occurs', async () => {
      // Mock ReadinessService to throw error
      const { calculateReadiness, generateSampleReadinessData } = require('../ReadinessService');
      calculateReadiness.mockImplementationOnce(() => {
        throw new Error('Calculation error');
      });

      const result = await HealthKitService.getReadiness();
      expect(result).toBe(0);
    });
  });

  describe('getReadinessComponents', () => {
    it('should return readiness components successfully', async () => {
      const result = await HealthKitService.getReadinessComponents();
      expect(result).toEqual({
        recovery: 75,
        sleepBalance: 80,
        activityBalance: 70,
        acuteActivity: -2,
        tempPenalty: 5,
        final: 78,
      });
    });

    it('should return default components when error occurs', async () => {
      // Mock ReadinessService to throw error
      const { calculateReadiness, generateSampleReadinessData } = require('../ReadinessService');
      calculateReadiness.mockImplementationOnce(() => {
        throw new Error('Calculation error');
      });

      const result = await HealthKitService.getReadinessComponents();
      expect(result).toEqual({
        recovery: 0,
        sleepBalance: 0,
        activityBalance: 0,
        acuteActivity: 0,
        tempPenalty: 0,
        final: 0,
      });
    });
  });

  describe('getConstants', () => {
    it('should return health permissions constants', () => {
      const constants = HealthKitService.getConstants();
      expect(constants).toEqual({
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
        },
      });
    });
  });

  describe('getNativeModule', () => {
    it('should return native module when available', () => {
      const nativeModule = HealthKitService.getNativeModule();
      expect(nativeModule).toBeDefined();
    });
  });
});
