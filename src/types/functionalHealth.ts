import { Colors } from '../constants/designTokens';

export type HealthAreaStatus = 'Good' | 'Attention' | 'No Data';

// Type-only. Server-returned order is authoritative; do not iterate for rendering.
export const AREA_NAMES = [
  'Cognition',
  'Endurance',
  'Fitness',
  'Gut Health',
  'Hormone Balance',
  'Inflammation',
  'Metabolism',
  'Recovery',
  'Sleep',
] as const;

export type AreaName = typeof AREA_NAMES[number];

export interface HealthAreaMetricLite {
  name: string;
  value: number | null;
  unit: string | null;
  reference_range: string | null;
  test_date: string | null;
  has_data: boolean;
  is_out_of_range: boolean;
}

export interface HealthAreaSummary {
  name: string;
  metrics: HealthAreaMetricLite[];
  status: HealthAreaStatus;
}

export interface HealthAreasResponse {
  areas: HealthAreaSummary[];
}

export interface SupportingEvidence {
  name: string;
  value: string | number | null;
  unit: string | null;
  is_outlier: boolean;
  is_key: boolean;
  test_date: string | null;
  reference_range: string | null;
  status: 'out_of_range' | 'in_range';
}

export interface AreaSummaryView {
  one_line_summary: string;
  key_drivers_short: string[];
  actions: string[];
}

export interface HealthAreaDetail {
  area: string;
  status: HealthAreaStatus;
  has_data: boolean;
  key_drivers: string[];
  supporting_evidence: SupportingEvidence[];
  missing_metrics: string[];
  ai_summary: string | null;
  ai_explanation: string | null;
  ai_generated_at: string | null;
  ai_loading: boolean;
  area_summary_view?: AreaSummaryView | null;
}

export interface GenerateSummaryResponse {
  summary: string;
  key_drivers: string[];
  severity_note: 'none' | 'mild' | 'moderate' | 'significant';
  explanation: string;
  area_summary_view?: AreaSummaryView | null;
}

interface StatusStyle {
  fg: string;
  bg: string;
  border: string;
}

export const STATUS_COLORS: Record<HealthAreaStatus, StatusStyle> = {
  Good: { fg: '#0A84FF', bg: 'rgba(10,132,255,0.12)', border: 'rgba(10,132,255,0.25)' },
  Attention: { fg: '#F59E0B', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.25)' },
  'No Data': { fg: Colors.TEXT_SECONDARY, bg: 'rgba(255,255,255,0.05)', border: Colors.BORDER_DEFAULT },
};
