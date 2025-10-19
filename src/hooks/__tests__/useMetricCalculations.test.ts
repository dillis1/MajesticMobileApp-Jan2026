import { renderHook } from '@testing-library/react-hooks';
import { useMetricCalculations } from '../useMetricCalculations';

describe('useMetricCalculations', () => {
  const defaultProps = {
    recovery: 75,
    strain: 12,
    sleep: 7.5,
    readiness: 80,
    stressScore: 60,
  };

  it('should return correct calculations for all metrics', () => {
    const { result } = renderHook(() => useMetricCalculations(defaultProps));

    expect(result.current).toHaveProperty('calculations');
    expect(result.current).toHaveProperty('strainProgress');
    expect(result.current).toHaveProperty('sleepProgress');

    expect(result.current.calculations.recovery.status).toBe('Optimal');
    expect(result.current.calculations.strain.status).toBe('Moderate');
    expect(result.current.calculations.readiness.status).toBe('Excellent');
    expect(result.current.calculations.sleep.status).toBe('Good');
    expect(result.current.calculations.stress.status).toBe('Engaged');
  });

  it('should calculate strain progress correctly', () => {
    const { result } = renderHook(() => useMetricCalculations({
      ...defaultProps,
      strain: 15,
    }));

    // Strain progress should be (strain / 21) * 100
    const expectedProgress = (15 / 21) * 100;
    expect(result.current.strainProgress).toBeCloseTo(expectedProgress, 2);
  });

  it('should calculate sleep progress correctly', () => {
    const { result } = renderHook(() => useMetricCalculations({
      ...defaultProps,
      sleep: 6,
    }));

    // Sleep progress should be min((sleep / 8) * 100, 100)
    const expectedProgress = Math.min((6 / 8) * 100, 100);
    expect(result.current.sleepProgress).toBeCloseTo(expectedProgress, 2);
  });

  it('should cap sleep progress at 100%', () => {
    const { result } = renderHook(() => useMetricCalculations({
      ...defaultProps,
      sleep: 10, // More than 8 hours
    }));

    expect(result.current.sleepProgress).toBe(100);
  });

  it('should handle undefined stress score', () => {
    const { result } = renderHook(() => useMetricCalculations({
      ...defaultProps,
      stressScore: undefined,
    }));

    expect(result.current.calculations.stress.status).toBe('N/A');
  });

  it('should memoize calculations correctly', () => {
    const { result, rerender } = renderHook(
      (props) => useMetricCalculations(props),
      { initialProps: defaultProps }
    );

    const firstCalculations = result.current.calculations;
    
    // Rerender with same props
    rerender(defaultProps);
    
    // Should return same object reference due to memoization
    expect(result.current.calculations).toBe(firstCalculations);
  });

  it('should recalculate when props change', () => {
    const { result, rerender } = renderHook(
      (props) => useMetricCalculations(props),
      { initialProps: defaultProps }
    );

    const firstCalculations = result.current.calculations;
    
    // Rerender with different props
    rerender({
      ...defaultProps,
      recovery: 85,
    });
    
    // Should return different object reference
    expect(result.current.calculations).not.toBe(firstCalculations);
    expect(result.current.calculations.recovery.status).toBe('Optimal');
  });

  it('should handle edge case values', () => {
    const edgeCaseProps = {
      recovery: 0,
      strain: 0,
      sleep: 0,
      readiness: 0,
      stressScore: 0,
    };

    const { result } = renderHook(() => useMetricCalculations(edgeCaseProps));

    expect(result.current.calculations.recovery.status).toBe('Low');
    expect(result.current.calculations.strain.status).toBe('Low');
    expect(result.current.calculations.readiness.status).toBe('Poor');
    expect(result.current.calculations.sleep.status).toBe('Poor');
    expect(result.current.calculations.stress.status).toBe('Recovered');
  });

  it('should handle maximum values', () => {
    const maxProps = {
      recovery: 100,
      strain: 21,
      sleep: 12,
      readiness: 100,
      stressScore: 100,
    };

    const { result } = renderHook(() => useMetricCalculations(maxProps));

    expect(result.current.calculations.recovery.status).toBe('Optimal');
    expect(result.current.calculations.strain.status).toBe('High');
    expect(result.current.calculations.readiness.status).toBe('Excellent');
    expect(result.current.calculations.sleep.status).toBe('Good');
    expect(result.current.calculations.stress.status).toBe('Stressed');
    expect(result.current.strainProgress).toBe(100);
    expect(result.current.sleepProgress).toBe(100);
  });
});

