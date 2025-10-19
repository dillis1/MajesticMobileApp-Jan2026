import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { HEALTH_COLORS } from '../constants/healthConstants';
import { FitnessData, FitnessBand, ACSMPercentileData } from '../types/health';

interface FitnessDetailsScreenProps {
  fitnessData: FitnessData;
  onClose: () => void;
}

const FitnessDetailsScreen: React.FC<FitnessDetailsScreenProps> = ({
  fitnessData,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'projection' | 'benchmark'>('overview');

  const screenWidth = Dimensions.get('window').width;

  // ACSM percentile table data
  const acsmTableData = useMemo(() => {
    const data: ACSMPercentileData[] = [];
    
    // Generate ACSM data for ages 20-70, both sexes
    for (let age = 20; age <= 70; age += 10) {
      // Male data
      data.push({
        age,
        sex: 'male',
        percentiles: {
          p25: Math.max(20, 45 - (age - 20) * 0.3),
          p50: Math.max(25, 50 - (age - 20) * 0.3),
          p75: Math.max(30, 55 - (age - 20) * 0.3),
          p90: Math.max(35, 60 - (age - 20) * 0.3),
        }
      });
      
      // Female data
      data.push({
        age,
        sex: 'female',
        percentiles: {
          p25: Math.max(15, 35 - (age - 20) * 0.25),
          p50: Math.max(20, 40 - (age - 20) * 0.25),
          p75: Math.max(25, 45 - (age - 20) * 0.25),
          p90: Math.max(30, 50 - (age - 20) * 0.25),
        }
      });
    }
    
    return data;
  }, []);

  const chartData = useMemo(() => {
    if (!fitnessData.projection) return null;

    const { bestPath, populationAverage } = fitnessData.projection;
    
    return {
      labels: bestPath.age.map(age => age.toString()),
      datasets: [
        {
          data: bestPath.vo2Max,
          color: (opacity = 1) => `rgba(78, 205, 196, ${opacity})`, // Teal for Best Path
          strokeWidth: 3,
        },
        {
          data: populationAverage.vo2Max,
          color: (opacity = 0.3) => `rgba(142, 142, 147, ${opacity})`, // Gray for Population Average
          strokeWidth: 2,
        },
      ],
    };
  }, [fitnessData.projection]);

  const chartConfig = {
    backgroundColor: HEALTH_COLORS.cardBackground,
    backgroundGradientFrom: HEALTH_COLORS.cardBackground,
    backgroundGradientTo: HEALTH_COLORS.cardBackground,
    decimalPlaces: 1,
    color: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
    labelColor: (opacity = 1) => `rgba(142, 142, 147, ${opacity})`,
    style: {
      borderRadius: 16,
    },
    propsForDots: {
      r: '4',
      strokeWidth: '2',
      stroke: HEALTH_COLORS.primary,
    },
  };

  const renderOverviewTab = () => (
    <ScrollView style={styles.tabContent}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your Fitness Score</Text>
        <View style={styles.scoreBreakdown}>
          <View style={styles.scoreItem}>
            <Text style={styles.scoreLabel}>Current Score</Text>
            <Text style={styles.scoreValue}>{Math.round(fitnessData.components.fitnessScore)}%</Text>
          </View>
          <View style={styles.scoreItem}>
            <Text style={styles.scoreLabel}>VO₂ max</Text>
            <Text style={styles.scoreValue}>{fitnessData.components.vo2MaxSmoothed.toFixed(1)} ml/kg/min</Text>
          </View>
          <View style={styles.scoreItem}>
            <Text style={styles.scoreLabel}>ACSM Percentile</Text>
            <Text style={styles.scoreValue}>{Math.round(fitnessData.components.acsmPercentile)}th</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Data Quality</Text>
        <View style={styles.qualityInfo}>
          <View style={styles.qualityItem}>
            <Text style={styles.qualityLabel}>30-day samples</Text>
            <Text style={styles.qualityValue}>{fitnessData.components.validSamples30d}</Text>
          </View>
          <View style={styles.qualityItem}>
            <Text style={styles.qualityLabel}>90-day samples</Text>
            <Text style={styles.qualityValue}>{fitnessData.components.validSamples90d}</Text>
          </View>
          <View style={styles.qualityItem}>
            <Text style={styles.qualityLabel}>Status</Text>
            <Text style={[styles.qualityValue, { 
              color: fitnessData.components.status === 'stable' ? HEALTH_COLORS.success : HEALTH_COLORS.warning 
            }]}>
              {fitnessData.components.status}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>What This Means</Text>
        <Text style={styles.description}>
          Fitness is based on VO₂ max, a measure of how efficiently your body uses oxygen. 
          Higher is better, and consistent improvements reflect stronger cardiovascular health.
        </Text>
        <Text style={styles.description}>
          Your score is calculated from Apple Watch VO₂ max estimates, which use submaximal 
          walking heart rate to predict your aerobic capacity.
        </Text>
      </View>
    </ScrollView>
  );

  const renderProjectionTab = () => (
    <ScrollView style={styles.tabContent}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your Best Path</Text>
        <Text style={styles.description}>
          Your Best Path shows what's possible with consistent activity. Population average 
          shows the typical decline with aging.
        </Text>
        
        {chartData && (
          <View style={styles.chartContainer}>
            <LineChart
              data={chartData}
              width={screenWidth - 40}
              height={220}
              chartConfig={chartConfig}
              bezier
              style={styles.chart}
            />
          </View>
        )}

        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: HEALTH_COLORS.fitness.excellent }]} />
            <Text style={styles.legendText}>Your Best Path</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: HEALTH_COLORS.text.muted }]} />
            <Text style={styles.legendText}>Population Average</Text>
          </View>
        </View>
      </View>

      {fitnessData.projection.bandTransitions.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Potential Band Transitions</Text>
          {fitnessData.projection.bandTransitions.map((transition, index) => (
            <View key={index} style={styles.transitionItem}>
              <Text style={styles.transitionAge}>Age {transition.age}</Text>
              <Text style={styles.transitionBand}>{transition.band}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );

  const renderBenchmarkTab = () => (
    <ScrollView style={styles.tabContent}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Functional Benchmark</Text>
        <Text style={styles.description}>
          VO₂ max usually declines with age, but regular exercise and healthy habits can 
          slow, stop, or even reverse it. Here's how that connects to real life: carrying 
          15 lbs of groceries up a mild hill.
        </Text>
        
        <View style={styles.benchmarkZones}>
          <View style={styles.zone}>
            <Text style={styles.zoneTitle}>Easy</Text>
            <Text style={styles.zoneDescription}>Task feels natural and steady</Text>
            <Text style={styles.zoneRange}>
              {fitnessData.functionalBenchmark.easy.minVO2Max.toFixed(1)} - {fitnessData.functionalBenchmark.easy.maxVO2Max.toFixed(1)} ml/kg/min
            </Text>
          </View>
          
          <View style={styles.zone}>
            <Text style={styles.zoneTitle}>Some Effort</Text>
            <Text style={styles.zoneDescription}>Noticeable exertion, but manageable</Text>
            <Text style={styles.zoneRange}>
              {fitnessData.functionalBenchmark.someEffort.minVO2Max.toFixed(1)} - {fitnessData.functionalBenchmark.someEffort.maxVO2Max.toFixed(1)} ml/kg/min
            </Text>
          </View>
          
          <View style={styles.zone}>
            <Text style={styles.zoneTitle}>Strenuous</Text>
            <Text style={styles.zoneDescription}>Task feels tough, may require breaks or lighter loads</Text>
            <Text style={styles.zoneRange}>
              {fitnessData.functionalBenchmark.strenuous.minVO2Max.toFixed(1)} - {fitnessData.functionalBenchmark.strenuous.maxVO2Max.toFixed(1)} ml/kg/min
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>ACSM Reference Percentiles</Text>
        <Text style={styles.description}>
          American College of Sports Medicine VO₂ max percentiles by age and sex.
        </Text>
        
        <View style={styles.acsmTable}>
          <View style={styles.tableHeader}>
            <Text style={styles.tableHeaderText}>Age</Text>
            <Text style={styles.tableHeaderText}>Sex</Text>
            <Text style={styles.tableHeaderText}>25th</Text>
            <Text style={styles.tableHeaderText}>50th</Text>
            <Text style={styles.tableHeaderText}>75th</Text>
            <Text style={styles.tableHeaderText}>90th</Text>
          </View>
          
          {acsmTableData.map((row, index) => (
            <View key={index} style={styles.tableRow}>
              <Text style={styles.tableCell}>{row.age}</Text>
              <Text style={styles.tableCell}>{row.sex === 'male' ? 'M' : 'F'}</Text>
              <Text style={styles.tableCell}>{row.percentiles.p25.toFixed(0)}</Text>
              <Text style={styles.tableCell}>{row.percentiles.p50.toFixed(0)}</Text>
              <Text style={styles.tableCell}>{row.percentiles.p75.toFixed(0)}</Text>
              <Text style={styles.tableCell}>{row.percentiles.p90.toFixed(0)}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Fitness Details</Text>
        <View style={styles.placeholder} />
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'overview' && styles.activeTab]}
          onPress={() => setActiveTab('overview')}
        >
          <Text style={[styles.tabText, activeTab === 'overview' && styles.activeTabText]}>
            Overview
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'projection' && styles.activeTab]}
          onPress={() => setActiveTab('projection')}
        >
          <Text style={[styles.tabText, activeTab === 'projection' && styles.activeTabText]}>
            Projection
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'benchmark' && styles.activeTab]}
          onPress={() => setActiveTab('benchmark')}
        >
          <Text style={[styles.tabText, activeTab === 'benchmark' && styles.activeTabText]}>
            Benchmark
          </Text>
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {activeTab === 'overview' && renderOverviewTab()}
      {activeTab === 'projection' && renderProjectionTab()}
      {activeTab === 'benchmark' && renderBenchmarkTab()}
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  closeButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 18,
    color: HEALTH_COLORS.text.primary,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  placeholder: {
    width: 32,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  tab: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: HEALTH_COLORS.primary,
  },
  tabText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
  },
  activeTabText: {
    color: HEALTH_COLORS.text.primary,
    fontWeight: '600',
  },
  tabContent: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    marginVertical: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
  },
  description: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    marginBottom: 16,
  },
  scoreBreakdown: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  scoreItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  scoreLabel: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
  },
  scoreValue: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
  },
  qualityInfo: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  qualityItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  qualityLabel: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
  },
  qualityValue: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
  },
  chartContainer: {
    alignItems: 'center',
    marginVertical: 16,
  },
  chart: {
    borderRadius: 16,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  legendText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
  transitionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  transitionAge: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
  },
  transitionBand: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
  },
  benchmarkZones: {
    marginTop: 16,
  },
  zone: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  zoneTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  zoneDescription: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 8,
  },
  zoneRange: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
  },
  acsmTable: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: HEALTH_COLORS.cardBorder,
    paddingVertical: 12,
  },
  tableHeaderText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  tableCell: {
    flex: 1,
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
});

export default FitnessDetailsScreen;
