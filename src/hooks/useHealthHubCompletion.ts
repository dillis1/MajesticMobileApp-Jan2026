import { useState, useCallback, useEffect } from 'react';
import { isTopRisksCompleted } from '../services/TopRisksCompletion';
import { isSymptomsSignaled } from '../services/SymptomsCompletion';
import { fetchProfile } from '../services/HealthProfileService';
import { listUploads } from '../services/LabResultsService';

interface CompletionData {
  topRisksComplete: boolean;
  healthProfileComplete: boolean;
  symptomsSignaled: boolean;
  hasLab: boolean;
  minimumContextMet: boolean;
  loading: boolean;
}

export interface CompletionState extends CompletionData {
  refresh: () => Promise<void>;
}

const initialLoadingState: CompletionData = {
  topRisksComplete: false,
  healthProfileComplete: false,
  symptomsSignaled: false,
  hasLab: false,
  minimumContextMet: false,
  loading: true,
};

// Module-level cache — survives remounts, cleared on sign-out if needed
let cachedCompletionState: CompletionData | null = null;

function isProfileComplete(profile: { sex?: string | null; dateOfBirth?: string | null } | null): boolean {
  return profile != null && profile.sex != null && profile.dateOfBirth != null;
}

export function useHealthHubCompletion(): CompletionState {
  const [state, setState] = useState<CompletionData>(() => {
    if (cachedCompletionState) {
      return { ...cachedCompletionState, loading: false };
    }
    return initialLoadingState;
  });

  const load = useCallback(async () => {
    const hasCache = cachedCompletionState !== null;
    if (!hasCache) {
      setState(prev => ({ ...prev, loading: true }));
    }

    const [topRisks, symptoms, profile, uploads] = await Promise.allSettled([
      isTopRisksCompleted(),
      isSymptomsSignaled(),
      fetchProfile(),
      listUploads(),
    ]);

    const topRisksComplete = topRisks.status === 'fulfilled' ? topRisks.value : false;
    const symptomsSignaled = symptoms.status === 'fulfilled' ? symptoms.value : false;
    const healthProfileComplete =
      profile.status === 'fulfilled' ? isProfileComplete(profile.value) : false;
    const hasLab =
      uploads.status === 'fulfilled'
        ? uploads.value.uploads.some(u => u.processing_status === 'completed')
        : false;
    const minimumContextMet =
      topRisksComplete && healthProfileComplete && (symptomsSignaled || hasLab);

    const nextState: CompletionData = {
      topRisksComplete,
      healthProfileComplete,
      symptomsSignaled,
      hasLab,
      minimumContextMet,
      loading: false,
    };
    cachedCompletionState = nextState;
    setState(nextState);
  }, []);

  useEffect(() => { load(); }, [load]);

  return { ...state, refresh: load };
}
