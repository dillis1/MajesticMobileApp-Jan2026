import type { HealthAreaStatus } from './functionalHealth';

export interface BodySystem {
  id: number;
  name: string;
  description: string;
}

// Mirror of web /database/schema.js HEALTH_SYSTEMS. Server is authoritative — this
// exists only for fallback ordering and type narrowing.
export const HEALTH_SYSTEMS: readonly BodySystem[] = [
  { id: 1, name: 'Cardiovascular', description: 'Heart and blood vessel health' },
  { id: 2, name: 'Nervous/Brain', description: 'Cognitive and neurological function' },
  { id: 3, name: 'Respiratory', description: 'Lung and breathing function' },
  { id: 4, name: 'Muscular', description: 'Muscle mass and strength' },
  { id: 5, name: 'Skeletal', description: 'Bone health and density' },
  { id: 6, name: 'Digestive', description: 'Gut health and liver function' },
  { id: 7, name: 'Endocrine', description: 'Hormone regulation and metabolism' },
  { id: 8, name: 'Urinary', description: 'Kidney and urinary function' },
  { id: 9, name: 'Reproductive', description: 'Reproductive hormone health' },
  { id: 10, name: 'Skin/Integumentary', description: 'Skin, hair, and nail health' },
  { id: 11, name: 'Immune/Inflammation', description: 'Immune system and inflammation markers' },
  { id: 12, name: 'Sensory', description: 'Vision, hearing, and sensory function' },
  { id: 13, name: 'Genetics & Biological Age', description: 'Cellular aging and longevity markers' },
] as const;

export type TileColor = 'green' | 'white' | 'yellow' | 'red' | 'gray';

export function colorToStatus(color: string | null | undefined): HealthAreaStatus {
  if (color === 'green') return 'Good';
  if (color === 'gray') return 'No Data';
  return 'Attention';
}

export interface SystemListItem {
  id: number;
  name: string;
  description: string;
  color: TileColor | string;
  keyMetricsCount: number;
  totalMetricsCount: number;
  imagingStudiesCount: number;
  symptomsCount: number;
  symptoms: string[];
  lastUpdated: string | null;
}

export interface DashboardResponse {
  dashboard: SystemListItem[];
  summary?: unknown;
  daily_plan?: unknown;
}

export interface SystemMetric {
  id: number;
  metric_name: string;
  metric_value: string;
  metric_unit: string | null;
  reference_range: string | null;
  test_date: string | null;
  formatted_test_date: string | null;
  is_key_metric: boolean;
  is_in_range: boolean | null;
  filename: string | null;
  upload_date: string | null;
}

export interface CustomMetric {
  id: number;
  metric_name: string;
  value: string;
  units: string | null;
  normal_range_min: number | null;
  normal_range_max: number | null;
  range_applicable_to: string | null;
  source_type: string | null;
  review_status: string | null;
  created_at: string;
  is_key_metric: false;
  metric_type: 'custom';
}

export interface AdditionalInsights {
  content: string;
  generatedAt: string;
}

export type CacheStatus = 'fresh' | 'stale_age' | 'stale_labs';

export interface SystemDetailResponse {
  system: BodySystem;
  keyMetrics: SystemMetric[];
  nonKeyMetrics: SystemMetric[];
  customMetrics: CustomMetric[];
  insights: Record<string, unknown> | null;
  additionalInsights: AdditionalInsights | null;
  color: TileColor | string;
  insights_cache_status: CacheStatus | null;
  additional_insights_cache_status: CacheStatus | null;
}

export interface SystemSymptom {
  id: number;
  symptom: string;
  location: string;
  frequency: string;
  duration: string;
  patterns: string[];
  patternCustom: string;
  modifiers: string[];
  modifierCustom: string;
  notes: string;
  probability: number;
}

export interface SystemSymptomsResponse {
  success: true;
  symptoms: SystemSymptom[];
  insight: string | null;
  symptom_summary_view?: { bullets: string[] } | null;
}

export interface OutOfRangeMetric {
  metric_name: string;
  value_and_range?: string;
  definition?: string;
  implication?: string;
  recommendations?: string;
}

export type InsightRecommendation = string | { action: string; rationale?: string };

export interface AIInsightsSummaryView {
  status_summary: { one_line_summary: string };
  top_findings: string[];
  actions: string[];
}

export interface AIInsights {
  system_status?: string;
  overall_status?: string;
  summary_insight?: string;
  key_findings?: string[];
  out_of_range_metrics?: OutOfRangeMetric[];
  recommendations?: InsightRecommendation[];
  generated_at?: string;
  ai_insights_summary_view?: AIInsightsSummaryView;
  [k: string]: unknown;
}

export interface SystemContextSummaryView {
  status_summary: { one_line_summary: string };
  key_context: string[];
  monitoring_focus: string[];
}

export interface SystemContextResponse {
  content: string;
  summary_view?: SystemContextSummaryView | null;
  generatedAt?: string;
  cached?: boolean;
  cache_status?: CacheStatus | null;
}

export interface TrendPoint { t: string; v: number }
export interface TrendMetric {
  metric_id?: number;
  metric_name: string;
  points_count: number;
  series: TrendPoint[];
  range_band: { min: number; max: number } | null;
}
export type TrendsResponse = TrendMetric[];
