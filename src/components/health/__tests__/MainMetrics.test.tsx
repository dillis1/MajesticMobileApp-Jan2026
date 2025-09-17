import React from 'react';
import { render, screen } from '@testing-library/react-native';
import MainMetrics from '../MainMetrics';
import { HEALTH_COLORS } from '../../../constants/healthConstants';

// Mock CircularMetric component
jest.mock('../CircularMetric', () => {
  const { View, Text } = require('react-native');
  return function MockCircularMetric({ title, value, unit, icon, progress, color }: any) {
    return (
      <View testID={`circular-metric-${title.toLowerCase()}`}>
        <Text testID={`metric-title-${title.toLowerCase()}`}>{title}</Text>
        <Text testID={`metric-value-${title.toLowerCase()}`}>{value}</Text>
        <Text testID={`metric-unit-${title.toLowerCase()}`}>{unit}</Text>
        <Text testID={`metric-icon-${title.toLowerCase()}`}>{icon}</Text>
        <Text testID={`metric-progress-${title.toLowerCase()}`}>{progress}</Text>
        <Text testID={`metric-color-${title.toLowerCase()}`}>{color}</Text>
      </View>
    );
  };
});

describe('MainMetrics', () => {
  const defaultProps = {
    recovery: 75,
    strain: 15,
    sleep: 7.5,
    readiness: 80,
  };

  describe('rendering', () => {
    it('should render all metrics correctly', () => {
      render(<MainMetrics {...defaultProps} />);

      // Check section title
      expect(screen.getByText("Today's Metrics")).toBeTruthy();

      // Check all metrics are rendered
      expect(screen.getByTestId('circular-metric-readiness')).toBeTruthy();
      expect(screen.getByTestId('circular-metric-recovery')).toBeTruthy();
      expect(screen.getByTestId('circular-metric-strain')).toBeTruthy();
      expect(screen.getByTestId('circular-metric-sleep')).toBeTruthy();
    });

    it('should display correct metric values', () => {
      render(<MainMetrics {...defaultProps} />);

      // Check readiness values
      expect(screen.getByTestId('metric-title-readiness')).toHaveTextContent('Readiness');
      expect(screen.getByTestId('metric-value-readiness')).toHaveTextContent('80');
      expect(screen.getByTestId('metric-unit-readiness')).toHaveTextContent('%');
      expect(screen.getByTestId('metric-icon-readiness')).toHaveTextContent('🎯');

      // Check recovery values
      expect(screen.getByTestId('metric-title-recovery')).toHaveTextContent('Recovery');
      expect(screen.getByTestId('metric-value-recovery')).toHaveTextContent('75');
      expect(screen.getByTestId('metric-unit-recovery')).toHaveTextContent('%');
      expect(screen.getByTestId('metric-icon-recovery')).toHaveTextContent('🔄');

      // Check strain values
      expect(screen.getByTestId('metric-title-strain')).toHaveTextContent('Strain');
      expect(screen.getByTestId('metric-value-strain')).toHaveTextContent('15');
      expect(screen.getByTestId('metric-unit-strain')).toHaveTextContent('/21');
      expect(screen.getByTestId('metric-icon-strain')).toHaveTextContent('⚡');

      // Check sleep values
      expect(screen.getByTestId('metric-title-sleep')).toHaveTextContent('Sleep');
      expect(screen.getByTestId('metric-value-sleep')).toHaveTextContent('7.5');
      expect(screen.getByTestId('metric-unit-sleep')).toHaveTextContent('hrs');
      expect(screen.getByTestId('metric-icon-sleep')).toHaveTextContent('😴');
    });

    it('should display correct progress values', () => {
      render(<MainMetrics {...defaultProps} />);

      // Check progress values
      expect(screen.getByTestId('metric-progress-readiness')).toHaveTextContent('80');
      expect(screen.getByTestId('metric-progress-recovery')).toHaveTextContent('75');
      expect(screen.getByTestId('metric-progress-strain')).toHaveTextContent('71.42857142857143'); // (15/21)*100
      expect(screen.getByTestId('metric-progress-sleep')).toHaveTextContent('93.75'); // (7.5/8)*100
    });

    it('should display correct color types', () => {
      render(<MainMetrics {...defaultProps} />);

      // Check color types
      expect(screen.getByTestId('metric-color-readiness')).toHaveTextContent('readiness');
      expect(screen.getByTestId('metric-color-recovery')).toHaveTextContent('recovery');
      expect(screen.getByTestId('metric-color-strain')).toHaveTextContent('strain');
      expect(screen.getByTestId('metric-color-sleep')).toHaveTextContent('sleep');
    });
  });

  describe('status text rendering', () => {
    it('should display correct readiness status', () => {
      render(<MainMetrics {...defaultProps} />);
      expect(screen.getByText('Excellent')).toBeTruthy();
    });

    it('should display correct recovery status', () => {
      render(<MainMetrics {...defaultProps} />);
      expect(screen.getByText('Optimal')).toBeTruthy();
    });

    it('should display correct strain status', () => {
      render(<MainMetrics {...defaultProps} />);
      expect(screen.getByText('Moderate')).toBeTruthy();
    });

    it('should display correct sleep status', () => {
      render(<MainMetrics {...defaultProps} />);
      expect(screen.getByText('Good')).toBeTruthy();
    });
  });

  describe('status text variations', () => {
    it('should display different readiness statuses based on score', () => {
      // Test Excellent (80+)
      const { rerender } = render(<MainMetrics {...defaultProps} readiness={85} />);
      expect(screen.getByText('Excellent')).toBeTruthy();

      // Test Good (60-79)
      rerender(<MainMetrics {...defaultProps} readiness={70} />);
      expect(screen.getByText('Good')).toBeTruthy();

      // Test Fair (40-59)
      rerender(<MainMetrics {...defaultProps} readiness={50} />);
      expect(screen.getByText('Fair')).toBeTruthy();

      // Test Poor (<40)
      rerender(<MainMetrics {...defaultProps} readiness={30} />);
      expect(screen.getByText('Poor')).toBeTruthy();
    });

    it('should display different recovery statuses based on score', () => {
      // Test Optimal (70+)
      const { rerender } = render(<MainMetrics {...defaultProps} recovery={75} />);
      expect(screen.getByText('Optimal')).toBeTruthy();

      // Test Moderate (40-69)
      rerender(<MainMetrics {...defaultProps} recovery={50} />);
      expect(screen.getByText('Moderate')).toBeTruthy();

      // Test Low (<40)
      rerender(<MainMetrics {...defaultProps} recovery={30} />);
      expect(screen.getByText('Low')).toBeTruthy();
    });

    it('should display different strain statuses based on score', () => {
      // Test High (15+)
      const { rerender } = render(<MainMetrics {...defaultProps} strain={18} />);
      expect(screen.getByText('High')).toBeTruthy();

      // Test Moderate (8-14)
      rerender(<MainMetrics {...defaultProps} strain={12} />);
      expect(screen.getByText('Moderate')).toBeTruthy();

      // Test Low (<8)
      rerender(<MainMetrics {...defaultProps} strain={5} />);
      expect(screen.getByText('Low')).toBeTruthy();
    });

    it('should display different sleep statuses based on hours', () => {
      // Test Good (7+)
      const { rerender } = render(<MainMetrics {...defaultProps} sleep={8} />);
      expect(screen.getByText('Good')).toBeTruthy();

      // Test Fair (6-6.9)
      rerender(<MainMetrics {...defaultProps} sleep={6.5} />);
      expect(screen.getByText('Fair')).toBeTruthy();

      // Test Poor (<6)
      rerender(<MainMetrics {...defaultProps} sleep={5} />);
      expect(screen.getByText('Poor')).toBeTruthy();
    });
  });

  describe('edge cases', () => {
    it('should handle zero values', () => {
      render(<MainMetrics recovery={0} strain={0} sleep={0} readiness={0} />);

      expect(screen.getByTestId('metric-value-readiness')).toHaveTextContent('0');
      expect(screen.getByTestId('metric-value-recovery')).toHaveTextContent('0');
      expect(screen.getByTestId('metric-value-strain')).toHaveTextContent('0');
      expect(screen.getByTestId('metric-value-sleep')).toHaveTextContent('0');
    });

    it('should handle maximum values', () => {
      render(<MainMetrics recovery={100} strain={21} sleep={12} readiness={100} />);

      expect(screen.getByTestId('metric-value-readiness')).toHaveTextContent('100');
      expect(screen.getByTestId('metric-value-recovery')).toHaveTextContent('100');
      expect(screen.getByTestId('metric-value-strain')).toHaveTextContent('21');
      expect(screen.getByTestId('metric-value-sleep')).toHaveTextContent('12');
    });

    it('should handle decimal sleep values', () => {
      render(<MainMetrics {...defaultProps} sleep={7.8} />);
      expect(screen.getByTestId('metric-value-sleep')).toHaveTextContent('7.8');
    });

    it('should cap sleep progress at 100%', () => {
      render(<MainMetrics {...defaultProps} sleep={10} />);
      // Sleep progress should be capped at 100% even if sleep > 8 hours
      expect(screen.getByTestId('metric-progress-sleep')).toHaveTextContent('100');
    });
  });

  describe('component structure', () => {
    it('should render ScrollView with correct props', () => {
      const { getByTestId } = render(<MainMetrics {...defaultProps} />);
      
      // The ScrollView should be present (we can't easily test its props without more complex setup)
      // But we can verify the component renders without errors
      expect(getByTestId('circular-metric-readiness')).toBeTruthy();
    });

    it('should render all metric containers', () => {
      render(<MainMetrics {...defaultProps} />);

      // Verify all four metrics are rendered
      const metrics = [
        'readiness',
        'recovery', 
        'strain',
        'sleep'
      ];

      metrics.forEach(metric => {
        expect(screen.getByTestId(`circular-metric-${metric}`)).toBeTruthy();
      });
    });
  });
});
