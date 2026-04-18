import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchDiseaseEducation,
  fetchNextTests,
  fetchPersonalizedRisks,
  fetchPopulationRisks,
  fetchProfileBasics,
} from '../services/TopRisksService';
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
    fetchProfileBasics().then(p => {
      if (!cancelled) {
        setProfile(p);
        setProfileLoaded(true);
      }
    });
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

  const loadPopulation = useCallback(async (age: number, sex: string) => {
    setPopulation({ data: null, loading: true, error: null });
    try {
      const data = await fetchPopulationRisks(age, sex);
      setPopulation({ data, loading: false, error: null });
    } catch (e: any) {
      setPopulation({ data: null, loading: false, error: e?.message || 'Failed to load' });
    }
  }, []);

  const loadPersonalized = useCallback(async () => {
    setPersonalized({ data: null, loading: true, error: null });
    try {
      const data = await fetchPersonalizedRisks();
      setPersonalized({ data, loading: false, error: null });
    } catch (e: any) {
      setPersonalized({ data: null, loading: false, error: e?.message || 'Failed to load' });
    }
  }, []);

  const loadNextTests = useCallback(async () => {
    setNextTests({ data: null, loading: true, error: null });
    try {
      const data = await fetchNextTests();
      setNextTests({ data, loading: false, error: null });
    } catch (e: any) {
      setNextTests({ data: null, loading: false, error: e?.message || 'Failed to load' });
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
