/**
 * profileToAvoidIfTags and profileToGoodIfTags — unit tests
 *
 * Covers every mapped condition, medication, allergy, and demographic.
 */

import { profileToAvoidIfTags } from '../profileToAvoidIfTags';
import { profileToGoodIfTags } from '../profileToGoodIfTags';
import type { UserProfileResponse } from '../../types/healthProfile';

// ── Helpers ────────────────────────────────────────────────────────────────

function makeProfile(overrides: Partial<UserProfileResponse> = {}): UserProfileResponse {
  return {
    sex: null,
    dateOfBirth: null,
    heightIn: null,
    weightLb: null,
    preferredUnitSystem: 'US',
    countryOfResidence: null,
    ethnicity: null,
    smoker: null,
    packsPerWeek: null,
    alcoholDrinksPerWeek: null,
    pregnant: null,
    pregnancyStartDate: null,
    cyclePhase: null,
    familyHeart: null,
    familyDiabetes: null,
    familyCancer: null,
    familyStroke: null,
    highBloodPressure: null,
    chronicConditions: [],
    allergies: [],
    medications: [],
    ...overrides,
  };
}

function condition(name: string) {
  return { id: Math.random(), conditionName: name };
}

function medication(name: string) {
  return { id: Math.random(), medicationName: name };
}

function allergy(name: string) {
  return { id: Math.random(), allergyType: 'food' as const, allergenName: name };
}

// ── profileToAvoidIfTags ────────────────────────────────────────────────────

describe('profileToAvoidIfTags', () => {
  it('returns empty set for empty profile', () => {
    const tags = profileToAvoidIfTags(makeProfile());
    expect(tags.size).toBe(0);
  });

  it('adds pregnancy tag when pregnant === true', () => {
    const tags = profileToAvoidIfTags(makeProfile({ pregnant: true }));
    expect(tags.has('pregnancy')).toBe(true);
  });

  it('does NOT add pregnancy tag when pregnant === false', () => {
    const tags = profileToAvoidIfTags(makeProfile({ pregnant: false }));
    expect(tags.has('pregnancy')).toBe(false);
  });

  it('does NOT add pregnancy tag when pregnant === null', () => {
    const tags = profileToAvoidIfTags(makeProfile({ pregnant: null }));
    expect(tags.has('pregnancy')).toBe(false);
  });

  it('adds type_1_diabetes from "Type 1 Diabetes" condition', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Type 1 Diabetes')] }));
    expect(tags.has('type_1_diabetes')).toBe(true);
  });

  it('adds type_1_diabetes from "Type I Diabetes" condition', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Type I Diabetes Mellitus')] }));
    expect(tags.has('type_1_diabetes')).toBe(true);
  });

  it('does NOT add type_1_diabetes for Type 2 Diabetes', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Type 2 Diabetes')] }));
    expect(tags.has('type_1_diabetes')).toBe(false);
  });

  it('adds raynaud_disease from Raynaud condition', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition("Raynaud's disease")] }));
    expect(tags.has('raynaud_disease')).toBe(true);
  });

  it('adds respiratory_condition_severe from COPD', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('COPD')] }));
    expect(tags.has('respiratory_condition_severe')).toBe(true);
  });

  it('adds respiratory_condition_severe from severe asthma', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Severe Asthma')] }));
    expect(tags.has('respiratory_condition_severe')).toBe(true);
  });

  it('does NOT add respiratory_condition_severe for mild asthma', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Mild Asthma')] }));
    expect(tags.has('respiratory_condition_severe')).toBe(false);
  });

  it('adds eating_disorder_history from anorexia', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Anorexia Nervosa')] }));
    expect(tags.has('eating_disorder_history')).toBe(true);
  });

  it('adds cardiovascular_instability from heart failure', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Heart Failure')] }));
    expect(tags.has('cardiovascular_instability')).toBe(true);
  });

  it('does NOT add uncontrolled_hypertension from highBloodPressure=Yes', () => {
    // Key design decision: self-reported HBP ≠ uncontrolled hypertension
    const tags = profileToAvoidIfTags(makeProfile({ highBloodPressure: 'Yes' }));
    expect(tags.has('uncontrolled_hypertension')).toBe(false);
  });

  it('adds uncontrolled_hypertension from condition text', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Uncontrolled Hypertension')] }));
    expect(tags.has('uncontrolled_hypertension')).toBe(true);
  });

  it('adds shoulder_injury from shoulder condition', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Rotator Cuff Shoulder Injury')] }));
    expect(tags.has('shoulder_injury')).toBe(true);
  });

  it('adds wrist_injury from carpal tunnel', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Carpal Tunnel Syndrome')] }));
    expect(tags.has('wrist_injury')).toBe(true);
  });

  it('adds hydration_restriction_medical from kidney disease', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('Chronic Kidney Disease')] }));
    expect(tags.has('hydration_restriction_medical')).toBe(true);
  });

  it('adds on_anticoagulants from warfarin medication', () => {
    const tags = profileToAvoidIfTags(makeProfile({ medications: [medication('Warfarin 5mg')] }));
    expect(tags.has('on_anticoagulants')).toBe(true);
  });

  it('adds on_anticoagulants from apixaban (Eliquis)', () => {
    const tags = profileToAvoidIfTags(makeProfile({ medications: [medication('Apixaban')] }));
    expect(tags.has('on_anticoagulants')).toBe(true);
  });

  it('adds fluoride_sensitivity from fluoride allergy', () => {
    const tags = profileToAvoidIfTags(makeProfile({ allergies: [allergy('Fluoride')] }));
    expect(tags.has('fluoride_sensitivity')).toBe(true);
  });

  it('handles multiple conditions simultaneously', () => {
    const tags = profileToAvoidIfTags(makeProfile({
      pregnant: true,
      chronicConditions: [condition('COPD'), condition('Heart Failure')],
      medications: [medication('Warfarin')],
    }));
    expect(tags.has('pregnancy')).toBe(true);
    expect(tags.has('respiratory_condition_severe')).toBe(true);
    expect(tags.has('cardiovascular_instability')).toBe(true);
    expect(tags.has('on_anticoagulants')).toBe(true);
  });

  it('is case-insensitive for condition matching', () => {
    const tags = profileToAvoidIfTags(makeProfile({ chronicConditions: [condition('TYPE 1 DIABETES')] }));
    expect(tags.has('type_1_diabetes')).toBe(true);
  });
});

