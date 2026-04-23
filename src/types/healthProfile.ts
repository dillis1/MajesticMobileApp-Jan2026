export type Sex = 'Male' | 'Female' | 'Other';
export type AllergyType = 'food' | 'medication' | 'environmental' | 'intolerance';
export type ConditionStatus = 'Active' | 'In Remission';
export type UnitSystem = 'US' | 'SI';
export type HbpAnswer = 'Yes' | 'No' | 'Not Sure';

export interface ChronicCondition {
  id: number;
  conditionName: string;
  status: ConditionStatus;
}

export interface Allergy {
  id?: number;
  allergyType: AllergyType;
  allergenName: string;
}

export interface Medication {
  id: number;
  medicationName: string;
  dosageValue: number | null;
  dosageUnit: string | null;
  frequency: string | null;
  frequencyOther: string | null;
}

export interface Country {
  code: string; // ISO-2
  name: string;
}

export interface UserProfileResponse {
  sex: Sex | null;
  dateOfBirth: string | null;
  heightIn: number | null;
  weightLb: number | null;
  preferredUnitSystem: UnitSystem;
  countryOfResidence: string | null;
  ethnicity: string | null;
  smoker: boolean | null;
  packsPerWeek: number | null;
  alcoholDrinksPerWeek: number | null;
  pregnant: boolean | null;
  pregnancyStartDate: string | null;
  cyclePhase: string | null;
  familyHeart: boolean | null;
  familyDiabetes: boolean | null;
  familyCancer: boolean | null;
  familyStroke: boolean | null;
  highBloodPressure: HbpAnswer | null;
  chronicConditions: ChronicCondition[];
  allergies: (Allergy & { id: number })[];
  medications: Medication[];
}

export const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: 'Male', label: 'Male' },
  { value: 'Female', label: 'Female' },
  { value: 'Other', label: 'Other' },
];

export const ETHNICITY_OPTIONS: { value: string; label: string }[] = [
  { value: 'White', label: 'White' },
  { value: 'Black or African American', label: 'Black or African American' },
  { value: 'Hispanic or Latino', label: 'Hispanic or Latino' },
  { value: 'East Asian', label: 'East Asian' },
  { value: 'Southeast Asian', label: 'Southeast Asian' },
  { value: 'South Asian', label: 'South Asian' },
  { value: 'Middle Eastern or North African', label: 'Middle Eastern or North African' },
  { value: 'Native American or Alaska Native', label: 'Native American or Alaska Native' },
  { value: 'Native Hawaiian or Pacific Islander', label: 'Native Hawaiian or Pacific Islander' },
  { value: 'Multiple ethnicities', label: 'Multiple ethnicities' },
  { value: 'Other', label: 'Other' },
  { value: 'Prefer not to say', label: 'Prefer not to say' },
];

export const HBP_OPTIONS: { value: HbpAnswer; label: string }[] = [
  { value: 'Yes', label: 'Yes' },
  { value: 'No', label: 'No' },
  { value: 'Not Sure', label: 'Not sure' },
];

export const YES_NO_OPTIONS: { value: 'yes' | 'no'; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

export const CYCLE_PHASE_OPTIONS: { value: string; label: string }[] = [
  { value: 'Follicular', label: 'Follicular' },
  { value: 'Ovulation', label: 'Ovulation' },
  { value: 'Luteal', label: 'Luteal' },
  { value: 'Menstrual', label: 'Menstrual' },
  { value: 'Not sure', label: 'Not sure' },
];

export const FREQUENCY_OPTIONS: { value: string; label: string }[] = [
  { value: 'Once daily', label: 'Once daily' },
  { value: 'Twice daily', label: 'Twice daily' },
  { value: 'Three times daily', label: 'Three times daily' },
  { value: 'As needed (PRN)', label: 'As needed (PRN)' },
];

export const DOSAGE_UNITS: { value: string; label: string }[] = [
  { value: 'mg', label: 'mg' },
  { value: 'mL', label: 'mL' },
  { value: 'IU', label: 'IU' },
  { value: 'g', label: 'g' },
  { value: 'μg', label: 'μg' },
];

export const UNIT_SYSTEM_OPTIONS: { value: UnitSystem; label: string }[] = [
  { value: 'US', label: 'US (ft, lb)' },
  { value: 'SI', label: 'Metric (cm, kg)' },
];

export const FAMILY_HISTORY_OPTIONS: string[] = [
  'Heart disease',
  'Diabetes',
  'Cancer',
  'Stroke',
];
