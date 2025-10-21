import { StressService } from './StressService';
import { generateSampleReadinessData } from './ReadinessService';
import { SleepScoreService } from './SleepScoreService';
import { TrainingLoadService } from './TrainingLoadService';
import { StabilityDataFetcher } from './StabilityDataFetcher';
import { HealthStabilityService } from './HealthStabilityService';
import { ReadinessData, SleepScoreData, SleepScoreComponents, StabilityData, StabilityScoreComponents, FitnessData } from '../types/health';
import { TrainingLoadMetrics, UserProfile } from '../types/trainingLoad';
import { FitnessService } from './FitnessService';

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
  trainingLoadData: TrainingLoadMetrics | null;
  isTrainingLoadLoaded: boolean;
  stabilityData: StabilityData | null;
  stabilityComponents: StabilityScoreComponents | null;
  isStabilityLoaded: boolean;
  fitnessData: FitnessData | null;
  isFitnessLoaded: boolean;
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
    trainingLoadData: null,
    isTrainingLoadLoaded: false,
    stabilityData: null,
    stabilityComponents: null,
    isStabilityLoaded: false,
    fitnessData: null,
    isFitnessLoaded: false,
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

  // ===== TRAINING LOAD SAMPLE DATA METHODS =====

  // Load training load sample data - this makes it available to the rest of the app
  loadTrainingLoadData(): void {
    console.log('📊 SampleDataService: Loading training load sample data for app-wide use');
    this.state.isTrainingLoadLoaded = true;
    
    // Generate training load sample data
    this.state.trainingLoadData = this.generateSampleTrainingLoadData();
    
    console.log('✅ SampleDataService: Training load sample data loaded:', this.state.trainingLoadData);
  }

  // Offload training load sample data - this removes it from app-wide use
  offloadTrainingLoadData(): void {
    console.log('📊 SampleDataService: Offloading training load sample data');
    this.state.isTrainingLoadLoaded = false;
    this.state.trainingLoadData = null;
  }

  // Check if training load sample data should be used instead of real data
  shouldUseTrainingLoadSampleData(): boolean {
    return this.state.isTrainingLoadLoaded;
  }

  // Get training load sample data if loaded
  getTrainingLoadSampleData(): TrainingLoadMetrics | null {
    return this.state.isTrainingLoadLoaded ? this.state.trainingLoadData : null;
  }

  // Get training load load state
  getTrainingLoadState(): { isTrainingLoadLoaded: boolean; trainingLoadData: TrainingLoadMetrics | null } {
    return {
      isTrainingLoadLoaded: this.state.isTrainingLoadLoaded,
      trainingLoadData: this.state.trainingLoadData
    };
  }

  // Force regenerate training load sample data (useful for testing different values)
  regenerateTrainingLoadSampleData(): void {
    if (this.state.isTrainingLoadLoaded) {
      console.log('🔄 SampleDataService: Regenerating training load sample data');
      this.loadTrainingLoadData(); // This will overwrite existing data
    }
  }

  // Generate realistic sample training load data
  private generateSampleTrainingLoadData(): TrainingLoadMetrics {
    // Generate realistic values based on typical training patterns
    const baseAcuteLoad = 200 + Math.random() * 400; // 200-600
    const baseChronicLoad = 300 + Math.random() * 300; // 300-600
    const loadRatio = baseAcuteLoad / baseChronicLoad;

    // Generate realistic load focus distribution
    const lowAerobic = 40 + Math.random() * 25; // 40-65%
    const highAerobic = 25 + Math.random() * 20; // 25-45%
    const anaerobic = 10 + Math.random() * 15; // 10-25%

    // Normalize to ensure they add up to ~100%
    const total = lowAerobic + highAerobic + anaerobic;
    const normalizedLowAerobic = (lowAerobic / total) * 100;
    const normalizedHighAerobic = (highAerobic / total) * 100;
    const normalizedAnaerobic = (anaerobic / total) * 100;

    return {
      acuteLoad: Math.round(baseAcuteLoad),
      chronicLoad: Math.round(baseChronicLoad),
      loadRatio: parseFloat(loadRatio.toFixed(2)),
      loadFocus: {
        lowAerobic: parseFloat(normalizedLowAerobic.toFixed(1)),
        highAerobic: parseFloat(normalizedHighAerobic.toFixed(1)),
        anaerobic: parseFloat(normalizedAnaerobic.toFixed(1)),
      },
      lastWorkoutEPOC: Math.round(50 + Math.random() * 100), // 50-150
      lastWorkoutDate: this.generateRecentWorkoutDate(),
      totalWorkouts7d: Math.floor(Math.random() * 4) + 2, // 2-5 workouts
      totalWorkouts28d: Math.floor(Math.random() * 10) + 8, // 8-17 workouts
    };
  }

  // Generate a recent workout date (within last 3 days)
  private generateRecentWorkoutDate(): string {
    const now = new Date();
    const daysAgo = Math.floor(Math.random() * 3); // 0-2 days ago
    const workoutDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    
    // Add random time within the day
    workoutDate.setHours(6 + Math.floor(Math.random() * 12), Math.floor(Math.random() * 60), 0, 0);
    
    return workoutDate.toISOString();
  }

  // Stability Data Methods
  async loadStabilityData(): Promise<void> {
    console.log('📊 SampleDataService: Loading stability sample data for app-wide use');
    this.state.isStabilityLoaded = true;
    
    try {
      // Generate stability sample data
      const stabilityData = await StabilityDataFetcher.fetchStabilityData();
      const stabilityComponents = HealthStabilityService.calculateStabilityScore(stabilityData);
      
      this.state.stabilityData = stabilityData;
      this.state.stabilityComponents = stabilityComponents;
      
      console.log('✅ Stability sample data loaded successfully');
    } catch (error) {
      console.error('❌ Error loading stability sample data:', error);
      this.state.isStabilityLoaded = false;
    }
  }

  async regenerateStabilitySampleData(): Promise<void> {
    if (!this.state.isStabilityLoaded) {
      console.warn('⚠️ Cannot regenerate stability data - not loaded');
      return;
    }

    console.log('🔄 SampleDataService: Regenerating stability sample data');
    
    try {
      // Generate new stability sample data
      const stabilityData = await StabilityDataFetcher.fetchStabilityData();
      const stabilityComponents = HealthStabilityService.calculateStabilityScore(stabilityData);
      
      this.state.stabilityData = stabilityData;
      this.state.stabilityComponents = stabilityComponents;
      
      console.log('✅ Stability sample data regenerated successfully');
    } catch (error) {
      console.error('❌ Error regenerating stability sample data:', error);
    }
  }

  offloadStabilityData(): void {
    console.log('📊 SampleDataService: Offloading stability sample data');
    this.state.isStabilityLoaded = false;
    this.state.stabilityData = null;
    this.state.stabilityComponents = null;
  }

  getStabilityState(): { 
    isStabilityLoaded: boolean; 
    stabilityData: StabilityData | null; 
    stabilityComponents: StabilityScoreComponents | null; 
  } {
    return {
      isStabilityLoaded: this.state.isStabilityLoaded,
      stabilityData: this.state.stabilityData,
      stabilityComponents: this.state.stabilityComponents,
    };
  }

  // ===== FITNESS SAMPLE DATA METHODS =====

  // Load fitness sample data - this makes it available to the rest of the app
  loadFitnessData(): void {
    console.log('📊 SampleDataService: Loading fitness sample data for app-wide use');
    this.state.isFitnessLoaded = true;
    
    // Generate fitness sample data using FitnessService
    const vo2MaxSamples = FitnessService.generateSampleVO2MaxData(12); // Generate 12 samples
    const userAge = 30; // Default age
    const userSex: 'male' | 'female' = 'male'; // Default sex
    
    this.state.fitnessData = FitnessService.calculateFitnessScore(vo2MaxSamples, userAge, userSex);
    
    console.log('✅ SampleDataService: Fitness sample data loaded:', this.state.fitnessData);
  }

  // Offload fitness sample data - this removes it from app-wide use
  offloadFitnessData(): void {
    console.log('📊 SampleDataService: Offloading fitness sample data');
    this.state.isFitnessLoaded = false;
    this.state.fitnessData = null;
  }

  // Check if fitness sample data should be used instead of real data
  shouldUseFitnessSampleData(): boolean {
    return this.state.isFitnessLoaded;
  }

  // Get fitness sample data if loaded
  getFitnessSampleData(): FitnessData | null {
    return this.state.isFitnessLoaded ? this.state.fitnessData : null;
  }

  // Get fitness load state
  getFitnessState(): { isFitnessLoaded: boolean; fitnessData: FitnessData | null } {
    return {
      isFitnessLoaded: this.state.isFitnessLoaded,
      fitnessData: this.state.fitnessData
    };
  }

  // Force regenerate fitness sample data (useful for testing different values)
  regenerateFitnessSampleData(): void {
    if (this.state.isFitnessLoaded) {
      console.log('🔄 SampleDataService: Regenerating fitness sample data');
      this.loadFitnessData(); // This will overwrite existing data
    }
  }
}

// Export singleton instance
export const sampleDataService = new SampleDataService();
export default sampleDataService;
