import { authedFetch, HttpError, parseErrorAndThrow } from './authedFetch';
import type {
  UserProfileResponse,
  Country,
  ChronicCondition,
  Medication,
  Allergy,
} from '../types/healthProfile';

export { HttpError };

// ---------- module-level caches ----------
// LAST_PROFILE: last successful GET /api/profile, used for stale-while-revalidate
// paint on re-entry. Updated after every successful GET and PUT. Cleared on sign-out.
let LAST_PROFILE: UserProfileResponse | null = null;
// COUNTRIES_PROMISE: in-flight (or resolved) country-list fetch. Shared across
// the modal + screen name-resolution effect so simultaneous callers share one
// network round trip. Cleared on real failures (not aborts) so the next caller
// can retry. Cleared on sign-out for consistency.
let COUNTRIES_PROMISE: Promise<Country[]> | null = null;

export function getCachedProfile(): UserProfileResponse | null {
  return LAST_PROFILE;
}

/** Clear all user-scoped service caches. Call from sign-out path. */
export function clearCaches() {
  LAST_PROFILE = null;
  COUNTRIES_PROMISE = null;
}

/**
 * GET /api/profile — returns raw camelCase object, or null when the server
 * responds 404 for a user with no profile row yet. First PUT will create it.
 */
function normalizeProfile(raw: any): UserProfileResponse {
  return {
    ...raw,
    chronicConditions: Array.isArray(raw?.chronicConditions) ? raw.chronicConditions : [],
    allergies: Array.isArray(raw?.allergies) ? raw.allergies : [],
    medications: Array.isArray(raw?.medications) ? raw.medications : [],
  } as UserProfileResponse;
}

export async function fetchProfile(signal?: AbortSignal): Promise<UserProfileResponse | null> {
  const res = await authedFetch('/api/profile', { signal });
  if (res.status === 404) {
    LAST_PROFILE = null;
    return null;
  }
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load profile (${res.status})`);
  const data = normalizeProfile(await res.json());
  LAST_PROFILE = data;
  return data;
}

export interface ProfilePatch {
  sex?: string | null;
  date_of_birth?: string | null;
  height_in?: number | null;
  weight_lb?: number | null;
  preferred_unit_system?: 'US' | 'SI';
  country_of_residence?: string | null;
  ethnicity?: string | null;
  smoker?: boolean | null;
  packs_per_week?: number | null;
  alcohol_drinks_per_week?: number | null;
  pregnant?: boolean | null;
  pregnancy_start_date?: string | null;
  cycle_phase?: string | null;
  family_heart?: boolean | null;
  family_diabetes?: boolean | null;
  family_cancer?: boolean | null;
  family_stroke?: boolean | null;
  high_blood_pressure?: string | null;
  /**
   * Server defaults to [] when omitted, which wipes all user allergies.
   * Always include the full current selection on every PUT.
   */
  allergies: Pick<Allergy, 'allergyType' | 'allergenName'>[];
}

export async function saveProfile(
  patch: ProfilePatch,
  signal?: AbortSignal,
): Promise<UserProfileResponse> {
  const res = await authedFetch('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(patch),
    signal,
  });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to save profile (${res.status})`);
  const data = normalizeProfile(await res.json());
  LAST_PROFILE = data;
  return data;
}

async function doFetchCountries(): Promise<Country[]> {
  const res = await authedFetch('/api/profile/countries');
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load countries (${res.status})`);
  const data = await res.json();
  return Array.isArray(data?.countries) ? data.countries : [];
}

/**
 * Returns the country list. Caches the in-flight promise so concurrent callers
 * share one network round trip; on real failure the cache is cleared so the
 * next caller retries. Aborts from a caller's signal do not poison the cache.
 */
export function fetchCountries(signal?: AbortSignal): Promise<Country[]> {
  if (signal?.aborted) return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
  if (!COUNTRIES_PROMISE) {
    COUNTRIES_PROMISE = doFetchCountries().catch(e => {
      if (e?.name !== 'AbortError') COUNTRIES_PROMISE = null;
      throw e;
    });
  }
  return COUNTRIES_PROMISE;
}

export async function addCondition(
  conditionName: string,
  signal?: AbortSignal,
): Promise<ChronicCondition> {
  const res = await authedFetch('/api/profile/chronic-conditions', {
    method: 'POST',
    body: JSON.stringify({ condition_name: conditionName }),
    signal,
  });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to add condition (${res.status})`);
  const data = await res.json();
  const c = data?.condition ?? {};
  return {
    id: c.id ?? data?.id,
    conditionName: c.condition_name ?? c.conditionName ?? conditionName,
    status: c.status ?? 'Active',
  };
}

export async function deleteCondition(id: number, signal?: AbortSignal): Promise<void> {
  const res = await authedFetch(`/api/profile/chronic-conditions/${id}`, {
    method: 'DELETE',
    signal,
  });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to delete condition (${res.status})`);
}

export interface NewMedication {
  medicationName: string;
  dosageValue?: number | null;
  dosageUnit?: string | null;
  frequency?: string | null;
}

export async function addMedication(
  m: NewMedication,
  signal?: AbortSignal,
): Promise<Medication> {
  const res = await authedFetch('/api/profile/medications', {
    method: 'POST',
    body: JSON.stringify({
      medication_name: m.medicationName,
      dosage_value: m.dosageValue ?? null,
      dosage_unit: m.dosageUnit ?? null,
      frequency: m.frequency ?? null,
    }),
    signal,
  });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to add medication (${res.status})`);
  const data = await res.json();
  const raw = data?.medication ?? {};
  return {
    id: raw.id ?? data?.id,
    medicationName: raw.medication_name ?? raw.medicationName ?? m.medicationName,
    dosageValue: raw.dosage_value ?? raw.dosageValue ?? m.dosageValue ?? null,
    dosageUnit: raw.dosage_unit ?? raw.dosageUnit ?? m.dosageUnit ?? null,
    frequency: raw.frequency ?? m.frequency ?? null,
    frequencyOther: raw.frequency_other ?? raw.frequencyOther ?? null,
  };
}

export async function deleteMedication(id: number, signal?: AbortSignal): Promise<void> {
  const res = await authedFetch(`/api/profile/medications/${id}`, {
    method: 'DELETE',
    signal,
  });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to delete medication (${res.status})`);
}
