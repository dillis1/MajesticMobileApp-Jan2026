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

  const load = useCallback(async () => {
    loadCtrl.current?.abort();
    const ctrl = new AbortController();
    loadCtrl.current = ctrl;

    setLoading(true);
    setError(null);
    setErrorStatus(null);

    try {
      const data = await fetchProfile(ctrl.signal);
      if (ctrl.signal.aborted) return;
      const next = data ?? EMPTY_PROFILE;
      setProfile(next);
      setDraft(next);
      setDirty(false);
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') return;
      setErrorStatus(e instanceof HttpError ? e.status : null);
      setError(e?.message ?? 'Could not load profile');
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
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
    refresh: load,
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
