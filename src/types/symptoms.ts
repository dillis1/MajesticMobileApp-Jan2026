export type Frequency = 'Rarely' | 'Sometimes' | 'Often' | 'Daily';

export type Duration =
  | 'less_than_2_weeks'
  | '2_to_8_weeks'
  | '2_to_6_months'
  | '6_to_12_months'
  | 'more_than_1_year'
  | 'multiple_years';

export interface AffectedSystem {
  system_id: number;
  probability: number;
}

export interface OngoingSymptom {
  id: number;
  symptom: string;
  symptomCustom: string | null;
  isCustomSymptom: boolean;
  symptomCategory: string | null;
  location: string;
  locationCustom: string | null;
  patterns: string[];
  patternCustom: string | null;
  modifiers: string[];
  modifierCustom: string | null;
  frequency: Frequency;
  duration: Duration;
  notes: string | null;
  affectedSystems: AffectedSystem[];
  createdAt: string;
  updatedAt: string;
}

export interface SavePayload {
  symptom: string;
  symptomCustom: string | null;
  isCustomSymptom: boolean;
  symptomCategory: string | null;
  location: string;
  locationCustom: string | null;
  patterns: string[];
  patternCustom: string | null;
  modifiers: string[];
  modifierCustom: string | null;
  frequency: Frequency;
  duration: Duration;
  notes: string | null;
  editId?: number;
}

export interface FrequencyOption {
  value: Frequency;
  label: string;
}

export interface DurationOption {
  value: Duration;
  label: string;
}

export const FREQUENCY_OPTIONS: FrequencyOption[] = [
  { value: 'Rarely', label: 'Rarely (few times a month)' },
  { value: 'Sometimes', label: 'Sometimes (weekly)' },
  { value: 'Often', label: 'Often (multiple times per week)' },
  { value: 'Daily', label: 'Daily' },
];

export const DURATION_OPTIONS: DurationOption[] = [
  { value: 'less_than_2_weeks', label: '< 2 weeks' },
  { value: '2_to_8_weeks', label: '2–8 weeks' },
  { value: '2_to_6_months', label: '2–6 months' },
  { value: '6_to_12_months', label: '6–12 months' },
  { value: 'more_than_1_year', label: 'More than 1 year' },
  { value: 'multiple_years', label: 'Multiple years (long-term)' },
];

export function durationLabel(d: Duration): string {
  return DURATION_OPTIONS.find(o => o.value === d)?.label ?? d;
}

export const QUICK_PICK_SYMPTOMS: string[] = [
  'Fatigue / low overall energy',
  'Bloating',
  'Joint pain / flare-ups',
  'Headaches',
  'Brain fog / memory issues',
  'Acid reflux / heartburn',
  'Back pain',
  'Sleep disturbances / insomnia',
  'Chronic nasal congestion',
  'Muscle soreness / stiffness',
];

export const CUSTOM_SENTINEL = '__custom__';
