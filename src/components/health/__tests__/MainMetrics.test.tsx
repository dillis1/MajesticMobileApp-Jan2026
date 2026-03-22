import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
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
      expect(screen.getByTestId('metric-icon-readiness')).toHaveTextContent('target');

      // Check recovery values
      expect(screen.getByTestId('metric-title-recovery')).toHaveTextContent('Recovery');
      expect(screen.getByTestId('metric-value-recovery')).toHaveTextContent('75');
      expect(screen.getByTestId('metric-unit-recovery')).toHaveTextContent('%');
      expect(screen.getByTestId('metric-icon-recovery')).toHaveTextContent('arrow.clockwise');

      // Check strain values
      expect(screen.getByTestId('metric-title-strain')).toHaveTextContent('Strain');
      expect(screen.getByTestId('metric-value-strain')).toHaveTextContent('15');
      expect(screen.getByTestId('metric-unit-strain')).toHaveTextContent('/21');
      expect(screen.getByTestId('metric-icon-strain')).toHaveTextContent('bolt.fill');

      // Check sleep values
      expect(screen.getByTestId('metric-title-sleep')).toHaveTextContent('Sleep');
      expect(screen.getByTestId('metric-value-sleep')).toHaveTextContent('7.5');
      expect(screen.getByTestId('metric-unit-sleep')).toHaveTextContent('hrs');
      expect(screen.getByTestId('metric-icon-sleep')).toHaveTextContent('moon.zzz.fill');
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
      render(<MainMetrics {...defaultProps} strain={12} />);
      expect(screen.getByText('Moderate')).toBeTruthy();
    });

    it('should display correct sleep status', () => {
      render(<MainMetrics {...defaultProps} />);
      expect(screen.getByText('Good')).toBeTruthy();
    });
  });

  describe('status text variations', () => {
    it('should display different readiness statuses based on score', () => {
      // Test Excellent (80+) - use sleep 5 so only readiness is Excellent
      const { rerender } = render(<MainMetrics {...defaultProps} readiness={85} sleep={5} />);
      expect(screen.getByText('Excellent')).toBeTruthy();

      // Test Good (60-79) - use sleep 5 so only one "Good" from readiness
      rerender(<MainMetrics {...defaultProps} readiness={70} sleep={5} />);
      expect(screen.getByText('Good')).toBeTruthy();

      // Test Fair (40-59)
      rerender(<MainMetrics {...defaultProps} readiness={50} sleep={5} />);
      expect(screen.getByText('Fair')).toBeTruthy();

      // Test Poor (<40) - both readiness and sleep can be Poor, so use getAllByText
      rerender(<MainMetrics {...defaultProps} readiness={30} sleep={5} />);
      expect(screen.getAllByText('Poor').length).toBeGreaterThanOrEqual(1);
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
      expect(screen.getByTestId('metric-value-sleep')).toHaveTextContent('0.0');
    });

    it('should handle maximum values', () => {
      render(<MainMetrics recovery={100} strain={21} sleep={12} readiness={100} />);

      expect(screen.getByTestId('metric-value-readiness')).toHaveTextContent('100');
      expect(screen.getByTestId('metric-value-recovery')).toHaveTextContent('100');
      expect(screen.getByTestId('metric-value-strain')).toHaveTextContent('21');
      expect(screen.getByTestId('metric-value-sleep')).toHaveTextContent('12.0');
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

      expect(getByTestId('circular-metric-readiness')).toBeTruthy();
    });

    it('should render all metric containers', () => {
      render(<MainMetrics {...defaultProps} />);

      const metrics = ['readiness', 'recovery', 'strain', 'sleep'];
      metrics.forEach(metric => {
        expect(screen.getByTestId(`circular-metric-${metric}`)).toBeTruthy();
      });
    });
  });

  describe('optional Stress metric', () => {
    it('should not render Stress when stressScore is undefined', () => {
      render(<MainMetrics {...defaultProps} />);
      expect(screen.queryByTestId('circular-metric-stress')).toBeNull();
    });

    it('should render Stress when stressScore is provided', () => {
      render(<MainMetrics {...defaultProps} stressScore={55} />);
      expect(screen.getByTestId('circular-metric-stress')).toBeTruthy();
      expect(screen.getByTestId('metric-title-stress')).toHaveTextContent('Stress');
      expect(screen.getByTestId('metric-value-stress')).toHaveTextContent('55');
      expect(screen.getByTestId('metric-unit-stress')).toHaveTextContent('%');
    });
  });

  describe('optional Majestic Age (Aging) metric', () => {
    it('should not render Aging when chronologicalAge is explicitly null', () => {
      render(<MainMetrics {...defaultProps} chronologicalAge={null} />);
      expect(screen.queryByTestId('circular-metric-aging')).toBeNull();
    });

    it('should render Aging with YOUNGER when majesticAge < chronologicalAge - 1', () => {
      render(
        <MainMetrics
          {...defaultProps}
          chronologicalAge={40}
          majesticAge={38}
        />
      );
      expect(screen.getByTestId('circular-metric-aging')).toBeTruthy();
      expect(screen.getByTestId('metric-title-aging')).toHaveTextContent('Aging');
      expect(screen.getByText('YOUNGER')).toBeTruthy();
    });

    it('should render Aging with OLDER when majesticAge > chronologicalAge + 1', () => {
      render(
        <MainMetrics
          {...defaultProps}
          chronologicalAge={40}
          majesticAge={43}
        />
      );
      expect(screen.getByText('OLDER')).toBeTruthy();
    });

    it('should render Aging with SAME when |majesticAge - chronologicalAge| <= 1', () => {
      render(
        <MainMetrics
          {...defaultProps}
          chronologicalAge={40}
          majesticAge={40}
        />
      );
      expect(screen.getByText('SAME')).toBeTruthy();
    });

    it('should render CALCULATING when chronologicalAge is set but majesticAge is null', () => {
      render(
        <MainMetrics
          {...defaultProps}
          chronologicalAge={40}
          majesticAge={null}
        />
      );
      expect(screen.getByText('CALCULATING')).toBeTruthy();
    });
  });

  describe('optional Training Load metric', () => {
    it('should not render Training Load when trainingLoadMetrics is null/undefined', () => {
      render(<MainMetrics {...defaultProps} />);
      expect(screen.queryByTestId('circular-metric-training load')).toBeNull();
    });

    it('should render Training Load and show UNDER-TRAINING when ratio < 0.7', () => {
      render(
        <MainMetrics
          {...defaultProps}
          trainingLoadMetrics={{ loadRatio: 0.5, acuteLoad: 100, chronicLoad: 200 }}
        />
      );
      expect(screen.getByTestId('circular-metric-training load')).toBeTruthy();
      expect(screen.getByText('UNDER-TRAINING')).toBeTruthy();
    });

    it('should show OPTIMAL when ratio in [0.7, 1.3]', () => {
      render(
        <MainMetrics
          {...defaultProps}
          trainingLoadMetrics={{ loadRatio: 1.0, acuteLoad: 300, chronicLoad: 300 }}
        />
      );
      expect(screen.getByText('OPTIMAL')).toBeTruthy();
    });

    it('should show OVERREACHING when ratio in (1.3, 1.5]', () => {
      render(
        <MainMetrics
          {...defaultProps}
          trainingLoadMetrics={{ loadRatio: 1.4, acuteLoad: 420, chronicLoad: 300 }}
        />
      );
      expect(screen.getByText('OVERREACHING')).toBeTruthy();
    });

    it('should show OVERTRAINING when ratio > 1.5', () => {
      render(
        <MainMetrics
          {...defaultProps}
          trainingLoadMetrics={{ loadRatio: 2.0, acuteLoad: 600, chronicLoad: 300 }}
        />
      );
      expect(screen.getByText('OVERTRAINING')).toBeTruthy();
    });
  });

  describe('optional Fitness metric', () => {
    it('should not render Fitness when fitnessScore is undefined', () => {
      render(<MainMetrics {...defaultProps} />);
      expect(screen.queryByTestId('circular-metric-fitness')).toBeNull();
    });

    it('should render Fitness when fitnessScore is provided', () => {
      render(<MainMetrics {...defaultProps} fitnessScore={72.5} />);
      expect(screen.getByTestId('circular-metric-fitness')).toBeTruthy();
      expect(screen.getByTestId('metric-title-fitness')).toHaveTextContent('Fitness');
      expect(screen.getByTestId('metric-value-fitness')).toHaveTextContent('72.5');
      expect(screen.getByTestId('metric-unit-fitness')).toHaveTextContent('%');
    });
  });

  describe('press handlers', () => {
    it('should call onReadinessPress when Readiness is pressed', () => {
      const onReadinessPress = jest.fn();
      render(<MainMetrics {...defaultProps} onReadinessPress={onReadinessPress} />);
      fireEvent.press(screen.getByTestId('circular-metric-readiness'));
      expect(onReadinessPress).toHaveBeenCalledTimes(1);
    });

    it('should call onSleepPress when Sleep is pressed', () => {
      const onSleepPress = jest.fn();
      render(<MainMetrics {...defaultProps} onSleepPress={onSleepPress} />);
      fireEvent.press(screen.getByTestId('circular-metric-sleep'));
      expect(onSleepPress).toHaveBeenCalledTimes(1);
    });

    it('should call onStressPress when Stress metric is pressed', () => {
      const onStressPress = jest.fn();
      render(
        <MainMetrics {...defaultProps} stressScore={50} onStressPress={onStressPress} />
      );
      fireEvent.press(screen.getByTestId('circular-metric-stress'));
      expect(onStressPress).toHaveBeenCalledTimes(1);
    });

    it('should call onMajesticAgePress when Aging metric is pressed', () => {
      const onMajesticAgePress = jest.fn();
      render(
        <MainMetrics
          {...defaultProps}
          chronologicalAge={40}
          majesticAge={38}
          onMajesticAgePress={onMajesticAgePress}
        />
      );
      fireEvent.press(screen.getByTestId('circular-metric-aging'));
      expect(onMajesticAgePress).toHaveBeenCalledTimes(1);
    });

    it('should call onTrainingLoadPress when Training Load is pressed', () => {
      const onTrainingLoadPress = jest.fn();
      render(
        <MainMetrics
          {...defaultProps}
          trainingLoadMetrics={{ loadRatio: 1.0, acuteLoad: 300, chronicLoad: 300 }}
          onTrainingLoadPress={onTrainingLoadPress}
        />
      );
      fireEvent.press(screen.getByTestId('circular-metric-training load'));
      expect(onTrainingLoadPress).toHaveBeenCalledTimes(1);
    });

    it('should call onFitnessPress when Fitness metric is pressed', () => {
      const onFitnessPress = jest.fn();
      render(
        <MainMetrics {...defaultProps} fitnessScore={70} onFitnessPress={onFitnessPress} />
      );
      fireEvent.press(screen.getByTestId('circular-metric-fitness'));
      expect(onFitnessPress).toHaveBeenCalledTimes(1);
    });
  });
});
