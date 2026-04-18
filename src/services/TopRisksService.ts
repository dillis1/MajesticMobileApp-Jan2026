import { getWebSyncBaseUrl } from './WebSyncService';
import { authedFetch } from './authedFetch';
import type {
  RisksResponse,
  NextTestsResponse,
  DiseaseEducation,
  ProfileBasics,
} from '../types/topRisks';

export async function fetchPopulationRisks(age: number, sex: string): Promise<RisksResponse> {
  const res = await authedFetch(
    `/api/blueprint/population-risks?age=${encodeURIComponent(age)}&sex=${encodeURIComponent(sex)}`,
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Failed to load population risks (${res.status})`);
  }
  return res.json();
}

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

export async function fetchDiseaseEducation(): Promise<DiseaseEducation[]> {
  const res = await fetch(`${getWebSyncBaseUrl()}/api/disease-education`);
  if (!res.ok) throw new Error(`Failed to load education (${res.status})`);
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
