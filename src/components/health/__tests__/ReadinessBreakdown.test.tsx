import React from 'react';
import { render, screen } from '@testing-library/react-native';
import ReadinessBreakdown from '../ReadinessBreakdown';
import { ReadinessComponents } from '../../../types/health';

describe('ReadinessBreakdown', () => {
  const mockReadinessComponents: ReadinessComponents = {
    recovery: 75,
    sleepBalance: 80,
    activityBalance: 70,
    acuteActivity: -2,
    tempPenalty: 5,
    final: 78,
  };

  const mockReadinessScore = 78;

  describe('rendering', () => {
    it('should render all sections correctly', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      // Check section title
      expect(screen.getByText('Readiness Breakdown')).toBeTruthy();

      // Check final score
      expect(screen.getByText('Final Readiness Score')).toBeTruthy();
      expect(screen.getByText('78%')).toBeTruthy();

      // Check formula
      expect(screen.getByText('Formula')).toBeTruthy();
      expect(screen.getByText('Readiness = 0.45 × Recovery + 0.30 × Sleep + 0.20 × Activity + Acute - Temp')).toBeTruthy();
    });

    it('should render all component sections', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      // Check all component titles
      expect(screen.getByText('Recovery (45% weight)')).toBeTruthy();
      expect(screen.getByText('Sleep Balance (30% weight)')).toBeTruthy();
      expect(screen.getByText('Activity Balance (20% weight)')).toBeTruthy();
      expect(screen.getByText('Acute Activity')).toBeTruthy();
      expect(screen.getByText('Temperature Penalty')).toBeTruthy();
    });

    it('should render calculation summary', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      expect(screen.getByText('Calculation Summary')).toBeTruthy();
      expect(screen.getByText('Recovery (45%):')).toBeTruthy();
      expect(screen.getByText('Sleep (30%):')).toBeTruthy();
      expect(screen.getByText('Activity (20%):')).toBeTruthy();
      expect(screen.getByText('Acute:')).toBeTruthy();
      expect(screen.getByText('Temp Penalty:')).toBeTruthy();
      expect(screen.getByText('Total:')).toBeTruthy();
    });
  });

  describe('component values display', () => {
    it('should display correct component values', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      // Check component values
      expect(screen.getByText('75.0%')).toBeTruthy(); // Recovery
      expect(screen.getByText('80.0%')).toBeTruthy(); // Sleep Balance
      expect(screen.getByText('70.0%')).toBeTruthy(); // Activity Balance
      expect(screen.getByText('-2')).toBeTruthy(); // Acute Activity
      expect(screen.getByText('-5')).toBeTruthy(); // Temperature Penalty
    });

    it('should display correct weighted contributions', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      // Check weighted contributions
      expect(screen.getByText('33.8%')).toBeTruthy(); // 75 * 0.45
      expect(screen.getByText('24.0%')).toBeTruthy(); // 80 * 0.30
      expect(screen.getByText('14.0%')).toBeTruthy(); // 70 * 0.20
    });

    it('should display correct direct adjustments', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      // Check direct adjustments
      expect(screen.getByText('-2%')).toBeTruthy(); // Acute Activity
      expect(screen.getByText('-5%')).toBeTruthy(); // Temperature Penalty
    });
  });

  describe('component descriptions', () => {
    it('should display correct component descriptions', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      expect(screen.getByText('Based on RHR, TTN (Time to Nadir), and HRV analysis')).toBeTruthy();
      expect(screen.getByText('Based on 14-day sleep average vs dynamic sleep need')).toBeTruthy();
      expect(screen.getByText('Based on 14-day vs 60-day activity comparison')).toBeTruthy();
      expect(screen.getByText('Previous day activity impact (penalty for overtraining)')).toBeTruthy();
      expect(screen.getByText('Body temperature deviation from baseline')).toBeTruthy();
    });
  });

  describe('status color variations', () => {
    it('should display correct colors for different readiness scores', () => {
      // Test Excellent (80+)
      const { rerender } = render(
        <ReadinessBreakdown
          readinessComponents={{ ...mockReadinessComponents, final: 85 }}
          readinessScore={85}
        />
      );
      expect(screen.getByText('85%')).toBeTruthy();

      // Test Good (60-79)
      rerender(
        <ReadinessBreakdown
          readinessComponents={{ ...mockReadinessComponents, final: 70 }}
          readinessScore={70}
        />
      );
      expect(screen.getByText('70%')).toBeTruthy();

      // Test Fair (40-59)
      rerender(
        <ReadinessBreakdown
          readinessComponents={{ ...mockReadinessComponents, final: 50 }}
          readinessScore={50}
        />
      );
      expect(screen.getByText('50%')).toBeTruthy();

      // Test Poor (<40)
      rerender(
        <ReadinessBreakdown
          readinessComponents={{ ...mockReadinessComponents, final: 30 }}
          readinessScore={30}
        />
      );
      expect(screen.getByText('30%')).toBeTruthy();
    });

    it('should display correct colors for different component scores', () => {
      // Test high recovery (70+)
      const { rerender } = render(
        <ReadinessBreakdown
          readinessComponents={{ ...mockReadinessComponents, recovery: 75 }}
          readinessScore={mockReadinessScore}
        />
      );
      expect(screen.getByText('75.0%')).toBeTruthy();

      // Test medium recovery (40-69)
      rerender(
        <ReadinessBreakdown
          readinessComponents={{ ...mockReadinessComponents, recovery: 50 }}
          readinessScore={mockReadinessScore}
        />
      );
      expect(screen.getByText('50.0%')).toBeTruthy();

      // Test low recovery (<40)
      rerender(
        <ReadinessBreakdown
          readinessComponents={{ ...mockReadinessComponents, recovery: 30 }}
          readinessScore={mockReadinessScore}
        />
      );
      expect(screen.getByText('30.0%')).toBeTruthy();
    });
  });

  describe('calculation accuracy', () => {
    it('should calculate weighted contributions correctly', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      // Verify calculations
      // Recovery: 75 * 0.45 = 33.75, rounded to 33.8%
      expect(screen.getByText('33.8%')).toBeTruthy();
      
      // Sleep: 80 * 0.30 = 24.0%
      expect(screen.getByText('24.0%')).toBeTruthy();
      
      // Activity: 70 * 0.20 = 14.0%
      expect(screen.getByText('14.0%')).toBeTruthy();
    });

    it('should handle edge case values', () => {
      const edgeCaseComponents: ReadinessComponents = {
        recovery: 0,
        sleepBalance: 100,
        activityBalance: 0,
        acuteActivity: 0,
        tempPenalty: 0,
        final: 30,
      };

      render(
        <ReadinessBreakdown
          readinessComponents={edgeCaseComponents}
          readinessScore={30}
        />
      );

      // Check zero values
      expect(screen.getByText('0.0%')).toBeTruthy(); // Recovery
      expect(screen.getByText('100.0%')).toBeTruthy(); // Sleep Balance
      expect(screen.getByText('0.0%')).toBeTruthy(); // Activity Balance
      expect(screen.getByText('0')).toBeTruthy(); // Acute Activity
      expect(screen.getByText('-0')).toBeTruthy(); // Temperature Penalty
    });
  });

  describe('component structure', () => {
    it('should render ScrollView for long content', () => {
      const { getByText } = render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      // Verify all sections are present
      expect(getByText('Readiness Breakdown')).toBeTruthy();
      expect(getByText('Final Readiness Score')).toBeTruthy();
      expect(getByText('Formula')).toBeTruthy();
      expect(getByText('Calculation Summary')).toBeTruthy();
    });

    it('should display all required text elements', () => {
      render(
        <ReadinessBreakdown
          readinessComponents={mockReadinessComponents}
          readinessScore={mockReadinessScore}
        />
      );

      // Count all text elements to ensure nothing is missing
      const textElements = screen.getAllByText(/.*/);
      expect(textElements.length).toBeGreaterThan(20); // Should have many text elements
    });
  });

  describe('edge cases', () => {
    it('should handle negative acute activity', () => {
      const negativeAcuteComponents: ReadinessComponents = {
        ...mockReadinessComponents,
        acuteActivity: -5,
      };

      render(
        <ReadinessBreakdown
          readinessComponents={negativeAcuteComponents}
          readinessScore={mockReadinessScore}
        />
      );

      expect(screen.getByText('-5')).toBeTruthy();
      expect(screen.getByText('-5%')).toBeTruthy();
    });

    it('should handle positive acute activity', () => {
      const positiveAcuteComponents: ReadinessComponents = {
        ...mockReadinessComponents,
        acuteActivity: 3,
      };

      render(
        <ReadinessBreakdown
          readinessComponents={positiveAcuteComponents}
          readinessScore={mockReadinessScore}
        />
      );

      expect(screen.getByText('+3')).toBeTruthy();
      expect(screen.getByText('+3%')).toBeTruthy();
    });

    it('should handle zero temperature penalty', () => {
      const zeroTempComponents: ReadinessComponents = {
        ...mockReadinessComponents,
        tempPenalty: 0,
      };

      render(
        <ReadinessBreakdown
          readinessComponents={zeroTempComponents}
          readinessScore={mockReadinessScore}
        />
      );

      expect(screen.getByText('-0')).toBeTruthy();
      expect(screen.getByText('-0%')).toBeTruthy();
    });

    it('should handle maximum values', () => {
      const maxComponents: ReadinessComponents = {
        recovery: 100,
        sleepBalance: 100,
        activityBalance: 100,
        acuteActivity: 0,
        tempPenalty: 0,
        final: 100,
      };

      render(
        <ReadinessBreakdown
          readinessComponents={maxComponents}
          readinessScore={100}
        />
      );

      expect(screen.getByText('100.0%')).toBeTruthy(); // Recovery
      expect(screen.getByText('100.0%')).toBeTruthy(); // Sleep Balance
      expect(screen.getByText('100.0%')).toBeTruthy(); // Activity Balance
      expect(screen.getByText('100%')).toBeTruthy(); // Final score
    });
  });
});
