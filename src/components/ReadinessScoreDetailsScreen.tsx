import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
} from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem } from './ui/List';
import { ReadinessData, ReadinessComponents } from '../types/health';
import { calculateReadiness, clamp } from '../services/ReadinessService';

interface ReadinessScoreDetailsScreenProps {
  readinessData: ReadinessData | null;
  readinessComponents: ReadinessComponents;
  visible: boolean;
  onClose: () => void;
  isRealData?: boolean;
}

const { width } = Dimensions.get('window');

const ReadinessScoreDetailsScreen: React.FC<ReadinessScoreDetailsScreenProps> = ({
  readinessData,
  readinessComponents,
  visible,
  onClose,
  isRealData = false,
}) => {
  const { final: readinessScore } = readinessComponents;

  // Recreate the calculation steps for display
  const getReadinessCalculationBreakdown = () => {
    if (!readinessData) {
      // Return simplified breakdown when detailed data is not available
      return {
        RHR_score: readinessComponents.recovery || 0,
        TTN_score: 0,
        HRV_score: 0,
        Recovery_block: readinessComponents.recovery || 0,
        Recovery_sub: readinessComponents.recovery || 0,
        Need_base: 0,
        r_load7: 0,
        Need: 0,
        r_s: 0,
        SleepBalance: readinessComponents.sleepBalance || 0,
        r_a: 0,
        ActivityBalance: readinessComponents.activityBalance || 0,
        AcuteActivity: 0,
        DeltaT: 0,
        TempPenalty: 0,
        readiness: readinessScore,
        final: readinessScore,
      };
    }
    
    const data = readinessData;
    
    // Recovery calculations
    const u = (data.RHR_min - data.RHR_min_base) / (0.08 * data.RHR_min_base);
    const RHR_score = clamp(75 - 50 * Math.tanh(u), 0, 100);
    
    const TTN_score = data.TTN <= data.TTN_base - 0.5 
      ? 100 
      : data.TTN <= data.TTN_base 
        ? 100 - 50 * (data.TTN - (data.TTN_base - 0.5)) / 0.5 
        : data.TTN <= data.TTN_base + 2.0 
          ? 75 - 50 * (data.TTN - data.TTN_base) / 2.0 
          : 0;
    
    const z = Math.log(data.RMSSD / data.RMSSD_base);
    const HRV_score = clamp(75 + 25 * Math.tanh(z/0.25), 0, 100);
    
    const Recovery_block = 0.7 * RHR_score + 0.3 * TTN_score;
    const Recovery_sub = 0.75 * Recovery_block + 0.25 * HRV_score;

    // Sleep Balance calculations
    const Need_base = clamp(data.sleep60_median, 7.0, 8.5);
    const r_load7 = (data.load7/7) / data.load60_avg;
    const Need = clamp(Need_base + 0.10*data.debt7 + 0.25*(r_load7 - 1.0), 7.0, 9.0);
    const r_s = data.sleep14 / Need;
    
    let SleepBalance = 0;
    if (r_s >= 1.05) SleepBalance = 100;
    else if (r_s >= 1.00) SleepBalance = 75 + 500*(r_s-1.00);
    else if (r_s >= 0.95) SleepBalance = 60 + 300*(r_s-0.95);
    else if (r_s >= 0.90) SleepBalance = 30 + 600*(r_s-0.90);
    else if (r_s >= 0.80) SleepBalance = 10 + 200*(r_s-0.80);

    // Activity Balance calculations
    const r_a = (data.load14/14) / data.load60_avg;
    const ActivityBalance = clamp(75 * Math.exp(-Math.pow(Math.log(r_a), 2) / (2 * Math.pow(0.25, 2))), 0, 100);

    // Acute Activity
    let AcuteActivity = 0;
    if (data.metYesterday >= 2.0 * data.load60_avg) AcuteActivity = -5;
    else if (data.metYesterday >= 1.5 * data.load60_avg) AcuteActivity = -3;
    else if (data.metYesterday >= 1.25 * data.load60_avg) AcuteActivity = -1;

    // Temperature Penalty
    const DeltaT = data.tempNight - data.tempBase;
    let TempPenalty = 0;
    if (DeltaT >= 0.20 && DeltaT < 0.50) TempPenalty = 5;
    else if (DeltaT >= 0.50 && DeltaT <= 1.0) TempPenalty = 10;
    else if (DeltaT > 1.0) TempPenalty = 15;

    // Final calculation
    const readiness = 0.45*Recovery_sub + 0.30*SleepBalance + 0.20*ActivityBalance + AcuteActivity - TempPenalty;
    const final = Math.round(clamp(readiness, 0, 100));

    return {
      // Recovery components
      RHR_score,
      TTN_score,
      HRV_score,
      Recovery_block,
      Recovery_sub,
      
      // Sleep components
      Need_base,
      r_load7,
      Need,
      r_s,
      SleepBalance,
      
      // Activity components
      r_a,
      ActivityBalance,
      
      // Other components
      AcuteActivity,
      DeltaT,
      TempPenalty,
      
      // Final
      readiness,
      final,
    };
  };

  const calculation = getReadinessCalculationBreakdown();

  const getReadinessColor = (value: number) => {
    if (value >= 80) return '#00FF88'; // Excellent
    if (value >= 60) return '#00D4FF'; // Good
    if (value >= 40) return '#FFB800'; // Fair
    return '#FF3B30'; // Poor
  };

  const getReadinessStatus = (value: number) => {
    if (value >= 80) return 'Excellent';
    if (value >= 60) return 'Good';
    if (value >= 40) return 'Fair';
    return 'Poor';
  };

  const getReadinessDescription = (value: number) => {
    if (value >= 80) return 'You\'re ready for high-intensity training';
    if (value >= 60) return 'Good to go for moderate activity';
    if (value >= 40) return 'Consider lighter training today';
    return 'Focus on recovery and rest';
  };

  const getComponentColor = (value: number, isPositive: boolean = true) => {
    if (value === 0) return HEALTH_COLORS.text.secondary;
    if (isPositive) {
      return value > 50 ? '#00FF88' : value > 30 ? '#FFB800' : '#FF3B30';
    }
    return value > 0 ? '#FF3B30' : '#00FF88'; // For penalties/adjustments
  };

  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const getTTNScoreDescription = (ttn: number | null, ttnBase: number | null): string => {
    if (ttn === null || ttnBase === null) return 'N/A';
    if (ttn <= ttnBase - 0.5) return '100 (optimal)';
    if (ttn <= ttnBase) return '100 - 50 × ((TTN - (TTN_base - 0.5)) / 0.5)';
    if (ttn <= ttnBase + 2.0) return '75 - 50 × ((TTN - TTN_base) / 2.0)';
    return '0 (too high)';
  };

  const getSleepBalanceDescription = (r_s: number | null): string => {
    if (r_s === null) return 'N/A';
    if (r_s >= 1.05) return '100 (excellent)';
    if (r_s >= 1.00) return `75 + 500 × (${formatValue(r_s)} - 1.00)`;
    if (r_s >= 0.95) return `60 + 300 × (${formatValue(r_s)} - 0.95)`;
    if (r_s >= 0.90) return `30 + 600 × (${formatValue(r_s)} - 0.90)`;
    if (r_s >= 0.80) return `10 + 200 × (${formatValue(r_s)} - 0.80)`;
    return '0 (insufficient)';
  };

  const getAcuteActivityDescription = (metYesterday: number | null, load60Avg: number | null): string => {
    if (metYesterday === null || load60Avg === null) return '0 (normal)';
    if (metYesterday >= 2.0 * load60Avg) return '-5 (overtraining)';
    if (metYesterday >= 1.5 * load60Avg) return '-3 (high load)';
    if (metYesterday >= 1.25 * load60Avg) return '-1 (moderate)';
    return '0 (normal)';
  };

  const getTemperaturePenaltyDescription = (deltaT: number | null): string => {
    if (deltaT === null) return '0 (normal)';
    if (deltaT >= 0.20 && deltaT < 0.50) return '-5 (mild fever)';
    if (deltaT >= 0.50 && deltaT <= 1.0) return '-10 (moderate fever)';
    if (deltaT > 1.0) return '-15 (high fever)';
    return '0 (normal)';
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Readiness Score Details</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{readinessScore}</Text>
              <Text style={styles.scoreUnit}>/100</Text>
            </View>
            <Text style={[styles.scoreStatus, { color: getReadinessColor(readinessScore) }]}>
              {getReadinessStatus(readinessScore)}
            </Text>
            <Text style={[styles.scoreDescription, { color: getReadinessColor(readinessScore) }]}>
              {getReadinessDescription(readinessScore)}
            </Text>
            {readinessData && (
              isRealData ? (
                <View style={styles.realDataBadge}>
                  <Text style={styles.realDataText}>REAL DATA</Text>
                </View>
              ) : (
                <View style={styles.sampleDataBadge}>
                  <Text style={styles.sampleDataText}>SAMPLE DATA</Text>
                </View>
              )
            )}
          </View>

          {/* Contributing Factors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributing Factors</Text>
            <ListSection>
              <ListItem
                label="Resting Heart Rate (Today)"
                value={
                  readinessData
                    ? `${formatValue(readinessData.RHR_min)} bpm (Baseline: ${formatValue(readinessData.RHR_min_base)})`
                    : 'N/A'
                }
              />
              <ListItem
                label="HRV (RMSSD)"
                value={
                  readinessData
                    ? `${formatValue(readinessData.RMSSD)} ms (baseline: ${formatValue(readinessData.RMSSD_base)})`
                    : 'N/A'
                }
              />
              <ListItem
                label="TTN"
                value={
                  readinessData
                    ? `${formatValue(readinessData.TTN)} hrs (baseline: ${formatValue(readinessData.TTN_base)})`
                    : 'N/A'
                }
              />
              <ListItem
                label="Sleep (14d avg)"
                value={readinessData ? `${formatValue(readinessData.sleep14)} hrs` : 'N/A'}
              />
              <ListItem
                label="Activity Load (7d)"
                value={readinessData ? `${formatValue(readinessData.load7)} METs` : 'N/A'}
              />
              <ListItem
                label="Temperature"
                value={
                  readinessData
                    ? `${formatValue(readinessData.tempNight)}°C (baseline: ${formatValue(readinessData.tempBase)})`
                    : 'N/A'
                }
              />
            </ListSection>
          </View>

          {/* Input Data - Only show when detailed data is available */}
          {readinessData && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Input Data</Text>
              <ListSection>
                <ListItem label="RHR (Today)" value={`${formatValue(readinessData.RHR_min)} bpm`} />
                <ListItem label="Baseline RHR" value={`${formatValue(readinessData.RHR_min_base)} bpm`} />
                <ListItem label="TTN" value={`${formatValue(readinessData.TTN)} hrs`} />
                <ListItem label="TTN Base" value={`${formatValue(readinessData.TTN_base)} hrs`} />
                <ListItem label="RMSSD" value={`${formatValue(readinessData.RMSSD)} ms`} />
                <ListItem label="RMSSD Base" value={`${formatValue(readinessData.RMSSD_base)} ms`} />
                <ListItem label="Sleep (14d)" value={`${formatValue(readinessData.sleep14)} hrs`} />
                <ListItem label="Sleep (60d median)" value={`${formatValue(readinessData.sleep60_median)} hrs`} />
              </ListSection>
            </View>
          )}

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>

            {/* Summary (iOS-style grouped list) */}
            <ListSection>
              <ListItem label="Recovery Sub" value={`${formatValue(calculation.Recovery_sub)}`} />
              <ListItem label="Sleep Balance" value={`${formatValue(calculation.SleepBalance)}`} />
              <ListItem label="Activity Balance" value={`${formatValue(calculation.ActivityBalance)}`} />
              <ListItem label="Acute Activity" value={`${calculation.AcuteActivity >= 0 ? '+' : ''}${calculation.AcuteActivity}`} />
              <ListItem label="Temperature Penalty" value={`-${calculation.TempPenalty}`} />
              <ListItem label="Final Score" value={`${calculation.final}`} />
            </ListSection>
            
            {/* Detailed Steps - Only show when detailed data is available */}
            {readinessData && (
              <>
                {/* Recovery Component */}
                <View style={styles.componentSection}>
                  <Text style={styles.componentSectionTitle}>Recovery (45% weight)</Text>
                  
                  {/* RHR Score */}
                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>RHR Score</Text>
                      <Text style={styles.calculationFormula}>
                        clamp(75 - 50 × tanh(({formatValue(readinessData.RHR_min)} - {formatValue(readinessData.RHR_min_base)}) / (0.08 × {formatValue(readinessData.RHR_min_base)})))
                      </Text>
                      <Text style={styles.calculationDetail}>
                        Lower RHR = higher score
                      </Text>
                    </View>
                    <Text style={[
                      styles.calculationValue,
                      { color: getComponentColor(calculation.RHR_score) }
                    ]}>
                      {formatValue(calculation.RHR_score)}
                    </Text>
                  </View>

              {/* TTN Score */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>TTN Score</Text>
                  <Text style={styles.calculationFormula}>
                    {getTTNScoreDescription(readinessData.TTN, readinessData.TTN_base)}
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Time to heart rate nadir
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.TTN_score) }
                ]}>
                  {formatValue(calculation.TTN_score)}
                </Text>
              </View>

              {/* HRV Score */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>HRV Score</Text>
                  <Text style={styles.calculationFormula}>
                    clamp(75 + 25 × tanh(ln({formatValue(readinessData.RMSSD)} / {formatValue(readinessData.RMSSD_base)}) / 0.25))
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Higher HRV = higher score
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.HRV_score) }
                ]}>
                  {formatValue(calculation.HRV_score)}
                </Text>
              </View>

              {/* Recovery Block */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Recovery Block</Text>
                  <Text style={styles.calculationFormula}>
                    0.7 × {formatValue(calculation.RHR_score)} + 0.3 × {formatValue(calculation.TTN_score)}
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.Recovery_block)}
                </Text>
              </View>

              {/* Recovery Sub */}
              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Recovery Sub</Text>
                  <Text style={styles.calculationFormula}>
                    0.75 × {formatValue(calculation.Recovery_block)} + 0.25 × {formatValue(calculation.HRV_score)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.Recovery_sub) }
                ]}>
                  {formatValue(calculation.Recovery_sub)}
                </Text>
              </View>
            </View>

            {/* Sleep Balance Component */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Sleep Balance (30% weight)</Text>
              
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Need Base</Text>
                  <Text style={styles.calculationFormula}>
                    clamp({formatValue(readinessData.sleep60_median)}, 7.0, 8.5)
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.Need_base)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Load Ratio (7d)</Text>
                  <Text style={styles.calculationFormula}>
                    ({formatValue(readinessData.load7)} / 7) / {formatValue(readinessData.load60_avg)}
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.r_load7)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Need</Text>
                  <Text style={styles.calculationFormula}>
                    {formatValue(calculation.Need_base)} + 0.10 × {formatValue(readinessData.debt7)} + 0.25 × ({formatValue(calculation.r_load7)} - 1.0)
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.Need)}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Ratio</Text>
                  <Text style={styles.calculationFormula}>
                    {formatValue(readinessData.sleep14)} / {formatValue(calculation.Need)}
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.r_s)}
                </Text>
              </View>

              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Sleep Balance</Text>
                  <Text style={styles.calculationFormula}>
                    {getSleepBalanceDescription(calculation.r_s)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.SleepBalance) }
                ]}>
                  {formatValue(calculation.SleepBalance)}
                </Text>
              </View>
            </View>

            {/* Activity Balance Component */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Activity Balance (20% weight)</Text>
              
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Activity Ratio (14d)</Text>
                  <Text style={styles.calculationFormula}>
                    ({formatValue(readinessData.load14)} / 14) / {formatValue(readinessData.load60_avg)}
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.r_a)}
                </Text>
              </View>

              <View style={[styles.calculationItem, styles.subTotalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Activity Balance</Text>
                  <Text style={styles.calculationFormula}>
                    clamp(75 × exp(-(ln({formatValue(calculation.r_a)}))² / (2 × 0.25²)))
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.ActivityBalance) }
                ]}>
                  {formatValue(calculation.ActivityBalance)}
                </Text>
              </View>
            </View>

            {/* Acute Activity & Temperature */}
            <View style={styles.componentSection}>
              <Text style={styles.componentSectionTitle}>Adjustments</Text>
              
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Acute Activity</Text>
                  <Text style={styles.calculationFormula}>
                    {getAcuteActivityDescription(readinessData.metYesterday, readinessData.load60_avg)}
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Yesterday: {formatValue(readinessData.metYesterday)} vs avg: {formatValue(readinessData.load60_avg)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.AcuteActivity, false) }
                ]}>
                  {calculation.AcuteActivity >= 0 ? '+' : ''}{calculation.AcuteActivity}
                </Text>
              </View>

              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Temperature Penalty</Text>
                  <Text style={styles.calculationFormula}>
                    {getTemperaturePenaltyDescription(calculation.DeltaT)}
                  </Text>
                  <Text style={styles.calculationDetail}>
                    ΔT: {formatValue(calculation.DeltaT)}°C ({formatValue(readinessData.tempNight)}°C - {formatValue(readinessData.tempBase)}°C)
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.TempPenalty, false) }
                ]}>
                  -{calculation.TempPenalty}
                </Text>
              </View>
            </View>
              </>
            )}

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Readiness Score</Text>
                <Text style={styles.finalFormula}>
                  0.45 × {formatValue(calculation.Recovery_sub)} + 0.30 × {formatValue(calculation.SleepBalance)} + 0.20 × {formatValue(calculation.ActivityBalance)} + {calculation.AcuteActivity >= 0 ? '+' : ''}{calculation.AcuteActivity} - {calculation.TempPenalty}
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getReadinessColor(calculation.final) }
              ]}>
                {calculation.final}
              </Text>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                The readiness score assesses your body's capacity for physical activity based on multiple physiological markers:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Recovery (45%):</Text> Based on resting heart rate, time to heart rate nadir, and heart rate variability
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Sleep Balance (30%):</Text> Compares recent sleep to your dynamic sleep need based on activity load
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Activity Balance (20%):</Text> Evaluates recent training load against your long-term average
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Acute Activity:</Text> Penalty for excessive training in the previous day
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Temperature:</Text> Penalty for elevated body temperature indicating illness or stress
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                The score uses advanced algorithms to provide personalized recommendations based on your unique physiological patterns.
              </Text>
            </View>
          </View>

          {/* Data Quality Note */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              <Text style={styles.qualityText}>
                ⚠️ This score uses sample data as real historical measurements are not currently available.
              </Text>
              <Text style={styles.qualityNote}>
                Readiness calculation requires 60-day historical data (sleep patterns, activity loads, heart rate baselines) which needs to be collected over time from HealthKit. Currently using sample data for demonstration purposes.
              </Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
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
    borderRadius: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 18,
    color: HEALTH_COLORS.text.primary,
    fontWeight: '600',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  placeholder: {
    width: 32,
  },
  content: {
    flex: 1,
  },
  scoreSection: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
  },
  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  scoreValue: {
    fontSize: 48,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
  },
  scoreUnit: {
    fontSize: 24,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginLeft: 4,
  },
  scoreStatus: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  scoreDescription: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  realDataBadge: {
    backgroundColor: HEALTH_COLORS.success,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  realDataText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
  },
  sampleDataBadge: {
    backgroundColor: HEALTH_COLORS.warning,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sampleDataText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
  },
  section: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
  },
  dataGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  dataItem: {
    width: (width - 60) / 2,
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  dataLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  dataValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  componentSection: {
    marginBottom: 20,
  },
  componentSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 8,
  },
  calculationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  subTotalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    borderRadius: 0,
    borderBottomColor: HEALTH_COLORS.text.secondary,
  },
  finalItem: {
    backgroundColor: HEALTH_COLORS.primary,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    borderRadius: 0,
    borderBottomWidth: 0,
  },
  calculationLeft: {
    flex: 1,
    paddingRight: 16,
  },
  calculationLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 2,
  },
  calculationFormula: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 2,
  },
  calculationDetail: {
    fontSize: 11,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  calculationValue: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    minWidth: 60,
    textAlign: 'right',
  },
  finalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 4,
  },
  finalFormula: {
    fontSize: 13,
    fontFamily: 'monospace',
    color: '#FFF',
    opacity: 0.9,
  },
  finalValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFF',
    minWidth: 60,
    textAlign: 'right',
  },
  methodologyContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  methodologyText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    lineHeight: 20,
  },
  methodologyList: {
    marginBottom: 12,
  },
  methodologyItem: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  methodologyBold: {
    fontWeight: '600',
  },
  methodologyNote: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  qualityContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  qualityText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  qualityNote: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 16,
  },
});

export default ReadinessScoreDetailsScreen;
