import type { UserProfileResponse } from '../types/healthProfile';

/**
 * Maps UserProfileResponse to a Set of avoid_if tags used to hard-gate
 * library actions. Conservative by design — only adds a tag when the profile
 * field explicitly confirms the condition. Over-restricting is worse than
 * under-restricting for healthy users.
 */
export function profileToAvoidIfTags(profile: UserProfileResponse): Set<string> {
  const tags = new Set<string>();

  // Pregnancy
  if (profile.pregnant === true) tags.add('pregnancy');

  // Chronic condition names (lowercase match)
  const conditions = profile.chronicConditions.map(c => c.conditionName.toLowerCase());

  if (conditions.some(c => c.includes('type 1 diabetes') || c.includes('type i diabetes')))
    tags.add('type_1_diabetes');

  if (conditions.some(c => c.includes('raynaud')))
    tags.add('raynaud_disease');

  if (
    conditions.some(c =>
      c.includes('copd') || c.includes('severe asthma') || c.includes('pulmonary fibrosis'),
    )
  )
    tags.add('respiratory_condition_severe');

  if (
    conditions.some(c =>
      c.includes('anorexia') || c.includes('bulimia') || c.includes('eating disorder'),
    )
  )
    tags.add('eating_disorder_history');

  if (
    conditions.some(c =>
      c.includes('heart failure') ||
      c.includes('unstable angina') ||
      c.includes('cardiomyopathy'),
    )
  )
    tags.add('cardiovascular_instability');

  // uncontrolled_hypertension only from explicit condition text — NOT from
  // highBloodPressure === 'Yes' (self-reported HBP ≠ uncontrolled)
  if (
    conditions.some(c =>
      c.includes('uncontrolled hypertension') || c.includes('malignant hypertension'),
    )
  )
    tags.add('uncontrolled_hypertension');

  if (conditions.some(c => c.includes('shoulder'))) tags.add('shoulder_injury');

  if (conditions.some(c => c.includes('wrist') || c.includes('carpal tunnel')))
    tags.add('wrist_injury');

  if (
    conditions.some(c =>
      c.includes('kidney disease') || c.includes('renal failure') || c.includes('dialysis'),
    )
  )
    tags.add('hydration_restriction_medical');

  // Medications
  const meds = profile.medications.map(m => m.medicationName.toLowerCase());
  if (
    meds.some(m =>
      m.includes('warfarin') ||
      m.includes('heparin') ||
      m.includes('apixaban') ||
      m.includes('rivaroxaban') ||
      m.includes('dabigatran'),
    )
  )
    tags.add('on_anticoagulants');

  // Allergies
  const allergies = profile.allergies.map(a => a.allergenName.toLowerCase());
  if (allergies.some(a => a.includes('fluoride'))) tags.add('fluoride_sensitivity');

  return tags;
}
