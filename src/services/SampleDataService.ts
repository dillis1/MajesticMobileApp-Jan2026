import { StressService } from './StressService';
import { generateSampleReadinessData } from './ReadinessService';
import { SleepScoreService } from './SleepScoreService';
import { ReadinessData, SleepScoreData, SleepScoreComponents } from '../types/health';

interface SampleDataState {
  isLoaded: boolean;
  hrvData: {
    value: number;
    date: string;
    heartRate: number;
  } | null;
  readinessData: ReadinessData | null;
  isReadinessLoaded: boolean;
  sleepScoreData: SleepScoreData | null;
  sleepScoreComponents: SleepScoreComponents | null;
  isSleepScoreLoaded: boolean;
}

class SampleDataService {
  private state: SampleDataState = {
    isLoaded: false,
    hrvData: null,
    readinessData: null,
    isReadinessLoaded: false,
    sleepScoreData: null,
    sleepScoreComponents: null,
    isSleepScoreLoaded: false,
  };

  // Get current sample data state
  getState(): SampleDataState {
    return { ...this.state };
  }

  // Load sample data - this makes it available to the rest of the app
  loadSampleData(): void {
    console.log('📊 SampleDataService: Loading sample data for app-wide use');
    this.state.isLoaded = true;
    
    // Generate HRV sample data
    const heartRate = StressService.generateSampleHeartRate();
    const hrvValue = StressService.generateSampleHRV(heartRate);
    
    this.state.hrvData = {
      value: hrvValue,
      date: new Date().toISOString().split('T')[0],
      heartRate: heartRate
    };
    
    console.log('✅ SampleDataService: HRV sample data loaded:', this.state.hrvData);
  }

  // Offload sample data - this removes it from app-wide use
  offloadSampleData(): void {
    console.log('📊 SampleDataService: Offloading sample data');
    this.state.isLoaded = false;
    this.state.hrvData = null;
  }

  // Check if sample data should be used instead of real data
  shouldUseSampleData(): boolean {
    return this.state.isLoaded;
  }

  // Get HRV sample data if loaded
  getHRVSampleData(): { value: number; date: string; heartRate: number } | null {
    return this.state.isLoaded ? this.state.hrvData : null;
  }

  // Force regenerate sample data (useful for testing different values)
  regenerateSampleData(): void {
    if (this.state.isLoaded) {
      console.log('🔄 SampleDataService: Regenerating sample data');
      this.loadSampleData(); // This will overwrite existing data
    }
  }

  // ===== READINESS SAMPLE DATA METHODS =====

  // Load readiness sample data - this makes it available to the rest of the app
  loadReadinessData(): void {
    console.log('📊 SampleDataService: Loading readiness sample data for app-wide use');
    this.state.isReadinessLoaded = true;
    
    // Generate readiness sample data
    this.state.readinessData = generateSampleReadinessData();
    
    console.log('✅ SampleDataService: Readiness sample data loaded:', this.state.readinessData);
  }

  // Offload readiness sample data - this removes it from app-wide use
  offloadReadinessData(): void {
    console.log('📊 SampleDataService: Offloading readiness sample data');
    this.state.isReadinessLoaded = false;
    this.state.readinessData = null;
  }

  // Check if readiness sample data should be used instead of real data
  shouldUseReadinessSampleData(): boolean {
    return this.state.isReadinessLoaded;
  }

  // Get readiness sample data if loaded
  getReadinessSampleData(): ReadinessData | null {
    return this.state.isReadinessLoaded ? this.state.readinessData : null;
  }

  // Get readiness load state
  getReadinessState(): { isReadinessLoaded: boolean; readinessData: ReadinessData | null } {
    return {
      isReadinessLoaded: this.state.isReadinessLoaded,
      readinessData: this.state.readinessData
    };
  }

  // Force regenerate readiness sample data (useful for testing different values)
  regenerateReadinessSampleData(): void {
    if (this.state.isReadinessLoaded) {
      console.log('🔄 SampleDataService: Regenerating readiness sample data');
      this.loadReadinessData(); // This will overwrite existing data
    }
  }

  // ===== SLEEP SCORE SAMPLE DATA METHODS =====

  // Load sleep score sample data - this makes it available to the rest of the app
  loadSleepScoreData(): void {
    console.log('📊 SampleDataService: Loading sleep score sample data for app-wide use');
    this.state.isSleepScoreLoaded = true;
    
    // Generate sleep score sample data
    this.state.sleepScoreData = SleepScoreService.generateSampleSleepData();
    this.state.sleepScoreComponents = SleepScoreService.calculateSleepScore(this.state.sleepScoreData);
    
    console.log('✅ SampleDataService: Sleep score sample data loaded:', this.state.sleepScoreData);
    console.log('✅ SampleDataService: Sleep score components calculated:', this.state.sleepScoreComponents);
  }

  // Offload sleep score sample data - this removes it from app-wide use
  offloadSleepScoreData(): void {
    console.log('📊 SampleDataService: Offloading sleep score sample data');
    this.state.isSleepScoreLoaded = false;
    this.state.sleepScoreData = null;
    this.state.sleepScoreComponents = null;
  }

  // Check if sleep score sample data should be used instead of real data
  shouldUseSleepScoreSampleData(): boolean {
    return this.state.isSleepScoreLoaded;
  }

  // Get sleep score sample data if loaded
  getSleepScoreSampleData(): SleepScoreData | null {
    return this.state.isSleepScoreLoaded ? this.state.sleepScoreData : null;
  }

  // Get sleep score components if loaded
  getSleepScoreComponents(): SleepScoreComponents | null {
    return this.state.isSleepScoreLoaded ? this.state.sleepScoreComponents : null;
  }

  // Get sleep score load state
  getSleepScoreState(): { isSleepScoreLoaded: boolean; sleepScoreData: SleepScoreData | null; sleepScoreComponents: SleepScoreComponents | null } {
    return {
      isSleepScoreLoaded: this.state.isSleepScoreLoaded,
      sleepScoreData: this.state.sleepScoreData,
      sleepScoreComponents: this.state.sleepScoreComponents
    };
  }

  // Force regenerate sleep score sample data (useful for testing different values)
  regenerateSleepScoreSampleData(): void {
    if (this.state.isSleepScoreLoaded) {
      console.log('🔄 SampleDataService: Regenerating sleep score sample data');
      this.loadSleepScoreData(); // This will overwrite existing data
    }
  }
}

// Export singleton instance
export const sampleDataService = new SampleDataService();
export default sampleDataService;
