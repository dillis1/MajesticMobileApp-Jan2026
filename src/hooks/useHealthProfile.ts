import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchProfile,
  saveProfile,
  getCachedProfile,
  addCondition as apiAddCondition,
  deleteCondition as apiDeleteCondition,
  addMedication as apiAddMedication,
  deleteMedication as apiDeleteMedication,
  ProfilePatch,
  NewMedication,
  HttpError,
} from '../services/HealthProfileService';
import {
  cacheGet,
  cacheSet,
  cacheInvalidate,
  CACHE_KEYS,
  CACHE_TTL_MS,
} from '../services/AppCache';
import type {
  UserProfileResponse,
  ChronicCondition,
  Medication,
  Allergy,
} from '../types/healthProfile';

const EMPTY_PROFILE: UserProfileResponse = {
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
};

export interface UseHealthProfileResult {
  profile: UserProfileResponse | null;
  loading: boolean;
  error: string | null;
  errorStatus: number | null;
  refresh: () => void;

  /** Local draft state layered over server state; dirty=true after any patch. */
  draft: UserProfileResponse;
  dirty: boolean;
  patch: (p: Partial<UserProfileResponse>) => void;
  resetDraft: () => void;

  saving: boolean;
  saveError: string | null;
  save: () => Promise<boolean>;

  addCondition: (name: string) => Promise<void>;
  deleteCondition: (id: number) => Promise<void>;
  addMedication: (m: NewMedication) => Promise<void>;
  deleteMedication: (id: number) => Promise<void>;
}

