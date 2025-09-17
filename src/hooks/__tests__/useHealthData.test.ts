import { renderHook, act } from '@testing-library/react-hooks';
import { Alert } from 'react-native';
import { useHealthData } from '../useHealthData';
import HealthKitService from '../../services/HealthKitBridge';

// Mock React Native Alert
jest.mock('react-native', () => ({
  Alert: {
    alert: jest.fn(),
  },
}));

// Mock HealthKitService
jest.mock('../../services/HealthKitBridge', () => ({
  isAvailable: jest.fn(),
  initialize: jest.fn(),
  getSteps: jest.fn(),
  getDistance: jest.fn(),
  getActiveCalories: jest.fn(),
  getHeartRate: jest.fn(),
  getWeight: jest.fn(),
  getHeight: jest.fn(),
  getReadiness: jest.fn(),
  getReadinessComponents: jest.fn(),
  getConstants: jest.fn(() => ({
    Permissions: {
      Steps: 'Steps',
      DistanceWalkingRunning: 'DistanceWalkingRunning',
      ActiveEnergyBurned: 'ActiveEnergyBurned',
      HeartRate: 'HeartRate',
      Weight: 'Weight',
      Height: 'Height',
    },
  })),
}));

const mockHealthKitService = HealthKitService as jest.Mocked<typeof HealthKitService>;

