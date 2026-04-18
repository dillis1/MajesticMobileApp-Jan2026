import { authedFetch } from './authedFetch';
import type { OngoingSymptom, SavePayload } from '../types/symptoms';

export async function listSymptoms(): Promise<OngoingSymptom[]> {
  const res = await authedFetch('/api/profile/ongoing-symptoms');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to load symptoms (${res.status})`);
  }
  const data = await res.json();
  return (data?.symptoms ?? []) as OngoingSymptom[];
}

export async function getSymptom(id: number): Promise<OngoingSymptom> {
  const res = await authedFetch(`/api/profile/ongoing-symptoms/${id}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to load symptom (${res.status})`);
  }
  const data = await res.json();
  return data.symptom as OngoingSymptom;
}

export async function saveSymptom(payload: SavePayload): Promise<OngoingSymptom> {
  const res = await authedFetch('/api/profile/ongoing-symptoms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to save symptom (${res.status})`);
  }
  const data = await res.json();
  return data.symptom as OngoingSymptom;
}

export async function deleteSymptom(id: number): Promise<void> {
  const res = await authedFetch(`/api/profile/ongoing-symptoms/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Failed to delete symptom (${res.status})`);
  }
}
