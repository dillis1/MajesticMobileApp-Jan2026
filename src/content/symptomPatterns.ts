export interface PatternOption {
  name: string;
  modifiers: string[];
}

// Expansion point (a): add more patterns/modifiers here as web catalog grows.
export const SYMPTOM_PATTERNS: PatternOption[] = [
  {
    name: 'After eating',
    modifiers: ['Large meals', 'Fatty meals', 'High-carb meals', 'Sugary foods', 'Spicy foods', 'Eating quickly', 'Alcohol', 'Unknown', 'Other'],
  },
  {
    name: 'With certain foods',
    modifiers: ['Carbohydrates', 'Dairy', 'Gluten', 'Eggs', 'Red meat', 'Fruit', 'Vegetables', 'Coffee', 'Artificial sweeteners', 'Unknown', 'Other'],
  },
  {
    name: 'During exercise',
    modifiers: ['Walking', 'Running', 'High-intensity', 'Strength training', 'Climbing stairs', 'Any exertion', 'Only at high HR', 'Only at low HR', 'Other'],
  },
  {
    name: 'During rest',
    modifiers: ['Sitting', 'Lying down', 'After a long day', 'Randomly at rest', 'After stress', 'Other'],
  },
  {
    name: 'In the morning',
    modifiers: ['After waking', 'First 1–2 hours', 'After breakfast', 'After caffeine', 'Other'],
  },
  {
    name: 'In the evening',
    modifiers: ['After dinner', 'During relaxation', 'After activity', 'Bedtime', 'Other'],
  },
  {
    name: 'When stressed',
    modifiers: ['Work stress', 'Social stress', 'Sleep loss', 'Overthinking', 'Physical exhaustion', 'Emotional triggers', 'Other'],
  },
  {
    name: 'During sleep',
    modifiers: ['Falling asleep', 'Middle of the night', 'Early morning', 'Waking congested', 'Waking short of breath', 'Waking uncomfortable', 'Night sweats', 'Other'],
  },
  {
    name: 'Environmental triggers',
    modifiers: ['Cigarette smoke', 'Dust', 'Pollen', 'Perfumes/fragrances', 'Mold', 'Cold air', 'Humidity', 'Air pollution', 'Other'],
  },
  {
    name: 'With physical exertion',
    modifiers: ['Walking uphill', 'Long walks', 'Lifting', 'Bending', 'Standing long periods', 'Other'],
  },
  {
    name: 'With posture',
    modifiers: ['Lying down', 'Standing', 'Bending forward', 'Twisting', 'Sitting long periods', 'Other'],
  },
  {
    name: 'Temperature-related',
    modifiers: ['Heat intolerance', 'Cold intolerance', 'Hot showers', 'Cold weather', 'Heat sensitivity with exercise', 'Other'],
  },
  {
    name: 'Unpredictable pattern',
    modifiers: ['Random', 'Comes and goes', 'Hard to predict', 'Sometimes related to food', 'Sometimes related to stress', 'Other'],
  },
  {
    name: 'Other',
    modifiers: [],
  },
];

export const OTHER_PATTERN = 'Other';
export const OTHER_MODIFIER = 'Other';

export function getModifiersForPattern(patternName: string): string[] {
  return SYMPTOM_PATTERNS.find(p => p.name === patternName)?.modifiers ?? [];
}