describe('useHealthData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset default mock implementations
    mockHealthKitService.isAvailable.mockResolvedValue(true);
    mockHealthKitService.initialize.mockResolvedValue(true);
    mockHealthKitService.getSteps.mockResolvedValue(8500);
    mockHealthKitService.getDistance.mockResolvedValue(5.2);
    mockHealthKitService.getActiveCalories.mockResolvedValue(450);
    mockHealthKitService.getHeartRate.mockResolvedValue(72);
    mockHealthKitService.getWeight.mockResolvedValue(70.5);
    mockHealthKitService.getHeight.mockResolvedValue(175);
    mockHealthKitService.getReadiness.mockResolvedValue(78);
    mockHealthKitService.getReadinessComponents.mockResolvedValue({
      recovery: 75,
      sleepBalance: 80,
      activityBalance: 70,
      acuteActivity: -2,
      tempPenalty: 5,
      final: 78,
    });
  });

  describe('initial state', () => {
    it('should have correct initial state', () => {
      const { result } = renderHook(() => useHealthData());
      
      expect(result.current.metrics).toBeNull();
      expect(result.current.readinessComponents).toBeNull();
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBeNull();
    });
  });

  describe('successful data fetching', () => {
    it('should fetch health data successfully', async () => {
      const { result, waitForNextUpdate } = renderHook(() => useHealthData());

      await act(async () => {
        await waitForNextUpdate();
      });

      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBeNull();
      expect(result.current.metrics).toEqual({
        steps: 8500,
        distance: 5.2,
        calories: 450,
        heartRate: 72,
        readiness: 78,
        weight: 70.5,
        height: 175,
        bloodPressureSystolic: 0,
        bloodPressureDiastolic: 0,
      });
      expect(result.current.readinessComponents).toEqual({
        recovery: 75,
        sleepBalance: 80,
        activityBalance: 70,
        acuteActivity: -2,
        tempPenalty: 5,
        final: 78,
      });
    });

    it('should call all required HealthKit methods', async () => {
      const { waitForNextUpdate } = renderHook(() => useHealthData());

      await act(async () => {
        await waitForNextUpdate();
      });

      expect(mockHealthKitService.isAvailable).toHaveBeenCalled();
      expect(mockHealthKitService.initialize).toHaveBeenCalledWith({
        permissions: {
          read: [
            'Steps',
            'DistanceWalkingRunning',
            'ActiveEnergyBurned',
            'HeartRate',
            'Weight',
            'Height',
          ],
          write: [],
        },
      });
      expect(mockHealthKitService.getSteps).toHaveBeenCalled();
      expect(mockHealthKitService.getDistance).toHaveBeenCalled();
      expect(mockHealthKitService.getActiveCalories).toHaveBeenCalled();
      expect(mockHealthKitService.getHeartRate).toHaveBeenCalled();
      expect(mockHealthKitService.getWeight).toHaveBeenCalled();
      expect(mockHealthKitService.getHeight).toHaveBeenCalled();
      expect(mockHealthKitService.getReadiness).toHaveBeenCalled();
      expect(mockHealthKitService.getReadinessComponents).toHaveBeenCalled();
    });
  });

  describe('error handling', () => {
    it('should handle HealthKit not available error', async () => {
      mockHealthKitService.isAvailable.mockResolvedValue(false);

      const { result, waitForNextUpdate } = renderHook(() => useHealthData());

      await act(async () => {
        await waitForNextUpdate();
      });

      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe('HealthKit is not available on this device');
      expect(result.current.metrics).toBeNull();
      expect(result.current.readinessComponents).toBeNull();
      expect(Alert.alert).toHaveBeenCalledWith('Error', 'HealthKit is not available on this device');
    });

    it('should handle HealthKit initialization failure', async () => {
      mockHealthKitService.initialize.mockResolvedValue(false);

      const { result, waitForNextUpdate } = renderHook(() => useHealthData());

      await act(async () => {
        await waitForNextUpdate();
      });

      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe('Failed to initialize HealthKit permissions');
      expect(result.current.metrics).toBeNull();
      expect(result.current.readinessComponents).toBeNull();
      expect(Alert.alert).toHaveBeenCalledWith('Error', 'Failed to initialize HealthKit permissions');
    });

    it('should handle data fetching error', async () => {
      mockHealthKitService.getSteps.mockRejectedValue(new Error('Network error'));

      const { result, waitForNextUpdate } = renderHook(() => useHealthData());

      await act(async () => {
        await waitForNextUpdate();
      });

      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe('Network error');
      expect(result.current.metrics).toBeNull();
      expect(result.current.readinessComponents).toBeNull();
      expect(Alert.alert).toHaveBeenCalledWith('Error', 'Network error');
    });

    it('should handle unknown error', async () => {
      mockHealthKitService.getSteps.mockRejectedValue('Unknown error');

      const { result, waitForNextUpdate } = renderHook(() => useHealthData());

      await act(async () => {
        await waitForNextUpdate();
      });

      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe('Failed to fetch health data');
      expect(result.current.metrics).toBeNull();
      expect(result.current.readinessComponents).toBeNull();
      expect(Alert.alert).toHaveBeenCalledWith('Error', 'Failed to fetch health data');
    });
  });

  describe('refetch functionality', () => {
    it('should refetch data when refetch is called', async () => {
      const { result, waitForNextUpdate } = renderHook(() => useHealthData());

      // Wait for initial fetch
      await act(async () => {
        await waitForNextUpdate();
      });

      // Clear previous calls
      jest.clearAllMocks();

      // Call refetch
      await act(async () => {
        await result.current.refetch();
      });

      // Verify all methods were called again
      expect(mockHealthKitService.isAvailable).toHaveBeenCalled();
      expect(mockHealthKitService.initialize).toHaveBeenCalled();
      expect(mockHealthKitService.getSteps).toHaveBeenCalled();
      expect(mockHealthKitService.getDistance).toHaveBeenCalled();
      expect(mockHealthKitService.getActiveCalories).toHaveBeenCalled();
      expect(mockHealthKitService.getHeartRate).toHaveBeenCalled();
      expect(mockHealthKitService.getWeight).toHaveBeenCalled();
      expect(mockHealthKitService.getHeight).toHaveBeenCalled();
      expect(mockHealthKitService.getReadiness).toHaveBeenCalled();
      expect(mockHealthKitService.getReadinessComponents).toHaveBeenCalled();
    });

    it('should handle refetch errors', async () => {
      const { result, waitForNextUpdate } = renderHook(() => useHealthData());

      // Wait for initial fetch
      await act(async () => {
        await waitForNextUpdate();
      });

      // Mock error for refetch
      mockHealthKitService.getSteps.mockRejectedValue(new Error('Refetch error'));

      // Call refetch
      await act(async () => {
        await result.current.refetch();
      });

      expect(result.current.error).toBe('Refetch error');
      expect(Alert.alert).toHaveBeenCalledWith('Error', 'Refetch error');
    });
  });

  describe('loading states', () => {
    it('should set loading to true during fetch', async () => {
      // Mock a delayed response
      mockHealthKitService.getSteps.mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve(8500), 100))
      );

      const { result } = renderHook(() => useHealthData());

      // Check loading state immediately
      expect(result.current.loading).toBe(true);
    });
  });

  describe('data consistency', () => {
    it('should maintain data consistency across multiple fetches', async () => {
      const { result, waitForNextUpdate } = renderHook(() => useHealthData());

      // First fetch
      await act(async () => {
        await waitForNextUpdate();
      });

      const firstMetrics = result.current.metrics;
      const firstComponents = result.current.readinessComponents;

      // Second fetch
      await act(async () => {
        await result.current.refetch();
      });

      const secondMetrics = result.current.metrics;
      const secondComponents = result.current.readinessComponents;

      // Data should be consistent
      expect(firstMetrics).toEqual(secondMetrics);
      expect(firstComponents).toEqual(secondComponents);
    });
  });
});
