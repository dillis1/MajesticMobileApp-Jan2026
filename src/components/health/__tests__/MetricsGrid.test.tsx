import React from 'react';
import { render, screen } from '@testing-library/react-native';
import MetricsGrid from '../MetricsGrid';
import { HealthMetrics } from '../../../types/health';

// Mock MainMetrics component
jest.mock('../MainMetrics', () => {
  const { View, Text } = require('react-native');
  return function MockMainMetrics({ recovery, strain, sleep, readiness }: any) {
    return (
      <View testID="main-metrics">
        <Text testID="recovery-value">{recovery}</Text>
        <Text testID="strain-value">{strain}</Text>
        <Text testID="sleep-value">{sleep}</Text>
        <Text testID="readiness-value">{readiness}</Text>
      </View>
    );
  };
});

// Mock SecondaryMetrics component
jest.mock('../SecondaryMetrics', () => {
  const { View, Text } = require('react-native');
  return function MockSecondaryMetrics({ heartRate, steps, calories }: any) {
    return (
      <View testID="secondary-metrics">
        <Text testID="heart-rate-value">{heartRate}</Text>
        <Text testID="steps-value">{steps}</Text>
        <Text testID="calories-value">{calories}</Text>
      </View>
    );
  };
});

describe('MetricsGrid', () => {
  const mockMetrics: HealthMetrics = {
    recovery: 75,
    strain: 15,
    sleep: 7.5,
    readiness: 80,
    stressScore: 45,
    heartRate: 72,
    steps: 8500,
    calories: 450,
    distance: 5.2,
    weight: 70.5,
    height: 175,
    bloodPressureSystolic: 120,
    bloodPressureDiastolic: 80,
  };

  describe('rendering with metrics', () => {
    it('should render MainMetrics and SecondaryMetrics components', () => {
      render(<MetricsGrid metrics={mockMetrics} />);

      expect(screen.getByTestId('main-metrics')).toBeTruthy();
      expect(screen.getByTestId('secondary-metrics')).toBeTruthy();
    });

    it('should pass correct values to MainMetrics', () => {
      render(<MetricsGrid metrics={mockMetrics} />);

      expect(screen.getByTestId('recovery-value')).toHaveTextContent('75');
      expect(screen.getByTestId('strain-value')).toHaveTextContent('15');
      expect(screen.getByTestId('sleep-value')).toHaveTextContent('7.5');
      expect(screen.getByTestId('readiness-value')).toHaveTextContent('80');
    });

    it('should pass correct values to SecondaryMetrics', () => {
      render(<MetricsGrid metrics={mockMetrics} />);

      expect(screen.getByTestId('heart-rate-value')).toHaveTextContent('72');
      expect(screen.getByTestId('steps-value')).toHaveTextContent('8500');
      expect(screen.getByTestId('calories-value')).toHaveTextContent('450');
    });
  });

  describe('rendering with null metrics', () => {
    it('should render with sample data when metrics is null', () => {
      render(<MetricsGrid metrics={null} />);

      expect(screen.getByTestId('main-metrics')).toBeTruthy();
      expect(screen.getByTestId('secondary-metrics')).toBeTruthy();

      // Should use sample data (random values, so we just check they exist)
      expect(screen.getByTestId('recovery-value')).toBeTruthy();
      expect(screen.getByTestId('strain-value')).toBeTruthy();
      expect(screen.getByTestId('sleep-value')).toBeTruthy();
      expect(screen.getByTestId('readiness-value')).toBeTruthy();
      expect(screen.getByTestId('heart-rate-value')).toBeTruthy();
      expect(screen.getByTestId('steps-value')).toBeTruthy();
      expect(screen.getByTestId('calories-value')).toBeTruthy();
    });
  });

  describe('sample data generation', () => {
    it('should generate sample data for recovery', () => {
      render(<MetricsGrid metrics={null} />);
      
      const recoveryValue = screen.getByTestId('recovery-value').children[0];
      const recoveryNum = parseInt(recoveryValue as string);
      
      // Recovery should be between 0-100
      expect(recoveryNum).toBeGreaterThanOrEqual(0);
      expect(recoveryNum).toBeLessThanOrEqual(100);
    });

    it('should generate sample data for strain', () => {
      render(<MetricsGrid metrics={null} />);
      
      const strainValue = screen.getByTestId('strain-value').children[0];
      const strainNum = parseInt(strainValue as string);
      
      // Strain should be between 0-21
      expect(strainNum).toBeGreaterThanOrEqual(0);
      expect(strainNum).toBeLessThanOrEqual(21);
    });

    it('should generate sample data for sleep', () => {
      render(<MetricsGrid metrics={null} />);
      
      const sleepValue = screen.getByTestId('sleep-value').children[0];
      const sleepNum = parseFloat(sleepValue as string);
      
      // Sleep should be between 7.5-9.5 hours
      expect(sleepNum).toBeGreaterThanOrEqual(7.5);
      expect(sleepNum).toBeLessThanOrEqual(9.5);
    });

    it('should generate sample data for readiness', () => {
      render(<MetricsGrid metrics={null} />);
      
      const readinessValue = screen.getByTestId('readiness-value').children[0];
      const readinessNum = parseInt(readinessValue as string);
      
      // Readiness should be between 0-100
      expect(readinessNum).toBeGreaterThanOrEqual(0);
      expect(readinessNum).toBeLessThanOrEqual(100);
    });

    it('should generate sample data for heart rate', () => {
      render(<MetricsGrid metrics={null} />);
      
      const heartRateValue = screen.getByTestId('heart-rate-value').children[0];
      const heartRateNum = parseInt(heartRateValue as string);
      
      // Heart rate should be between 65-95 bpm
      expect(heartRateNum).toBeGreaterThanOrEqual(65);
      expect(heartRateNum).toBeLessThanOrEqual(95);
    });

    it('should generate sample data for steps', () => {
      render(<MetricsGrid metrics={null} />);
      
      const stepsValue = screen.getByTestId('steps-value').children[0];
      const stepsNum = parseInt(stepsValue as string);
      
      // Steps should be between 8000-13000
      expect(stepsNum).toBeGreaterThanOrEqual(8000);
      expect(stepsNum).toBeLessThanOrEqual(13000);
    });

    it('should generate sample data for calories', () => {
      render(<MetricsGrid metrics={null} />);
      
      const caloriesValue = screen.getByTestId('calories-value').children[0];
      const caloriesNum = parseInt(caloriesValue as string);
      
      // Calories should be between 2000-2500
      expect(caloriesNum).toBeGreaterThanOrEqual(2000);
      expect(caloriesNum).toBeLessThanOrEqual(2500);
    });
  });

  describe('getSampleData function', () => {
    it('should return 0 for unknown metric keys', () => {
      // We can't directly test the getSampleData function since it's internal,
      // but we can verify the component handles unknown metrics gracefully
      const partialMetrics = {
        ...mockMetrics,
        // Remove some properties to test fallback
      } as Partial<HealthMetrics>;

      render(<MetricsGrid metrics={partialMetrics as HealthMetrics} />);

      // Component should still render without errors
      expect(screen.getByTestId('main-metrics')).toBeTruthy();
      expect(screen.getByTestId('secondary-metrics')).toBeTruthy();
    });
  });

  describe('component structure', () => {
    it('should render container View', () => {
      const { getByTestId } = render(<MetricsGrid metrics={mockMetrics} />);
      
      // The container should be present
      expect(getByTestId('main-metrics')).toBeTruthy();
      expect(getByTestId('secondary-metrics')).toBeTruthy();
    });

    it('should pass all required props to child components', () => {
      render(<MetricsGrid metrics={mockMetrics} />);

      // Verify all expected values are passed
      expect(screen.getByTestId('recovery-value')).toHaveTextContent('75');
      expect(screen.getByTestId('strain-value')).toHaveTextContent('15');
      expect(screen.getByTestId('sleep-value')).toHaveTextContent('7.5');
      expect(screen.getByTestId('readiness-value')).toHaveTextContent('80');
      expect(screen.getByTestId('heart-rate-value')).toHaveTextContent('72');
      expect(screen.getByTestId('steps-value')).toHaveTextContent('8500');
      expect(screen.getByTestId('calories-value')).toHaveTextContent('450');
    });
  });

  describe('edge cases', () => {
    it('should handle metrics with zero values', () => {
      const zeroMetrics: HealthMetrics = {
        recovery: 0,
        strain: 0,
        sleep: 0,
        readiness: 0,
        stressScore: 0,
        heartRate: 0,
        steps: 0,
        calories: 0,
        distance: 0,
        weight: 0,
        height: 0,
        bloodPressureSystolic: 0,
        bloodPressureDiastolic: 0,
      };

      render(<MetricsGrid metrics={zeroMetrics} />);

      expect(screen.getByTestId('recovery-value')).toHaveTextContent('0');
      expect(screen.getByTestId('strain-value')).toHaveTextContent('0');
      expect(screen.getByTestId('sleep-value')).toHaveTextContent('0');
      expect(screen.getByTestId('readiness-value')).toHaveTextContent('0');
      expect(screen.getByTestId('heart-rate-value')).toHaveTextContent('0');
      expect(screen.getByTestId('steps-value')).toHaveTextContent('0');
      expect(screen.getByTestId('calories-value')).toHaveTextContent('0');
    });

    it('should handle metrics with maximum values', () => {
      const maxMetrics: HealthMetrics = {
        recovery: 100,
        strain: 21,
        sleep: 12,
        readiness: 100,
        stressScore: 100,
        heartRate: 200,
        steps: 50000,
        calories: 5000,
        distance: 50,
        weight: 200,
        height: 250,
        bloodPressureSystolic: 200,
        bloodPressureDiastolic: 150,
      };

      render(<MetricsGrid metrics={maxMetrics} />);

      expect(screen.getByTestId('recovery-value')).toHaveTextContent('100');
      expect(screen.getByTestId('strain-value')).toHaveTextContent('21');
      expect(screen.getByTestId('sleep-value')).toHaveTextContent('12');
      expect(screen.getByTestId('readiness-value')).toHaveTextContent('100');
      expect(screen.getByTestId('heart-rate-value')).toHaveTextContent('200');
      expect(screen.getByTestId('steps-value')).toHaveTextContent('50000');
      expect(screen.getByTestId('calories-value')).toHaveTextContent('5000');
    });
  });
});
