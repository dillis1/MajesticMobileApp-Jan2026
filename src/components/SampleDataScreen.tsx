import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { StressService } from '../services/StressService';
import { sampleDataService } from '../services/SampleDataService';
import { generateSampleReadinessData } from '../services/ReadinessService';
import { SleepScoreData, SleepScoreComponents } from '../types/health';
import { TrainingLoadMetrics } from '../types/trainingLoad';
import { MajesticAgeData } from '../types/majesticAge';

interface SampleDataScreenProps {
  onClose: () => void;
  onTrainingLoadStateChange?: () => void;
}

interface HRVSampleData {
  value: number;
  date: string;
  heartRate: number;
}

const SampleDataScreen: React.FC<SampleDataScreenProps> = ({ onClose, onTrainingLoadStateChange }) => {
  const [isHRVExpanded, setIsHRVExpanded] = useState(false);
  const [isReadinessExpanded, setIsReadinessExpanded] = useState(false);
  const [isSleepScoreExpanded, setIsSleepScoreExpanded] = useState(false);
  const [isTrainingLoadExpanded, setIsTrainingLoadExpanded] = useState(false);
  const [isStabilityExpanded, setIsStabilityExpanded] = useState(false);
  const [isFitnessExpanded, setIsFitnessExpanded] = useState(false);
  const [isMajesticAgeExpanded, setIsMajesticAgeExpanded] = useState(false);
  const [isHRVLoaded, setIsHRVLoaded] = useState(false);
  const [isReadinessLoaded, setIsReadinessLoaded] = useState(false);
  const [isSleepScoreLoaded, setIsSleepScoreLoaded] = useState(false);
  const [isTrainingLoadLoaded, setIsTrainingLoadLoaded] = useState(false);
  const [isStabilityLoaded, setIsStabilityLoaded] = useState(false);
  const [isFitnessLoaded, setIsFitnessLoaded] = useState(false);
  const [isMajesticAgeLoaded, setIsMajesticAgeLoaded] = useState(false);
  const [hrvSampleData, setHrvSampleData] = useState<HRVSampleData | null>(null);
  const [readinessSampleData, setReadinessSampleData] = useState<any>(null);
  const [sleepScoreData, setSleepScoreData] = useState<SleepScoreData | null>(null);
  const [sleepScoreComponents, setSleepScoreComponents] = useState<SleepScoreComponents | null>(null);
  const [trainingLoadData, setTrainingLoadData] = useState<TrainingLoadMetrics | null>(null);
  const [stabilityData, setStabilityData] = useState<any>(null);
  const [stabilityComponents, setStabilityComponents] = useState<any>(null);
  const [fitnessData, setFitnessData] = useState<any>(null);
  const [fitnessComponents, setFitnessComponents] = useState<any>(null);
  const [majesticAgeData, setMajesticAgeData] = useState<MajesticAgeData | null>(null);

  // Sync with the global sample data service
  useEffect(() => {
    const state = sampleDataService.getState();
    setIsHRVLoaded(state.isLoaded);
    setHrvSampleData(state.hrvData);
    
    const readinessState = sampleDataService.getReadinessState();
    setIsReadinessLoaded(readinessState.isReadinessLoaded);
    setReadinessSampleData(readinessState.readinessData);
    
    const sleepScoreState = sampleDataService.getSleepScoreState();
    setIsSleepScoreLoaded(sleepScoreState.isSleepScoreLoaded);
    setSleepScoreData(sleepScoreState.sleepScoreData);
    setSleepScoreComponents(sleepScoreState.sleepScoreComponents);
    
    const trainingLoadState = sampleDataService.getTrainingLoadState();
    setIsTrainingLoadLoaded(trainingLoadState.isTrainingLoadLoaded);
    setTrainingLoadData(trainingLoadState.trainingLoadData);
    
    // Initialize stability state from sample data service
    const stabilityState = sampleDataService.getStabilityState();
    setIsStabilityLoaded(stabilityState.isStabilityLoaded);
    setStabilityData(stabilityState.stabilityData);
    setStabilityComponents(stabilityState.stabilityComponents);
    
    // Initialize fitness state from sample data service
    const fitnessState = sampleDataService.getFitnessState();
    setIsFitnessLoaded(fitnessState.isFitnessLoaded);
    setFitnessData(fitnessState.fitnessData);
    if (fitnessState.fitnessData) {
      setFitnessComponents(fitnessState.fitnessData.components);
    }
    
    // Initialize Majestic Age state from sample data service
    const majesticAgeState = sampleDataService.getMajesticAgeState();
    setIsMajesticAgeLoaded(majesticAgeState.isMajesticAgeLoaded);
    setMajesticAgeData(majesticAgeState.majesticAgeData);
  }, []);

  const generateHRVSampleData = () => {
    // Regenerate sample data in the service
    sampleDataService.regenerateSampleData();
    
    // Update local state to reflect changes
    const state = sampleDataService.getState();
    setHrvSampleData(state.hrvData);
  };

  const toggleHRVLoad = () => {
    if (isHRVLoaded) {
      // Offload sample data from app-wide use
      sampleDataService.offloadSampleData();
      setIsHRVLoaded(false);
      setHrvSampleData(null);
    } else {
      // Load sample data for app-wide use
      sampleDataService.loadSampleData();
      setIsHRVLoaded(true);
      const state = sampleDataService.getState();
      setHrvSampleData(state.hrvData);
    }
  };

  const generateReadinessSampleData = () => {
    if (isReadinessLoaded) {
      sampleDataService.regenerateReadinessSampleData();
      const state = sampleDataService.getReadinessState();
      setReadinessSampleData(state.readinessData);
    }
  };

  const toggleReadinessLoad = () => {
    if (isReadinessLoaded) {
      sampleDataService.offloadReadinessData();
      setIsReadinessLoaded(false);
      setReadinessSampleData(null);
    } else {
      sampleDataService.loadReadinessData();
      setIsReadinessLoaded(true);
      const state = sampleDataService.getReadinessState();
      setReadinessSampleData(state.readinessData);
    }
  };

  const generateSleepScoreSampleData = () => {
    if (isSleepScoreLoaded) {
      sampleDataService.regenerateSleepScoreSampleData();
      const state = sampleDataService.getSleepScoreState();
      setSleepScoreData(state.sleepScoreData);
      setSleepScoreComponents(state.sleepScoreComponents);
    }
  };

  const toggleSleepScoreLoad = () => {
    if (isSleepScoreLoaded) {
      sampleDataService.offloadSleepScoreData();
      setIsSleepScoreLoaded(false);
      setSleepScoreData(null);
      setSleepScoreComponents(null);
    } else {
      sampleDataService.loadSleepScoreData();
      setIsSleepScoreLoaded(true);
      const state = sampleDataService.getSleepScoreState();
      setSleepScoreData(state.sleepScoreData);
      setSleepScoreComponents(state.sleepScoreComponents);
    }
  };

  const generateTrainingLoadSampleData = () => {
    if (isTrainingLoadLoaded) {
      // Regenerate sample data in the service
      sampleDataService.regenerateTrainingLoadSampleData();
      
      // Update local state to reflect changes
      const state = sampleDataService.getTrainingLoadState();
      setTrainingLoadData(state.trainingLoadData);
      
      // Notify parent component of state change
      onTrainingLoadStateChange?.();
    }
  };

  const toggleTrainingLoadLoad = () => {
    if (isTrainingLoadLoaded) {
      // Offload sample data from app-wide use
      sampleDataService.offloadTrainingLoadData();
      setIsTrainingLoadLoaded(false);
      setTrainingLoadData(null);
    } else {
      // Load sample data for app-wide use
      sampleDataService.loadTrainingLoadData();
      setIsTrainingLoadLoaded(true);
      const state = sampleDataService.getTrainingLoadState();
      setTrainingLoadData(state.trainingLoadData);
    }
    
    // Notify parent component of state change
    onTrainingLoadStateChange?.();
  };

  const generateStabilitySampleData = async () => {
    if (isStabilityLoaded) {
      try {
        // Regenerate sample data in the service
        await sampleDataService.regenerateStabilitySampleData();
        
        // Update local state to reflect changes
        const state = sampleDataService.getStabilityState();
        setStabilityData(state.stabilityData);
        setStabilityComponents(state.stabilityComponents);
        
        console.log('✅ Stability sample data regenerated');
      } catch (error) {
        console.error('❌ Error generating stability sample data:', error);
      }
    }
  };

  const toggleStabilityLoad = async () => {
    if (isStabilityLoaded) {
      // Offload sample data from app-wide use
      sampleDataService.offloadStabilityData();
      setIsStabilityLoaded(false);
      setStabilityData(null);
      setStabilityComponents(null);
    } else {
      // Load sample data for app-wide use
      await sampleDataService.loadStabilityData();
      const state = sampleDataService.getStabilityState();
      setIsStabilityLoaded(state.isStabilityLoaded);
      setStabilityData(state.stabilityData);
      setStabilityComponents(state.stabilityComponents);
    }
  };

  const generateFitnessSampleData = async () => {
    if (isFitnessLoaded) {
      try {
        // Regenerate sample data in the service
        sampleDataService.regenerateFitnessSampleData();
        
        // Update local state to reflect changes
        const state = sampleDataService.getFitnessState();
        setFitnessData(state.fitnessData);
        
        console.log('✅ Fitness sample data regenerated');
      } catch (error) {
        console.error('❌ Error generating fitness sample data:', error);
      }
    }
  };

  const toggleFitnessLoad = async () => {
    if (isFitnessLoaded) {
      // Offload sample data from app-wide use
      sampleDataService.offloadFitnessData();
      setIsFitnessLoaded(false);
      setFitnessData(null);
      setFitnessComponents(null);
    } else {
      // Load sample data for app-wide use
      sampleDataService.loadFitnessData();
      const state = sampleDataService.getFitnessState();
      setIsFitnessLoaded(state.isFitnessLoaded);
      setFitnessData(state.fitnessData);
      if (state.fitnessData) {
        setFitnessComponents(state.fitnessData.components);
      }
    }
  };

  const generateMajesticAgeSampleData = () => {
    if (isMajesticAgeLoaded) {
      sampleDataService.regenerateMajesticAgeSampleData();
      const state = sampleDataService.getMajesticAgeState();
      setMajesticAgeData(state.majesticAgeData);
    }
  };

  const toggleMajesticAgeLoad = () => {
    if (isMajesticAgeLoaded) {
      // Offload sample data from app-wide use
      sampleDataService.offloadMajesticAgeData();
      setIsMajesticAgeLoaded(false);
      setMajesticAgeData(null);
    } else {
      // Load sample data for app-wide use
      sampleDataService.loadMajesticAgeData();
      const state = sampleDataService.getMajesticAgeState();
      setIsMajesticAgeLoaded(state.isMajesticAgeLoaded);
      setMajesticAgeData(state.majesticAgeData);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Sample Data</Text>
      </View>
      
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.label}>Sample Data</Text>
        <Text style={styles.description}>
          This is the Sample Data screen. You can manage sample data settings and configurations here.
        </Text>

        <View style={styles.listSection}>
          <Text style={styles.sectionTitle}>Available Sample Data</Text>
          
          <TouchableOpacity 
            style={styles.listItem}
            onPress={() => setIsHRVExpanded(!isHRVExpanded)}
            activeOpacity={0.7}
          >
            <View style={styles.listItemHeader}>
              <Text style={styles.listItemText}>HRV</Text>
              <Text style={styles.expandIcon}>
                {isHRVExpanded ? '▼' : '▶'}
              </Text>
            </View>
          </TouchableOpacity>

          {isHRVExpanded && (
            <View style={styles.expandedContent}>
              <View style={styles.sampleDataSection}>
                <Text style={styles.subsectionTitle}>Sample Data</Text>
                
                {isHRVLoaded && hrvSampleData ? (
                  <View style={styles.sampleDataDisplay}>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Date:</Text>
                      <Text style={styles.sampleDataValue}>{hrvSampleData.date}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Value:</Text>
                      <Text style={styles.sampleDataValue}>{hrvSampleData.value.toFixed(1)} ms</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Heart Rate:</Text>
                      <Text style={styles.sampleDataValue}>{hrvSampleData.heartRate} bpm</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Status:</Text>
                      <Text style={[
                        styles.sampleDataValue, 
                        hrvSampleData.value >= 30 ? styles.statusGood : 
                        hrvSampleData.value >= 20 ? styles.statusFair : styles.statusPoor
                      ]}>
                        {hrvSampleData.value >= 30 ? 'Good' : hrvSampleData.value >= 20 ? 'Fair' : 'Poor'}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.noDataContainer}>
                    <Text style={styles.noDataText}>
                      {isHRVLoaded ? 'Sample data generated but not visible' : 'Sample data not loaded'}
                    </Text>
                    <Text style={styles.noDataSubtext}>
                      {isHRVLoaded ? 'Sample data is loaded for app-wide use' : 'Load sample data to make it available to the app'}
                    </Text>
                  </View>
                )}
                
                <TouchableOpacity 
                  style={[
                    styles.generateButton,
                    !isHRVLoaded && styles.generateButtonDisabled
                  ]}
                  onPress={generateHRVSampleData}
                  activeOpacity={0.8}
                  disabled={!isHRVLoaded}
                >
                  <Text style={[
                    styles.generateButtonText,
                    !isHRVLoaded && styles.generateButtonTextDisabled
                  ]}>
                    {isHRVLoaded && hrvSampleData ? 'Regenerate Sample Data' : 'Generate Sample Data'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[
                    styles.toggleButton,
                    isHRVLoaded ? styles.toggleButtonLoaded : styles.toggleButtonUnloaded
                  ]}
                  onPress={toggleHRVLoad}
                  activeOpacity={0.8}
                >
                  <Text style={[
                    styles.toggleButtonText,
                    isHRVLoaded ? styles.toggleButtonTextLoaded : styles.toggleButtonTextUnloaded
                  ]}>
                    {isHRVLoaded ? 'Offload Sample Data' : 'Load Sample Data'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity 
            style={styles.listItem}
            onPress={() => setIsReadinessExpanded(!isReadinessExpanded)}
            activeOpacity={0.7}
          >
            <View style={styles.listItemHeader}>
              <Text style={styles.listItemText}>Readiness Data</Text>
              <Text style={styles.expandIcon}>
                {isReadinessExpanded ? '▼' : '▶'}
              </Text>
            </View>
          </TouchableOpacity>

          {isReadinessExpanded && (
            <View style={styles.expandedContent}>
              <View style={styles.sampleDataSection}>
                <Text style={styles.subsectionTitle}>Readiness Sample Data</Text>
                
                {isReadinessLoaded && readinessSampleData ? (
                  <View style={styles.sampleDataDisplay}>
                    {/* Heart Rate Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Heart Rate Metrics</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>RHR (min):</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.RHR_min.toFixed(1)} bpm</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>RHR Base:</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.RHR_min_base.toFixed(1)} bpm</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>TTN:</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.TTN.toFixed(1)} hrs</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>TTN Base:</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.TTN_base.toFixed(1)} hrs</Text>
                    </View>

                    {/* HRV Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>HRV Metrics</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>RMSSD:</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.RMSSD.toFixed(1)} ms</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>RMSSD Base:</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.RMSSD_base.toFixed(1)} ms</Text>
                    </View>

                    {/* Sleep Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Sleep Metrics</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Sleep (14d avg):</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.sleep14.toFixed(1)} hrs</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Sleep (60d median):</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.sleep60_median.toFixed(1)} hrs</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Sleep Debt (7d):</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.debt7.toFixed(1)} hrs</Text>
                    </View>

                    {/* Activity Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Activity Metrics</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Load (7d):</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.load7.toFixed(0)} MET-min</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Load (14d):</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.load14.toFixed(0)} MET-min</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Load (60d avg):</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.load60_avg.toFixed(0)} MET-min</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>MET Yesterday:</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.metYesterday.toFixed(0)} MET-min</Text>
                    </View>

                    {/* Temperature Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Temperature Metrics</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Night Temp:</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.tempNight.toFixed(1)}°C</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Temp Base:</Text>
                      <Text style={styles.sampleDataValue}>{readinessSampleData.tempBase.toFixed(1)}°C</Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.noDataContainer}>
                    <Text style={styles.noDataText}>
                      {isReadinessLoaded ? 'Sample data generated but not visible' : 'Sample data not loaded'}
                    </Text>
                    <Text style={styles.noDataSubtext}>
                      {isReadinessLoaded ? 'Sample data is loaded for app-wide use' : 'Load sample data to make it available to the app'}
                    </Text>
                  </View>
                )}

                <TouchableOpacity 
                  style={[
                    styles.generateButton,
                    !isReadinessLoaded && styles.generateButtonDisabled
                  ]}
                  onPress={generateReadinessSampleData}
                  activeOpacity={0.8}
                  disabled={!isReadinessLoaded}
                >
                  <Text style={[
                    styles.generateButtonText,
                    !isReadinessLoaded && styles.generateButtonTextDisabled
                  ]}>
                    {isReadinessLoaded && readinessSampleData ? 'Regenerate Sample Data' : 'Generate Sample Data'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[
                    styles.toggleButton,
                    isReadinessLoaded ? styles.toggleButtonLoaded : styles.toggleButtonUnloaded
                  ]}
                  onPress={toggleReadinessLoad}
                  activeOpacity={0.8}
                >
                  <Text style={[
                    styles.toggleButtonText,
                    isReadinessLoaded ? styles.toggleButtonTextLoaded : styles.toggleButtonTextUnloaded
                  ]}>
                    {isReadinessLoaded ? 'Offload Sample Data' : 'Load Sample Data'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity 
            style={styles.listItem}
            onPress={() => setIsSleepScoreExpanded(!isSleepScoreExpanded)}
            activeOpacity={0.7}
          >
            <View style={styles.listItemHeader}>
              <Text style={styles.listItemText}>Sleep Score Data</Text>
              <Text style={styles.expandIcon}>
                {isSleepScoreExpanded ? '▼' : '▶'}
              </Text>
            </View>
          </TouchableOpacity>

          {isSleepScoreExpanded && (
            <View style={styles.expandedContent}>
              <View style={styles.sampleDataSection}>
                <Text style={styles.subsectionTitle}>Sleep Score Sample Data</Text>
                
                {isSleepScoreLoaded && sleepScoreData ? (
                  <View style={styles.sampleDataDisplay}>
                    {/* Sleep Stages - Raw HealthKit Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Sleep Stages (HealthKit Data)</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Core Sleep:</Text>
                      <Text style={styles.sampleDataValue}>{(sleepScoreData.stages.asleepCore / 60).toFixed(1)} hrs</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Deep Sleep:</Text>
                      <Text style={styles.sampleDataValue}>{(sleepScoreData.stages.asleepDeep / 60).toFixed(1)} hrs</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>REM Sleep:</Text>
                      <Text style={styles.sampleDataValue}>{(sleepScoreData.stages.asleepREM / 60).toFixed(1)} hrs</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Time in Bed:</Text>
                      <Text style={styles.sampleDataValue}>{(sleepScoreData.stages.inBed / 60).toFixed(1)} hrs</Text>
                    </View>

                    {/* Sleep Fragmentation - Raw HealthKit Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Sleep Fragmentation (HealthKit Data)</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Awakenings:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.fragmentation.awakenings}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Total Wake Time:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.fragmentation.totalWakeTime.toFixed(0)} min</Text>
                    </View>

                    {/* Sleep Timing - Raw HealthKit Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Sleep Timing (HealthKit Data)</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Bedtime:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.timing.bedtime}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Chronotype:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.timing.chronotype}</Text>
                    </View>

                    {/* Sleep Restoration - Raw HealthKit Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Sleep Restoration (HealthKit Data)</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>RHR Min:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.restoration.rhrMin.toFixed(1)} bpm</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>RHR Baseline:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.restoration.rhrBaseline.toFixed(1)} bpm</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>HRV (SDNN):</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.restoration.sdnn.toFixed(1)} ms</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>HRV Baseline:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.restoration.sdnnBaseline.toFixed(1)} ms</Text>
                    </View>

                    {/* Sleep Modifiers - Raw HealthKit Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Sleep Modifiers (HealthKit Data)</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>SpO₂:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.modifiers.spo2.toFixed(1)}%</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Respiration Rate:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.modifiers.respiration.toFixed(0)} bpm</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Wrist Temperature:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.modifiers.wristTemp.toFixed(1)}°C</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Temperature Baseline:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.modifiers.wristTempBaseline.toFixed(1)}°C</Text>
                    </View>

                    {/* Additional Input Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Additional Input Data</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Duration Baseline:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.durationBaseline.toFixed(2)} hrs</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Bedtime History:</Text>
                      <Text style={styles.sampleDataValue}>{sleepScoreData.bedtimeHistory.join(', ')}</Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.noDataContainer}>
                    <Text style={styles.noDataText}>
                      {isSleepScoreLoaded ? 'Sample data generated but not visible' : 'Sample data not loaded'}
                    </Text>
                    <Text style={styles.noDataSubtext}>
                      {isSleepScoreLoaded ? 'Sample data is loaded for app-wide use' : 'Load sample data to make it available to the app'}
                    </Text>
                  </View>
                )}

                <TouchableOpacity 
                  style={[
                    styles.generateButton,
                    !isSleepScoreLoaded && styles.generateButtonDisabled
                  ]}
                  onPress={generateSleepScoreSampleData}
                  activeOpacity={0.8}
                  disabled={!isSleepScoreLoaded}
                >
                  <Text style={[
                    styles.generateButtonText,
                    !isSleepScoreLoaded && styles.generateButtonTextDisabled
                  ]}>
                    {isSleepScoreLoaded && sleepScoreData ? 'Regenerate Sample Data' : 'Generate Sample Data'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[
                    styles.toggleButton,
                    isSleepScoreLoaded ? styles.toggleButtonLoaded : styles.toggleButtonUnloaded
                  ]}
                  onPress={toggleSleepScoreLoad}
                  activeOpacity={0.8}
                >
                  <Text style={[
                    styles.toggleButtonText,
                    isSleepScoreLoaded ? styles.toggleButtonTextLoaded : styles.toggleButtonTextUnloaded
                  ]}>
                    {isSleepScoreLoaded ? 'Offload Sample Data' : 'Load Sample Data'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity 
            style={styles.listItem}
            onPress={() => setIsTrainingLoadExpanded(!isTrainingLoadExpanded)}
            activeOpacity={0.7}
          >
            <View style={styles.listItemHeader}>
              <Text style={styles.listItemText}>Training Load Data</Text>
              <Text style={styles.expandIcon}>
                {isTrainingLoadExpanded ? '▼' : '▶'}
              </Text>
            </View>
          </TouchableOpacity>

          {isTrainingLoadExpanded && (
            <View style={styles.expandedContent}>
              <View style={styles.sampleDataSection}>
                <Text style={styles.subsectionTitle}>Training Load Sample Data</Text>
                
                {isTrainingLoadLoaded && trainingLoadData ? (
                  <View style={styles.sampleDataDisplay}>
                    {/* Training Load Metrics */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Training Load Metrics</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Acute Load (7d):</Text>
                      <Text style={styles.sampleDataValue}>{Math.round(trainingLoadData.acuteLoad)}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Chronic Load (28d):</Text>
                      <Text style={styles.sampleDataValue}>{Math.round(trainingLoadData.chronicLoad)}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Load Ratio:</Text>
                      <Text style={[
                        styles.sampleDataValue,
                        trainingLoadData.loadRatio < 0.7 ? styles.statusPoor :
                        trainingLoadData.loadRatio <= 1.3 ? styles.statusGood :
                        trainingLoadData.loadRatio <= 1.5 ? styles.statusFair : styles.statusPoor
                      ]}>
                        {trainingLoadData.loadRatio.toFixed(2)}
                      </Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Status:</Text>
                      <Text style={[
                        styles.sampleDataValue,
                        trainingLoadData.loadRatio < 0.7 ? styles.statusPoor :
                        trainingLoadData.loadRatio <= 1.3 ? styles.statusGood :
                        trainingLoadData.loadRatio <= 1.5 ? styles.statusFair : styles.statusPoor
                      ]}>
                        {trainingLoadData.loadRatio < 0.7 ? 'Under-Training' :
                         trainingLoadData.loadRatio <= 1.3 ? 'Optimal' :
                         trainingLoadData.loadRatio <= 1.5 ? 'Overreaching' : 'Overtraining'}
                      </Text>
                    </View>

                    {/* Load Focus Distribution */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Load Focus Distribution</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Low Aerobic:</Text>
                      <Text style={styles.sampleDataValue}>{Math.round(trainingLoadData.loadFocus.lowAerobic)}%</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>High Aerobic:</Text>
                      <Text style={styles.sampleDataValue}>{Math.round(trainingLoadData.loadFocus.highAerobic)}%</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Anaerobic:</Text>
                      <Text style={styles.sampleDataValue}>{Math.round(trainingLoadData.loadFocus.anaerobic)}%</Text>
                    </View>

                    {/* Workout Information */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Recent Workout Information</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Last Workout EPOC:</Text>
                      <Text style={styles.sampleDataValue}>{Math.round(trainingLoadData.lastWorkoutEPOC)}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Last Workout Date:</Text>
                      <Text style={styles.sampleDataValue}>{new Date(trainingLoadData.lastWorkoutDate).toLocaleDateString()}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Workouts (7d):</Text>
                      <Text style={styles.sampleDataValue}>{trainingLoadData.totalWorkouts7d}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Workouts (28d):</Text>
                      <Text style={styles.sampleDataValue}>{trainingLoadData.totalWorkouts28d}</Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.noDataContainer}>
                    <Text style={styles.noDataText}>
                      {isTrainingLoadLoaded ? 'Sample data generated but not visible' : 'Sample data not loaded'}
                    </Text>
                    <Text style={styles.noDataSubtext}>
                      {isTrainingLoadLoaded ? 'Sample data is loaded for app-wide use' : 'Load sample data to make it available to the app'}
                    </Text>
                  </View>
                )}

                <TouchableOpacity 
                  style={[
                    styles.generateButton,
                    !isTrainingLoadLoaded && styles.generateButtonDisabled
                  ]}
                  onPress={generateTrainingLoadSampleData}
                  activeOpacity={0.8}
                  disabled={!isTrainingLoadLoaded}
                >
                  <Text style={[
                    styles.generateButtonText,
                    !isTrainingLoadLoaded && styles.generateButtonTextDisabled
                  ]}>
                    {isTrainingLoadLoaded && trainingLoadData ? 'Regenerate Sample Data' : 'Generate Sample Data'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[
                    styles.toggleButton,
                    isTrainingLoadLoaded ? styles.toggleButtonLoaded : styles.toggleButtonUnloaded
                  ]}
                  onPress={toggleTrainingLoadLoad}
                  activeOpacity={0.8}
                >
                  <Text style={[
                    styles.toggleButtonText,
                    isTrainingLoadLoaded ? styles.toggleButtonTextLoaded : styles.toggleButtonTextUnloaded
                  ]}>
                    {isTrainingLoadLoaded ? 'Offload Sample Data' : 'Load Sample Data'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Stability Section */}
          <TouchableOpacity 
            style={styles.listItem}
            onPress={() => setIsStabilityExpanded(!isStabilityExpanded)}
            activeOpacity={0.7}
          >
            <View style={styles.listItemHeader}>
              <Text style={styles.listItemText}>Health Stability</Text>
              <Text style={styles.expandIcon}>
                {isStabilityExpanded ? '▼' : '▶'}
              </Text>
            </View>
          </TouchableOpacity>

          {isStabilityExpanded && (
            <View style={styles.expandedContent}>
              <View style={styles.sampleDataSection}>
                <Text style={styles.subsectionTitle}>Stability Sample Data</Text>
                
                {isStabilityLoaded && stabilityData && stabilityComponents ? (
                  <View style={styles.sampleDataDisplay}>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Stability Score:</Text>
                      <Text style={styles.sampleDataValue}>{stabilityComponents.stabilityScore}%</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Stability Band:</Text>
                      <Text style={[styles.sampleDataValue, { 
                        color: stabilityComponents.stabilityBand === 'Stable' ? '#00FF88' :
                               stabilityComponents.stabilityBand === 'Watchlist' ? '#FFB800' : '#FF3B30'
                      }]}>
                        {stabilityComponents.stabilityBand}
                      </Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Status:</Text>
                      <Text style={styles.sampleDataValue}>{stabilityComponents.status}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>30-Day Nights:</Text>
                      <Text style={styles.sampleDataValue}>{stabilityComponents.validNights30d}/30</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>90-Day Nights:</Text>
                      <Text style={styles.sampleDataValue}>{stabilityComponents.validNights90d}/90</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Missing Nights:</Text>
                      <Text style={styles.sampleDataValue}>{stabilityComponents.missingNights}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Illness Nights:</Text>
                      <Text style={styles.sampleDataValue}>{stabilityData.illnessNightsCount}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Sparse HRV:</Text>
                      <Text style={[styles.sampleDataValue, { 
                        color: stabilityData.hasSparseHRV ? '#FF3B30' : '#00FF88'
                      }]}>
                        {stabilityData.hasSparseHRV ? 'Yes' : 'No'}
                      </Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Instability Index:</Text>
                      <Text style={styles.sampleDataValue}>{stabilityComponents.instabilityIndex.toFixed(3)}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>EWMA Instability:</Text>
                      <Text style={styles.sampleDataValue}>{stabilityComponents.ewmaInstability.toFixed(3)}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>30d Trend:</Text>
                      <Text style={styles.sampleDataValue}>
                        {stabilityComponents.trend30d > 0 ? '↗️ Improving' : 
                         stabilityComponents.trend30d < 0 ? '↘️ Declining' : '➡️ Stable'}
                      </Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>90d Trend:</Text>
                      <Text style={styles.sampleDataValue}>
                        {stabilityComponents.trend90d > 0 ? '↗️ Improving' : 
                         stabilityComponents.trend90d < 0 ? '↘️ Declining' : '➡️ Stable'}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.noDataContainer}>
                    <Text style={styles.noDataText}>
                      {isStabilityLoaded ? 'Sample data generated but not visible' : 'Sample data not loaded'}
                    </Text>
                    <Text style={styles.noDataSubtext}>
                      {isStabilityLoaded ? 'Sample data is loaded for app-wide use' : 'Load sample data to make it available to the app'}
                    </Text>
                  </View>
                )}
                
                <TouchableOpacity 
                  style={[
                    styles.generateButton,
                    !isStabilityLoaded && styles.generateButtonDisabled
                  ]}
                  onPress={generateStabilitySampleData}
                  activeOpacity={0.8}
                  disabled={!isStabilityLoaded}
                >
                  <Text style={[
                    styles.generateButtonText,
                    !isStabilityLoaded && styles.generateButtonTextDisabled
                  ]}>
                    {isStabilityLoaded && stabilityData ? 'Regenerate Sample Data' : 'Generate Sample Data'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[
                    styles.toggleButton,
                    isStabilityLoaded ? styles.toggleButtonLoaded : styles.toggleButtonUnloaded
                  ]}
                  onPress={toggleStabilityLoad}
                  activeOpacity={0.8}
                >
                  <Text style={[
                    styles.toggleButtonText,
                    isStabilityLoaded ? styles.toggleButtonTextLoaded : styles.toggleButtonTextUnloaded
                  ]}>
                    {isStabilityLoaded ? 'Offload Sample Data' : 'Load Sample Data'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity 
            style={styles.listItem}
            onPress={() => setIsFitnessExpanded(!isFitnessExpanded)}
            activeOpacity={0.7}
          >
            <View style={styles.listItemHeader}>
              <Text style={styles.listItemText}>Fitness Data</Text>
              <Text style={styles.expandIcon}>
                {isFitnessExpanded ? '▼' : '▶'}
              </Text>
            </View>
          </TouchableOpacity>

          {isFitnessExpanded && (
            <View style={styles.expandedContent}>
              <View style={styles.sampleDataSection}>
                <Text style={styles.subsectionTitle}>Fitness Sample Data</Text>
                
                {isFitnessLoaded && fitnessData && fitnessComponents ? (
                  <View style={styles.sampleDataDisplay}>
                    {/* Fitness Score Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Fitness Score</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Score:</Text>
                      <Text style={styles.sampleDataValue}>{fitnessComponents.fitnessScore.toFixed(1)}/100</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Band:</Text>
                      <Text style={[styles.sampleDataValue, { 
                        color: fitnessComponents.fitnessBand === 'Excellent' ? '#00FF88' :
                               fitnessComponents.fitnessBand === 'Good' ? '#32D74B' :
                               fitnessComponents.fitnessBand === 'Fair' ? '#FF9500' : '#FF3B30'
                      }]}>
                        {fitnessComponents.fitnessBand}
                      </Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Status:</Text>
                      <Text style={styles.sampleDataValue}>{fitnessComponents.status}</Text>
                    </View>

                    {/* VO₂ Max Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>VO₂ Max Metrics</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Smoothed VO₂ Max:</Text>
                      <Text style={styles.sampleDataValue}>{fitnessComponents.vo2MaxSmoothed.toFixed(1)} ml/kg/min</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>ACSM Percentile:</Text>
                      <Text style={styles.sampleDataValue}>{fitnessComponents.acsmPercentile.toFixed(1)}%</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Valid Samples (30d):</Text>
                      <Text style={styles.sampleDataValue}>{fitnessComponents.validSamples30d}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Valid Samples (90d):</Text>
                      <Text style={styles.sampleDataValue}>{fitnessComponents.validSamples90d}</Text>
                    </View>

                    {/* Sample Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Recent VO₂ Max Samples</Text>
                    {fitnessData.vo2MaxSamples && fitnessData.vo2MaxSamples.slice(0, 3).map((sample: any, index: number) => (
                      <View key={index} style={styles.sampleDataRow}>
                        <Text style={styles.sampleDataLabel}>{sample.date}:</Text>
                        <Text style={styles.sampleDataValue}>{sample.value.toFixed(1)} ml/kg/min</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.noDataContainer}>
                    <Text style={styles.noDataText}>
                      {isFitnessLoaded ? 'Sample data generated but not visible' : 'Sample data not loaded'}
                    </Text>
                    <Text style={styles.noDataSubtext}>
                      {isFitnessLoaded ? 'Sample data is loaded for app-wide use' : 'Load sample data to make it available to the app'}
                    </Text>
                  </View>
                )}
                
                <TouchableOpacity 
                  style={[
                    styles.generateButton,
                    !isFitnessLoaded && styles.generateButtonDisabled
                  ]}
                  onPress={generateFitnessSampleData}
                  activeOpacity={0.8}
                  disabled={!isFitnessLoaded}
                >
                  <Text style={[
                    styles.generateButtonText,
                    !isFitnessLoaded && styles.generateButtonTextDisabled
                  ]}>
                    {isFitnessLoaded && fitnessData ? 'Regenerate Sample Data' : 'Generate Sample Data'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[
                    styles.toggleButton,
                    isFitnessLoaded ? styles.toggleButtonLoaded : styles.toggleButtonUnloaded
                  ]}
                  onPress={toggleFitnessLoad}
                  activeOpacity={0.8}
                >
                  <Text style={[
                    styles.toggleButtonText,
                    isFitnessLoaded ? styles.toggleButtonTextLoaded : styles.toggleButtonTextUnloaded
                  ]}>
                    {isFitnessLoaded ? 'Offload Sample Data' : 'Load Sample Data'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Majestic Age Section */}
          <TouchableOpacity 
            style={styles.listItem}
            onPress={() => setIsMajesticAgeExpanded(!isMajesticAgeExpanded)}
            activeOpacity={0.7}
          >
            <View style={styles.listItemHeader}>
              <Text style={styles.listItemText}>Majestic Age</Text>
              <Text style={styles.expandIcon}>
                {isMajesticAgeExpanded ? '▼' : '▶'}
              </Text>
            </View>
          </TouchableOpacity>

          {isMajesticAgeExpanded && (
            <View style={styles.expandedContent}>
              <View style={styles.sampleDataSection}>
                <Text style={styles.subsectionTitle}>Majestic Age Sample Data</Text>
                
                {isMajesticAgeLoaded && majesticAgeData ? (
                  <View style={styles.sampleDataDisplay}>
                    {/* Majestic Age Data */}
                    <Text style={[styles.sampleDataLabel, { fontWeight: '600', marginTop: 12, marginBottom: 8 }]}>Majestic Age</Text>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Chronological Age:</Text>
                      <Text style={styles.sampleDataValue}>{majesticAgeData.chronologicalAge} years</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Majestic Age:</Text>
                      <Text style={styles.sampleDataValue}>{majesticAgeData.majesticAge.toFixed(1)} years</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Pace of Aging:</Text>
                      <Text style={styles.sampleDataValue}>{majesticAgeData.paceOfAging.toFixed(2)}×</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>BAI:</Text>
                      <Text style={styles.sampleDataValue}>{majesticAgeData.bai.toFixed(2)}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Valid Nights:</Text>
                      <Text style={styles.sampleDataValue}>{majesticAgeData.validNights.length}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Sex:</Text>
                      <Text style={styles.sampleDataValue}>{majesticAgeData.sex}</Text>
                    </View>
                    <View style={styles.sampleDataRow}>
                      <Text style={styles.sampleDataLabel}>Status:</Text>
                      <Text style={styles.sampleDataValue}>{majesticAgeData.statusMessage}</Text>
                    </View>
                  </View>
                ) : (
                  <View style={styles.sampleDataDisplay}>
                    <Text style={styles.sampleDataLabel}>
                      {isMajesticAgeLoaded ? 'Sample data generated but not visible' : 'Sample data not loaded'}
                    </Text>
                    <Text style={styles.sampleDataDescription}>
                      {isMajesticAgeLoaded ? 'Sample data is loaded for app-wide use' : 'Load sample data to make it available to the app'}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.generateButton,
                    !isMajesticAgeLoaded && styles.generateButtonDisabled
                  ]}
                  onPress={generateMajesticAgeSampleData}
                  activeOpacity={0.8}
                  disabled={!isMajesticAgeLoaded}
                >
                  <Text style={[
                    styles.generateButtonText,
                    !isMajesticAgeLoaded && styles.generateButtonTextDisabled
                  ]}>
                    {isMajesticAgeLoaded && majesticAgeData ? 'Regenerate Sample Data' : 'Generate Sample Data'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.toggleButton,
                    isMajesticAgeLoaded ? styles.toggleButtonLoaded : styles.toggleButtonUnloaded
                  ]}
                  onPress={toggleMajesticAgeLoad}
                  activeOpacity={0.8}
                >
                  <Text style={[
                    styles.toggleButtonText,
                    isMajesticAgeLoaded ? styles.toggleButtonTextLoaded : styles.toggleButtonTextUnloaded
                  ]}>
                    {isMajesticAgeLoaded ? 'Offload Sample Data' : 'Load Sample Data'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HEALTH_COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: HEALTH_COLORS.background,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  closeButtonText: {
    fontSize: 18,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '600',
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    letterSpacing: -0.5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  label: {
    fontSize: 24,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  description: {
    fontSize: 16,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 24,
    fontWeight: '500',
  },
  listSection: {
    marginTop: 40,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  listItem: {
    paddingVertical: 16,
    paddingHorizontal: 20,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  listItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  listItemText: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  expandIcon: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '600',
  },
  expandedContent: {
    marginTop: 12,
    paddingLeft: 16,
  },
  sampleDataSection: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  subsectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  sampleDataDisplay: {
    marginBottom: 20,
  },
  sampleDataRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.text.secondary + '20',
  },
  sampleDataLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    flex: 1,
  },
  sampleDataValue: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
  },
  statusGood: {
    color: '#4CAF50',
  },
  statusFair: {
    color: '#FF9800',
  },
  statusPoor: {
    color: '#F44336',
  },
  noDataContainer: {
    alignItems: 'center',
    paddingVertical: 20,
    marginBottom: 20,
  },
  noDataText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
  },
  noDataSubtext: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  generateButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  generateButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  generateButtonDisabled: {
    backgroundColor: '#CCCCCC',
  },
  generateButtonTextDisabled: {
    color: '#999999',
  },
  toggleButton: {
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  toggleButtonLoaded: {
    backgroundColor: '#FF6B6B',
  },
  toggleButtonUnloaded: {
    backgroundColor: '#4CAF50',
  },
  toggleButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  toggleButtonTextLoaded: {
    color: '#FFFFFF',
  },
  toggleButtonTextUnloaded: {
    color: '#FFFFFF',
  },
});

export default SampleDataScreen;
