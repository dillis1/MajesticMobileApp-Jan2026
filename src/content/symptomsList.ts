export interface SymptomOption {
  name: string;
  category: string;
}

// Expansion point (a): add new symptoms here as web catalog grows.
export const SYMPTOMS_LIST: SymptomOption[] = [
  { name: 'Fatigue / low overall energy', category: 'Energy & Metabolic' },
  { name: 'Post-meal fatigue', category: 'Energy & Metabolic' },
  { name: 'Exercise intolerance', category: 'Energy & Metabolic' },
  { name: 'Unintentional weight gain', category: 'Energy & Metabolic' },
  { name: 'Unintentional weight loss', category: 'Energy & Metabolic' },
  { name: 'Temperature sensitivity (hot or cold)', category: 'Energy & Metabolic' },
  { name: 'Excessive thirst', category: 'Energy & Metabolic' },
  { name: 'Excessive urination', category: 'Energy & Metabolic' },
  { name: 'Night sweats', category: 'Energy & Metabolic' },
  { name: 'Abdominal discomfort after certain foods', category: 'Gastrointestinal' },
  { name: 'Bloating', category: 'Gastrointestinal' },
  { name: 'Gas / indigestion', category: 'Gastrointestinal' },
  { name: 'Irregular bowel movements', category: 'Gastrointestinal' },
  { name: 'Alternating constipation & diarrhea', category: 'Gastrointestinal' },
  { name: 'Acid reflux / heartburn', category: 'Gastrointestinal' },
  { name: 'Nausea after eating', category: 'Gastrointestinal' },
  { name: 'Vomiting tendency', category: 'Gastrointestinal' },
  { name: 'Early satiety (feeling full quickly)', category: 'Gastrointestinal' },
  { name: 'Loss of appetite', category: 'Gastrointestinal' },
  { name: 'Suspected food intolerances', category: 'Gastrointestinal' },
  { name: 'Rectal urgency / incomplete emptying', category: 'Gastrointestinal' },
  { name: 'Palpitations', category: 'Cardiovascular & Circulatory' },
  { name: 'Irregular heartbeat sensations', category: 'Cardiovascular & Circulatory' },
  { name: 'Dizziness or lightheadedness', category: 'Cardiovascular & Circulatory' },
  { name: 'Fainting / near-fainting', category: 'Cardiovascular & Circulatory' },
  { name: 'Chest tightness (non-acute)', category: 'Cardiovascular & Circulatory' },
  { name: 'Cold hands / feet', category: 'Cardiovascular & Circulatory' },
  { name: 'Leg or ankle swelling', category: 'Cardiovascular & Circulatory' },
  { name: 'Morning phlegm', category: 'Respiratory & Allergy' },
  { name: 'Chronic nasal congestion', category: 'Respiratory & Allergy' },
  { name: 'Frequent sneezing / allergies', category: 'Respiratory & Allergy' },
  { name: 'Shortness of breath on exertion', category: 'Respiratory & Allergy' },
  { name: 'Shortness of breath at rest', category: 'Respiratory & Allergy' },
  { name: 'Sensitivity to smoke / irritants', category: 'Respiratory & Allergy' },
  { name: 'Chronic cough', category: 'Respiratory & Allergy' },
  { name: 'Wheezing', category: 'Respiratory & Allergy' },
  { name: 'Frequent sinus infections', category: 'Respiratory & Allergy' },
  { name: 'Joint pain / flare-ups', category: 'Musculoskeletal & Pain' },
  { name: 'Muscle soreness / stiffness', category: 'Musculoskeletal & Pain' },
  { name: 'Back pain', category: 'Musculoskeletal & Pain' },
  { name: 'Neck tension / spasms', category: 'Musculoskeletal & Pain' },
  { name: 'Shoulder pain', category: 'Musculoskeletal & Pain' },
  { name: 'Hip pain', category: 'Musculoskeletal & Pain' },
  { name: 'Knee pain with activity', category: 'Musculoskeletal & Pain' },
  { name: 'General body aches', category: 'Musculoskeletal & Pain' },
  { name: 'Skin rashes', category: 'Skin & Inflammation' },
  { name: 'Eczema flares', category: 'Skin & Inflammation' },
  { name: 'Eyelid swelling / eye irritation', category: 'Skin & Inflammation' },
  { name: 'Itching / hives', category: 'Skin & Inflammation' },
  { name: 'Flushing or redness', category: 'Skin & Inflammation' },
  { name: 'Dry skin', category: 'Skin & Inflammation' },
  { name: 'Brain fog / memory issues', category: 'Cognitive & Neurological' },
  { name: 'Headaches', category: 'Cognitive & Neurological' },
  { name: 'Migraines', category: 'Cognitive & Neurological' },
  { name: 'Tingling / numbness in hands/feet', category: 'Cognitive & Neurological' },
  { name: 'Trouble concentrating', category: 'Cognitive & Neurological' },
  { name: 'Sleep disturbances / insomnia', category: 'Cognitive & Neurological' },
  { name: 'PMS-related symptoms', category: 'Hormonal & Reproductive' },
  { name: 'Irregular menstrual cycles', category: 'Hormonal & Reproductive' },
  { name: 'Low libido', category: 'Hormonal & Reproductive' },
  { name: 'Hair thinning / shedding', category: 'Hormonal & Reproductive' },
  { name: 'Swollen lymph nodes (chronic/recurring)', category: 'Immune & Systemic' },
  { name: 'Feeling inflamed / systemic discomfort', category: 'Immune & Systemic' },
  { name: 'Feeling cold all the time', category: 'Immune & Systemic' },
  { name: 'Feeling warm all the time', category: 'Immune & Systemic' },
  { name: 'Frequent infections', category: 'Immune & Systemic' },
];

export function getCategoryFromSymptom(name: string): string | null {
  return SYMPTOMS_LIST.find(s => s.name === name)?.category ?? null;
}

export function groupedSymptoms(): { category: string; items: SymptomOption[] }[] {
  const map = new Map<string, SymptomOption[]>();
  for (const s of SYMPTOMS_LIST) {
    if (!map.has(s.category)) map.set(s.category, []);
    map.get(s.category)!.push(s);
  }
  return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
}
