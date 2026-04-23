import type { AllergyType } from '../types/healthProfile';

export const ALLERGY_OPTIONS: Record<AllergyType, string[]> = {
  food: ['Milk', 'Eggs', 'Peanuts', 'Tree nuts', 'Soy', 'Wheat/Gluten', 'Fish', 'Shellfish'],
  medication: ['Penicillin', 'Sulfa drugs', 'NSAIDs', 'Contrast dye', 'Anesthetics'],
  environmental: ['Pollen', 'Dust mites', 'Mold', 'Animal dander', 'Insect stings'],
  intolerance: ['Lactose', 'Yeast', 'MSG', 'Dyes', 'Sulfites'],
};

export const ALLERGY_GROUP_LABELS: Record<AllergyType, string> = {
  food: 'Food',
  medication: 'Medication',
  environmental: 'Environmental',
  intolerance: 'Intolerance',
};