export function useHealthProfile(): UseHealthProfileResult {
  // Seed from the service-level SWR cache so re-entry paints instantly and
  // the background GET below just revalidates. On logout clearCaches() nulls
  // this out so a new user never sees the previous one's data.
  const cached = getCachedProfile();
  const [profile, setProfile] = useState<UserProfileResponse | null>(cached);
  const [loading, setLoading] = useState(cached == null);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const [draft, setDraft] = useState<UserProfileResponse>(cached ?? EMPTY_PROFILE);
  const [dirty, setDirty] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadCtrl = useRef<AbortController | null>(null);
  const saveCtrl = useRef<AbortController | null>(null);

  // CRITICAL: dirtyRef mirrors `dirty` for use inside async closures. Reading
  // `dirty` directly inside `load`'s async body would close over the value
  // captured when the callback was created (typically false on mount), so the
  // background-refresh suppression below would never fire. This ref is the
  // mechanism that prevents background fetches from clobbering an active edit.
  const dirtyRef = useRef(dirty);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);

  /**
   * Apply a fresh profile to component state. Suppressed when the user is
   * mid-edit (dirtyRef.current === true). Cache writes proceed regardless.
   */
  const applyProfile = useCallback((next: UserProfileResponse) => {
    setProfile(next);
    if (!dirtyRef.current) {
      setDraft(next);
      setDirty(false);
    }
  }, []);

  const load = useCallback(async (options: { useCache?: boolean } = {}) => {
    const { useCache = false } = options;
    loadCtrl.current?.abort();
    const ctrl = new AbortController();
    loadCtrl.current = ctrl;

    setError(null);
    setErrorStatus(null);

    // ── Cache read on initial mount only ────────────────────────────────
    if (useCache) {
      const hit = await cacheGet<UserProfileResponse>(CACHE_KEYS.HEALTH_PROFILE, CACHE_TTL_MS);
      if (ctrl.signal.aborted) return;
      if (hit) {
        applyProfile(hit.data);
        setLoading(false);
        if (!hit.stale) return; // fresh — no network call needed
        // stale: fall through to background refresh (no spinner)
      } else {
        setLoading(true);
      }
    } else {
      setLoading(true);
    }

    try {
      const data = await fetchProfile(ctrl.signal);
      if (ctrl.signal.aborted) return;
      const next = data ?? EMPTY_PROFILE;
      applyProfile(next);
      // Cache write proceeds regardless of dirty state — cache reflects
      // server truth; the user's draft is separate component state.
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, next).catch(() => {});
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setErrorStatus(e instanceof HttpError ? e.status : null);
      setError(e?.message ?? 'Could not load profile');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [applyProfile]);

  useEffect(() => {
    load({ useCache: true }); // initial mount → try cache first
    return () => {
      loadCtrl.current?.abort();
      saveCtrl.current?.abort();
    };
  }, [load]);

  const patch = useCallback((p: Partial<UserProfileResponse>) => {
    setDraft(prev => ({ ...prev, ...p }));
    setDirty(true);
  }, []);

  const resetDraft = useCallback(() => {
    if (profile) setDraft(profile);
    setDirty(false);
  }, [profile]);

  const save = useCallback(async (): Promise<boolean> => {
    saveCtrl.current?.abort();
    const ctrl = new AbortController();
    saveCtrl.current = ctrl;

    setSaving(true);
    setSaveError(null);

    const body: ProfilePatch = {
      sex: draft.sex,
      date_of_birth: draft.dateOfBirth,
      height_in: draft.heightIn,
      weight_lb: draft.weightLb,
      preferred_unit_system: draft.preferredUnitSystem,
      country_of_residence: draft.countryOfResidence,
      ethnicity: draft.ethnicity,
      smoker: draft.smoker,
      packs_per_week: draft.packsPerWeek,
      alcohol_drinks_per_week: draft.alcoholDrinksPerWeek,
      pregnant: draft.pregnant,
      pregnancy_start_date: draft.pregnancyStartDate,
      cycle_phase: draft.cyclePhase,
      family_heart: draft.familyHeart,
      family_diabetes: draft.familyDiabetes,
      family_cancer: draft.familyCancer,
      family_stroke: draft.familyStroke,
      high_blood_pressure: draft.highBloodPressure,
      // Always send the full current selection — server defaults omitted
      // `allergies` to [], which would wipe them.
      allergies: draft.allergies.map(a => ({
        allergyType: a.allergyType,
        allergenName: a.allergenName,
      })),
    };

    try {
      const updated = await saveProfile(body, ctrl.signal);
      if (ctrl.signal.aborted) return false;
      setProfile(updated);
      setDraft(updated);
      setDirty(false);

      // Write the save response directly to cache — same shape as fetchProfile()
      // returns, so direct write is safe (Phase 2, discovery 5: Path A).
      // Failure mode: if cacheSet throws (rare AsyncStorage error), the cache
      // holds the prior pre-save profile within TTL. Background refresh does NOT
      // fire on that mount because cache is fresh-by-TTL even though stale-by-
      // content. Recovery: pull-to-refresh, or up to 24h until TTL expiry.
      // Non-fatal — server has the new profile, in-memory state is correct.
      await cacheSet(CACHE_KEYS.HEALTH_PROFILE, updated).catch(() => {});

      // Age/sex used by useTopRisks live in cache:profile_basics; invalidate
      // so the next mount of TopRisks reflects the saved demographics.
      await cacheInvalidate(CACHE_KEYS.PROFILE_BASICS).catch(() => {});

      return true;
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return false;
      setSaveError(e?.message ?? 'Could not save changes');
      return false;
    } finally {
      if (!ctrl.signal.aborted) setSaving(false);
    }
  }, [draft]);

  /**
   * CRUD helpers mutate both `profile` (committed server state) and `draft`
   * (live editing state) so the UI updates immediately without bumping dirty.
   */
  const applyListChange = useCallback(
    (mutator: (p: UserProfileResponse) => UserProfileResponse) => {
      setProfile(prev => (prev ? mutator(prev) : prev));
      setDraft(prev => mutator(prev));
    },
    [],
  );

  const addCondition = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const exists = draft.chronicConditions.some(
        c => c.conditionName.toLowerCase() === trimmed.toLowerCase(),
      );
      if (exists) throw new Error('Already on your list');
      const created = await apiAddCondition(trimmed);
      applyListChange(p => ({
        ...p,
        chronicConditions: [...p.chronicConditions, created],
      }));
    },
    [draft.chronicConditions, applyListChange],
  );

  const deleteCondition = useCallback(
    async (id: number) => {
      await apiDeleteCondition(id);
      applyListChange(p => ({
        ...p,
        chronicConditions: p.chronicConditions.filter(c => c.id !== id),
      }));
    },
    [applyListChange],
  );

  const addMedication = useCallback(
    async (m: NewMedication) => {
      const created = await apiAddMedication(m);
      applyListChange(p => ({
        ...p,
        medications: [...p.medications, created],
      }));
    },
    [applyListChange],
  );

  const deleteMedication = useCallback(
    async (id: number) => {
      await apiDeleteMedication(id);
      applyListChange(p => ({
        ...p,
        medications: p.medications.filter(m => m.id !== id),
      }));
    },
    [applyListChange],
  );

  return {
    profile,
    loading,
    error,
    errorStatus,
    // Explicit refresh from UI bypasses cache — user wants live data
    refresh: () => load({}),
    draft,
    dirty,
    patch,
    resetDraft,
    saving,
    saveError,
    save,
    addCondition,
    deleteCondition,
    addMedication,
    deleteMedication,
  };
}

export { type Allergy, type ChronicCondition, type Medication };
