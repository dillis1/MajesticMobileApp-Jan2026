import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchDiseaseEducation,
  fetchNextTests,
  fetchPersonalizedRisks,
  fetchPopulationRisks,
  fetchProfileBasics,
} from '../services/TopRisksService';
import { cacheGet, cacheSet, CACHE_KEYS, CACHE_TTL_MS } from '../services/AppCache';
import type {
  DiseaseEducation,
  EducationMap,
  NextTestsResponse,
  ProfileBasics,
  RisksResponse,
} from '../types/topRisks';

interface StepState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

const initial = <T,>(): StepState<T> => ({ data: null, loading: false, error: null });

export function useTopRisks() {
  const [profile, setProfile] = useState<ProfileBasics>({});
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [population, setPopulation] = useState<StepState<RisksResponse>>(initial);
  const [personalized, setPersonalized] = useState<StepState<RisksResponse>>(initial);
  const [nextTests, setNextTests] = useState<StepState<NextTestsResponse>>(initial);
  const [education, setEducation] = useState<EducationMap>({});
  const educationFetched = useRef(false);

  useEffect(() => {
    let cancelled = false;

    // ── Profile basics: try cache first, background-refresh if stale ─────
    (async () => {
      const cached = await cacheGet<ProfileBasics>(CACHE_KEYS.PROFILE_BASICS, CACHE_TTL_MS);
      if (cached && !cancelled) {
        setProfile(cached.data);
        setProfileLoaded(true);
        if (!cached.stale) return;
      }
      // No cache or stale — fetch live
      fetchProfileBasics().then(p => {
        if (cancelled) return;
        setProfile(p);
        setProfileLoaded(true);
        // Only cache if we actually got age or sex — don't cache empty profiles
        if (p.age || p.sex) {
          cacheSet(CACHE_KEYS.PROFILE_BASICS, p).catch(() => {});
        }
      });
    })();

    // ── Disease education: now local (bundled JSON), fetch is instant ─────
    if (!educationFetched.current) {
      educationFetched.current = true;
      fetchDiseaseEducation()
        .then((list: DiseaseEducation[]) => {
          if (cancelled) return;
          const map: EducationMap = {};
          for (const d of list) {
            if (d?.disease_name) map[d.disease_name.toLowerCase()] = d;
          }
          setEducation(map);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, []);

  // ── Population risks: now a local lookup — instant, no spinner ──────────
  const loadPopulation = useCallback(async (age: number, sex: string) => {
    setPopulation({ data: null, loading: true, error: null });
    try {
      const data = await fetchPopulationRisks(age, sex);
      setPopulation({ data, loading: false, error: null });
    } catch (e: any) {
      setPopulation({ data: null, loading: false, error: e?.message || 'Failed to load' });
    }
  }, []);

  // ── Personalized risks: cache-first, background-refresh if stale ────────
  const loadPersonalized = useCallback(async () => {
    // Try cache first
    const cached = await cacheGet<RisksResponse>(CACHE_KEYS.PERSONALIZED_RISKS, CACHE_TTL_MS);
    if (cached) {
      setPersonalized({ data: cached.data, loading: false, error: null });
      if (!cached.stale) return;
      // Stale: refresh in background (no spinner — data already shown)
    } else {
      setPersonalized({ data: null, loading: true, error: null });
    }

    try {
      const data = await fetchPersonalizedRisks();
      setPersonalized({ data, loading: false, error: null });
      await cacheSet(CACHE_KEYS.PERSONALIZED_RISKS, data);
    } catch (e: any) {
      // Only show error if nothing was displayed from cache
      setPersonalized(prev =>
        prev.data
          ? { ...prev, loading: false } // keep cached data, silently fail bg refresh
          : { data: null, loading: false, error: e?.message || 'Failed to load' },
      );
    }
  }, []);

  // ── Next tests: cache-first, background-refresh if stale ────────────────
  const loadNextTests = useCallback(async () => {
    const cached = await cacheGet<NextTestsResponse>(CACHE_KEYS.NEXT_TESTS, CACHE_TTL_MS);
    if (cached) {
      setNextTests({ data: cached.data, loading: false, error: null });
      if (!cached.stale) return;
    } else {
      setNextTests({ data: null, loading: true, error: null });
    }

    try {
      const data = await fetchNextTests();
      setNextTests({ data, loading: false, error: null });
      await cacheSet(CACHE_KEYS.NEXT_TESTS, data);
    } catch (e: any) {
      setNextTests(prev =>
        prev.data
          ? { ...prev, loading: false }
          : { data: null, loading: false, error: e?.message || 'Failed to load' },
      );
    }
  }, []);

  const setProfileOverride = useCallback((p: ProfileBasics) => {
    setProfile(prev => ({ ...prev, ...p }));
  }, []);

  const getEducation = useCallback(
    (diseaseName: string): DiseaseEducation | undefined => {
      if (!diseaseName) return undefined;
      const key = diseaseName.toLowerCase();
      if (education[key]) return education[key];
      for (const k of Object.keys(education)) {
        if (k.includes(key) || key.includes(k)) return education[k];
      }
      return undefined;
    },
    [education],
  );

  return {
    profile,
    profileLoaded,
    setProfileOverride,
    population,
    personalized,
    nextTests,
    getEducation,
    loadPopulation,
    loadPersonalized,
    loadNextTests,
  };
}
