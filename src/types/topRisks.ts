export interface Driver {
  factor: string;
  effect?: string;
  explanation?: string;
}

export interface Risk {
  diseaseName: string;
  rank: number;
  drivers?: Driver[];
  ageRange?: string;
}

export interface RisksResponse {
  risks: Risk[];
  generatedAt?: string;
}

export interface TestRec {
  metric: string;
  diseaseName: string;
  rationale?: string;
}

export interface NextTestsResponse {
  top3: TestRec[];
  top10: TestRec[];
  rationale?: { metric: string; why: string }[];
  cached?: boolean;
  fallback?: boolean;
  message?: string;
}

export interface DiseaseEducation {
  disease_name: string;
  what_it_is: string;
  what_causes_it: string;
  most_impactful_actions: string;
}

export type EducationMap = Record<string, DiseaseEducation>;

export interface ProfileBasics {
  age?: number;
  sex?: string;
}
