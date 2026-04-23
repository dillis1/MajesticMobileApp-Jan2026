jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  multiRemove: jest.fn(),
}));

import { classifyMetric } from '../useBiomarkerClassification';
import type { MetricReferenceEntry, MetricRow } from '../../types/labs';

const REF: MetricReferenceEntry[] = [
  {
    metric: 'Vitamin D',
    optimal: { min: 40, max: 80 },
    normal: { min: 30, max: 100 },
  },
  {
    metric: 'Fasting Glucose',
    normal: { min: 70, max: 99 },
  },
];

function m(partial: Partial<MetricRow>): MetricRow {
  return {
    id: 1,
    metric_name: '',
    value: 0,
    unit: null,
    reference_range: null,
    test_date: null,
    category: null,
    system_id: null,
    source: null,
    ...partial,
  };
}

describe('classifyMetric', () => {
  it('returns unclassified when no reference entry', () => {
    expect(classifyMetric(m({ metric_name: 'Unknown', value: 10 }), REF)).toBe(
      'unclassified',
    );
  });

  it('returns unclassified for non-numeric value', () => {
    expect(classifyMetric(m({ metric_name: 'Vitamin D', value: 'n/a' }), REF)).toBe(
      'unclassified',
    );
  });

  it('optimal when inside optimal range', () => {
    expect(classifyMetric(m({ metric_name: 'Vitamin D', value: 60 }), REF)).toBe(
      'optimal',
    );
  });

  it('moderate when outside optimal but inside normal', () => {
    expect(classifyMetric(m({ metric_name: 'Vitamin D', value: 35 }), REF)).toBe(
      'moderate',
    );
  });

  it('attention when outside normal', () => {
    expect(classifyMetric(m({ metric_name: 'Vitamin D', value: 200 }), REF)).toBe(
      'attention',
    );
  });

  it('matches case-insensitively via metric_name', () => {
    expect(classifyMetric(m({ metric_name: 'vitamin d', value: 60 }), REF)).toBe(
      'optimal',
    );
  });

  it('uses standard_name when provided', () => {
    expect(
      classifyMetric(
        m({ metric_name: 'Vit. D 25-OH', standard_name: 'Vitamin D', value: 60 }),
        REF,
      ),
    ).toBe('optimal');
  });

  it('normal-only range: in range → optimal, out of range → attention', () => {
    expect(classifyMetric(m({ metric_name: 'Fasting Glucose', value: 85 }), REF)).toBe(
      'optimal',
    );
    expect(classifyMetric(m({ metric_name: 'Fasting Glucose', value: 150 }), REF)).toBe(
      'attention',
    );
  });

  it('accepts numeric strings', () => {
    expect(classifyMetric(m({ metric_name: 'Vitamin D', value: '60' }), REF)).toBe(
      'optimal',
    );
  });
});
