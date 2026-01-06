import AsyncStorage from '@react-native-async-storage/async-storage';
import { StressV1_4State } from './StressServiceV1_4';

const STRESS_V1_4_STATE_KEY = '@stress_v1_4_state';

export interface PersistedStressState extends StressV1_4State {
  lastCompletedWindowStart: number;
  lastResetDate: string;
}

export class StressStatePersistenceService {
  static async saveState(state: StressV1_4State, lastWindowStart: number, resetDate: string): Promise<void> {
    try {
      const persisted: PersistedStressState = {
        ...state,
        lastCompletedWindowStart: lastWindowStart,
        lastResetDate: resetDate,
      };
      await AsyncStorage.setItem(STRESS_V1_4_STATE_KEY, JSON.stringify(persisted));
    } catch (error) {
      console.error('Error saving stress state:', error);
    }
  }
  
  static async loadState(): Promise<PersistedStressState | null> {
    try {
      const json = await AsyncStorage.getItem(STRESS_V1_4_STATE_KEY);
      if (!json) return null;
      const parsed = JSON.parse(json) as PersistedStressState;
      if (!parsed.baselines || !parsed.historicalData) return null;
      return parsed;
    } catch (error) {
      console.error('Error loading stress state:', error);
      return null;
    }
  }
  
  static async clearState(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STRESS_V1_4_STATE_KEY);
    } catch (error) {
      console.error('Error clearing stress state:', error);
    }
  }
}

