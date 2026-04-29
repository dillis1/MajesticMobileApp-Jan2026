import { authedFetch } from './authedFetch';
import { getPopulationRisksLocal } from './populationRisksLocal';
import type {
  RisksResponse,
  NextTestsResponse,
  DiseaseEducation,
  ProfileBasics,
} from '../types/topRisks';
import diseaseEducationData from '../data/diseaseEducation.json';

// ─── Category A: local lookups (no network, instant on first open) ───────────

/**
 * Population risks are now a pure local lookup — no network call.
 * The function signature is preserved so call sites need no changes.
 */
export async function fetchPopulationRisks(age: number, sex: string): Promise<RisksResponse> {
  return getPopulationRisksLocal(age, sex);
}

/**
 * Disease education data is bundled as JSON — no network call.
 */
export async function fetchDiseaseEducation(): Promise<DiseaseEducation[]> {
  return diseaseEducationData as DiseaseEducation[];
}

// ─── Category B: network calls (cached in AppCache by the hook layer) ────────

export async function fetchPersonalizedRisks(): Promise<RisksResponse> {
  const res = await authedFetch('/api/blueprint/personalized-risks');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Failed to load personalized risks (${res.status})`);
  }
  return res.json();
}

export async function fetchNextTests(): Promise<NextTestsResponse> {
  const res = await authedFetch('/api/blueprint/next-tests');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Failed to load next tests (${res.status})`);
  }
  return res.json();
}

export async function fetchProfileBasics(): Promise<ProfileBasics> {
  try {
    const res = await authedFetch('/api/blueprint/profile');
    if (!res.ok) return {};
    const data = await res.json().catch(() => ({}));
    const profile = data?.profile ?? data ?? {};
    const age = typeof profile.age === 'number' ? profile.age : undefined;
    const sex = typeof profile.sex === 'string' ? profile.sex : undefined;
    return { age, sex };
  } catch {
    return {};
  }
}