// ── profileToGoodIfTags ─────────────────────────────────────────────────────

describe('profileToGoodIfTags', () => {
  it('returns empty set for empty profile', () => {
    const tags = profileToGoodIfTags(makeProfile());
    expect(tags.size).toBe(0);
  });

  it('adds age_60_plus for age >= 60', () => {
    const dob = '1955-01-10'; // age 69 on 2024-01-10
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2024-01-10T12:00:00.000'));
    const tags = profileToGoodIfTags(makeProfile({ dateOfBirth: dob }));
    jest.useRealTimers();
    expect(tags.has('age_60_plus')).toBe(true);
    expect(tags.has('age_40_59')).toBe(false);
  });

  it('adds age_40_59 for age 40-59', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2024-01-10T12:00:00.000'));
    const tags = profileToGoodIfTags(makeProfile({ dateOfBirth: '1978-06-15' })); // age 45
    jest.useRealTimers();
    expect(tags.has('age_40_59')).toBe(true);
    expect(tags.has('age_60_plus')).toBe(false);
  });

  it('adds age_under_40 for age < 40', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2024-01-10T12:00:00.000'));
    const tags = profileToGoodIfTags(makeProfile({ dateOfBirth: '1995-03-20' })); // age 28
    jest.useRealTimers();
    expect(tags.has('age_under_40')).toBe(true);
    expect(tags.has('age_40_59')).toBe(false);
  });

  it('adds sex_female for Female sex', () => {
    const tags = profileToGoodIfTags(makeProfile({ sex: 'Female' }));
    expect(tags.has('sex_female')).toBe(true);
    expect(tags.has('sex_male')).toBe(false);
  });

  it('adds sex_male for Male sex', () => {
    const tags = profileToGoodIfTags(makeProfile({ sex: 'Male' }));
    expect(tags.has('sex_male')).toBe(true);
    expect(tags.has('sex_female')).toBe(false);
  });

  it('adds blood_pressure_high for highBloodPressure=Yes', () => {
    const tags = profileToGoodIfTags(makeProfile({ highBloodPressure: 'Yes' }));
    expect(tags.has('blood_pressure_high')).toBe(true);
  });

  it('adds alcohol_elevated when drinks > 7 per week', () => {
    const tags = profileToGoodIfTags(makeProfile({ alcoholDrinksPerWeek: 8 }));
    expect(tags.has('alcohol_elevated')).toBe(true);
  });

  it('does NOT add alcohol_elevated when drinks <= 7', () => {
    const tags = profileToGoodIfTags(makeProfile({ alcoholDrinksPerWeek: 7 }));
    expect(tags.has('alcohol_elevated')).toBe(false);
  });

  it('adds has_diabetes for diabetes condition', () => {
    const tags = profileToGoodIfTags(makeProfile({ chronicConditions: [condition('Type 2 Diabetes')] }));
    expect(tags.has('has_diabetes')).toBe(true);
  });

  it('adds has_arthritis for arthritis condition', () => {
    const tags = profileToGoodIfTags(makeProfile({ chronicConditions: [condition('Rheumatoid Arthritis')] }));
    expect(tags.has('has_arthritis')).toBe(true);
  });

  it('adds mental_health_concern for anxiety', () => {
    const tags = profileToGoodIfTags(makeProfile({ chronicConditions: [condition('Generalized Anxiety Disorder')] }));
    expect(tags.has('mental_health_concern')).toBe(true);
  });

  it('adds smoker for smoker === true', () => {
    const tags = profileToGoodIfTags(makeProfile({ smoker: true }));
    expect(tags.has('smoker')).toBe(true);
  });

  it('does NOT add smoker when smoker === false', () => {
    const tags = profileToGoodIfTags(makeProfile({ smoker: false }));
    expect(tags.has('smoker')).toBe(false);
  });

  it('does NOT add smoker when smoker === null', () => {
    const tags = profileToGoodIfTags(makeProfile({ smoker: null }));
    expect(tags.has('smoker')).toBe(false);
  });
});
