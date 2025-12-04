import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
} from 'react-native';
import Svg, { Rect, Line } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem } from './ui/List';
import { HealthMetrics, SleepOptionalModifiers, SleepScoreComponents } from '../types/health';

interface SleepScoreDetailsScreenProps {
  sleepScoreComponents: SleepScoreComponents;
  visible: boolean;
  onClose: () => void;
  sleepMetrics?: HealthMetrics | null;
}

type SleepDetailSource = 'real' | 'missing';

interface SleepDetailData {
  source: SleepDetailSource;
  totalSleepMinutes: number;
  inBedMinutes: number;
  deepSleepMinutes: number;
  remSleepMinutes: number;
  lightSleepMinutes: number;
  awakeMinutes: number;
  awakenings: number;
  sleepStartTime: string;
  sleepEndTime: string;
  bedtime: string;
  chronotype: string;
  sleepStartDate?: string | null;
  sleepEndDate?: string | null;
  rhrMin?: number;
  rhrBaseline?: number;
  sdnn?: number;
  sdnnBaseline?: number;
  modifiers: SleepOptionalModifiers;
}

const hoursToMinutes = (hours?: number | null) =>
  typeof hours === 'number' && !Number.isNaN(hours) ? Math.max(0, Math.round(hours * 60)) : null;

const EMPTY_SLEEP_DETAIL_DATA: SleepDetailData = {
  source: 'missing',
  totalSleepMinutes: 0,
  inBedMinutes: 0,
  deepSleepMinutes: 0,
  remSleepMinutes: 0,
  lightSleepMinutes: 0,
  awakeMinutes: 0,
  awakenings: 0,
  sleepStartTime: 'N/A',
  sleepEndTime: 'N/A',
  sleepStartDate: null,
  sleepEndDate: null,
  bedtime: 'N/A',
  chronotype: 'N/A',
  rhrMin: undefined,
  rhrBaseline: undefined,
  sdnn: undefined,
  sdnnBaseline: undefined,
  modifiers: {},
};

const buildRealSleepDetailData = (metrics?: HealthMetrics | null): SleepDetailData | null => {
  if (!metrics) {
    return null;
  }

  const totalSleepMinutes = hoursToMinutes(metrics.sleepDuration);

  if (!totalSleepMinutes || totalSleepMinutes <= 0) {
    return null;
  }

  const deepSleepMinutes = hoursToMinutes(metrics.deepSleep) ?? 0;
  const remSleepMinutes = hoursToMinutes(metrics.remSleep) ?? 0;
  const lightSleepMinutes =
    hoursToMinutes(metrics.coreSleep) ?? Math.max(totalSleepMinutes - deepSleepMinutes - remSleepMinutes, 0);
  const inBedMinutes = hoursToMinutes(metrics.timeInBed) ?? totalSleepMinutes + (hoursToMinutes(metrics.awakeTime) ?? 0);
  const awakeMinutes = hoursToMinutes(metrics.awakeTime) ?? Math.max(inBedMinutes - totalSleepMinutes, 0);

  let sleepEndTime = metrics.sleepEndTime;
  if ((!sleepEndTime || sleepEndTime === 'N/A') && metrics.sleepStartTime) {
    const [startHour, startMin] = metrics.sleepStartTime.split(':').map(Number);
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = startMinutes + totalSleepMinutes;
    const endHour = Math.floor(endMinutes / 60) % 24;
    const endMinute = endMinutes % 60;
    sleepEndTime = `${endHour.toString().padStart(2, '0')}:${endMinute.toString().padStart(2, '0')}`;
  }

  const modifiers: SleepOptionalModifiers = {};
  if (metrics.bloodOxygen && metrics.bloodOxygen > 0) {
    modifiers.spo2 = metrics.bloodOxygen;
  }
  if (metrics.respirationRate && metrics.respirationRate > 0) {
    modifiers.respiration = metrics.respirationRate;
  }
  if (metrics.wristTemperature && metrics.wristTemperature > 0) {
    modifiers.wristTemp = metrics.wristTemperature;
    modifiers.wristTempBaseline = 36.5;
  }

  const rhrValue = metrics.restingHeartRate && metrics.restingHeartRate > 0 ? metrics.restingHeartRate : undefined;
  const sdnnValue = metrics.heartRateVariability && metrics.heartRateVariability > 0
    ? metrics.heartRateVariability
    : undefined;
  const sleepStartDate =
    metrics.sleepStartDate && metrics.sleepStartDate !== 'N/A' ? metrics.sleepStartDate : null;
  const sleepEndDate =
    metrics.sleepEndDate && metrics.sleepEndDate !== 'N/A' ? metrics.sleepEndDate : null;

  return {
    source: 'real',
    totalSleepMinutes,
    inBedMinutes,
    deepSleepMinutes,
    remSleepMinutes,
    lightSleepMinutes,
    awakeMinutes,
    awakenings: metrics.awakenings ?? 0,
    sleepStartTime: metrics.sleepStartTime ?? 'N/A',
    sleepEndTime: sleepEndTime ?? 'N/A',
    sleepStartDate,
    sleepEndDate,
    bedtime: metrics.sleepStartTime ?? 'N/A',
    chronotype: metrics.sleepStartTime ?? 'N/A',
    rhrMin: rhrValue,
    rhrBaseline: rhrValue,
    sdnn: sdnnValue,
    sdnnBaseline: sdnnValue,
    modifiers,
  };
};

const buildSleepDetailData = (metrics?: HealthMetrics | null): SleepDetailData => {
  const real = buildRealSleepDetailData(metrics);

  return real ?? EMPTY_SLEEP_DETAIL_DATA;
};

const formatTimeForDisplay = (time: string): string => {
  if (!time || time === 'N/A') {
    return 'N/A';
  }
  const [hours, minutes] = time.split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return 'N/A';
  }
  const ampm = hours >= 12 ? 'pm' : 'am';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutes.toString().padStart(2, '0')} ${ampm}`;
};

const formatTimeWindow = (startTime: string, endTime: string): string | null => {
  const formattedStart = formatTimeForDisplay(startTime);
  const formattedEnd = formatTimeForDisplay(endTime);
  
  if (formattedStart === 'N/A' && formattedEnd === 'N/A') {
    return null;
  }
  
  if (formattedStart === 'N/A') {
    return `Until ${formattedEnd}`;
  }
  
  if (formattedEnd === 'N/A') {
    return `From ${formattedStart}`;
  }
  
  return `${formattedStart} - ${formattedEnd}`;
};

const { width } = Dimensions.get('window');

const SleepScoreDetailsScreen: React.FC<SleepScoreDetailsScreenProps> = ({
  sleepScoreComponents,
  visible,
  onClose,
  sleepMetrics = null,
}) => {
  const { final: sleepScore } = sleepScoreComponents;
  console.log('Sleep Metrics >>>', sleepMetrics);
  const sleepDetailData = useMemo(() => buildSleepDetailData(sleepMetrics), [sleepMetrics]);

  // Get sleep quality color and status
  const getSleepQualityColor = (score: number): string => {
    if (score >= 80) return '#00FF88'; // Excellent
    if (score >= 60) return '#00D4FF'; // Good
    if (score >= 40) return '#FFB800'; // Fair
    return '#FF3B30'; // Poor
  };

  const getSleepQualityStatus = (score: number): string => {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    if (score >= 40) return 'Fair';
    return 'Poor';
  };

  // Format values for display
  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  const formatTimeShort = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  const formatSleepDate = (dateString?: string | null): string | null => {
    if (!dateString || dateString === 'N/A') {
      return null;
    }

    const parsed = new Date(dateString);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }

    return parsed.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  const sleepSessionDate = useMemo(() => {
    const startLabel = formatSleepDate(sleepDetailData.sleepStartDate);
    const endLabel = formatSleepDate(sleepDetailData.sleepEndDate);

    if (startLabel && endLabel) {
      if (startLabel === endLabel) {
        return startLabel;
      }
      return `${startLabel} → ${endLabel}`;
    }

    return startLabel ?? endLabel ?? null;
  }, [sleepDetailData.sleepStartDate, sleepDetailData.sleepEndDate]);

  const sleepTimeWindow = useMemo(() => {
    return formatTimeWindow(sleepDetailData.sleepStartTime, sleepDetailData.sleepEndTime);
  }, [sleepDetailData.sleepStartTime, sleepDetailData.sleepEndTime]);

  // Calculate sleep stage data
  const sleepStageData = useMemo(() => {
    // inBedMinutes already includes fallback logic (timeInBed OR totalSleepMinutes + awakeTime)
    // So we can use it directly as totalDuration
    const totalDuration = sleepDetailData.inBedMinutes;
    console.log('sleepStageData >>>', sleepDetailData);
    return {
      timeAsleep: sleepDetailData.totalSleepMinutes,
      totalDuration: totalDuration,
      deepSleep: sleepDetailData.deepSleepMinutes,
      remSleep: sleepDetailData.remSleepMinutes,
      lightSleep: sleepDetailData.lightSleepMinutes,
      awakeTime: sleepDetailData.awakeMinutes,
      sleepStartTime: sleepDetailData.sleepStartTime,
      sleepEndTime: sleepDetailData.sleepEndTime,
    };
  }, [sleepDetailData]);

  // Calculate percentages
  const sleepStagePercentages = useMemo(() => {
    const total = sleepStageData.timeAsleep;
    if (total === 0) return { rem: 0, light: 0, deep: 0 };
    return {
      rem: Math.round((sleepStageData.remSleep / total) * 100),
      light: Math.round((sleepStageData.lightSleep / total) * 100),
      deep: Math.round((sleepStageData.deepSleep / total) * 100),
    };
  }, [sleepStageData]);

  const sleepEfficiencyPercent = useMemo(() => {
    if (sleepStageData.totalDuration === 0) return 0;
    return Math.round((sleepStageData.timeAsleep / sleepStageData.totalDuration) * 100);
  }, [sleepStageData]);

  // Get component color for calculations
  const getComponentColor = (value: number): string => {
    if (value >= 75) return '#00FF88';
    if (value >= 50) return '#00D4FF';
    if (value >= 25) return '#FFB800';
    return '#FF3B30';
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Sleep Score Details</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <View style={styles.scoreContainer}>
              <Text style={styles.scoreValue}>{sleepScore}</Text>
              <Text style={styles.scoreUnit}>/100</Text>
            </View>
            <Text style={[styles.scoreStatus, { color: getSleepQualityColor(sleepScore) }]}>
              {getSleepQualityStatus(sleepScore)}
            </Text>
            <View
              style={[
                styles.dataSourceBadge,
            sleepDetailData.source === 'real' ? styles.realBadge : styles.missingBadge,
              ]}
            >
              <Text
                style={[
                  styles.dataSourceText,
              sleepDetailData.source === 'real' ? styles.realBadgeText : styles.missingBadgeText,
                ]}
              >
            {sleepDetailData.source === 'real' ? 'REAL DATA' : 'NO DATA'}
              </Text>
            </View>
          <View style={styles.sessionDateContainer}>
            <Text style={styles.sessionDateLabel}>Session</Text>
            <Text
              style={[
                styles.sessionDateValue,
                !sleepSessionDate && styles.sessionDateMissing,
              ]}
            >
              {sleepSessionDate ?? 'Date unavailable'}
            </Text>
            {sleepTimeWindow && (
              <Text style={styles.sessionTimeWindow}>
                {sleepTimeWindow}
              </Text>
            )}
          </View>
          </View>

          {/* Contributing Factors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributing Factors</Text>
            <ListSection>
              <ListItem label="Core Sleep" value={formatTime(sleepStageData.lightSleep)} />
              <ListItem label="Deep Sleep" value={formatTime(sleepStageData.deepSleep)} />
              <ListItem label="REM Sleep" value={formatTime(sleepStageData.remSleep)} />
              <ListItem label="Awakenings" value={`${sleepDetailData.awakenings}`} />
              <ListItem label="Bedtime" value={sleepDetailData.sleepStartTime} />
              <ListItem
                label="RHR Min"
                value={
                  sleepDetailData.rhrMin
                    ? `${formatValue(sleepDetailData.rhrMin)} bpm`
                    : 'N/A'
                }
              />
              <ListItem
                label="HRV (SDNN)"
                value={
                  sleepDetailData.sdnn
                    ? `${formatValue(sleepDetailData.sdnn)} ms`
                    : 'N/A'
                }
              />
            </ListSection>
          </View>

          {/* Time Asleep Summary */}
          <View style={styles.timeAsleepSection}>
            <View style={styles.timeAsleepHeader}>
              <Text style={styles.timeAsleepTitle}>Time asleep</Text>
              <TouchableOpacity style={styles.infoButton}>
                <Text style={styles.infoButtonText}>ⓘ</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.timeAsleepValueContainer}>
              <Text style={styles.timeAsleepHours}>{Math.floor(sleepStageData.timeAsleep / 60)}</Text>
              <Text style={styles.timeAsleepUnit}>h</Text>
              <Text style={styles.timeAsleepMinutes}>{Math.round(sleepStageData.timeAsleep % 60)}</Text>
              <Text style={styles.timeAsleepUnit}>m</Text>
            </View>
            <Text style={styles.totalDurationText}>
              Total duration (time in bed) {formatTimeShort(sleepStageData.totalDuration)}
            </Text>
          </View>

          {/* Sleep Stages Timeline Graph */}
          <View style={styles.stagesTimelineSection}>
            <SleepStagesTimeline
              sleepStartTime={sleepStageData.sleepStartTime}
              sleepEndTime={sleepStageData.sleepEndTime}
              deepSleep={sleepStageData.deepSleep}
              remSleep={sleepStageData.remSleep}
              lightSleep={sleepStageData.lightSleep}
              awakeTime={sleepStageData.awakeTime}
              totalDuration={sleepStageData.totalDuration}
            />
          </View>

          {/* Sleep Stage Breakdown List */}
          <View style={styles.stageBreakdownSection}>
            <SleepStageBreakdown
              awakeTime={sleepStageData.awakeTime}
              remSleep={sleepStageData.remSleep}
              remPercentage={sleepStagePercentages.rem}
              lightSleep={sleepStageData.lightSleep}
              lightPercentage={sleepStagePercentages.light}
              deepSleep={sleepStageData.deepSleep}
              deepPercentage={sleepStagePercentages.deep}
            />
          </View>

          {/* Calculation Breakdown */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown</Text>
            
            {/* Duration Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Duration (37.5%)</Text>
                <Text style={styles.calculationFormula}>
                  Sleep time vs baseline need (7.0-8.5 hrs)
                </Text>
                <Text style={styles.calculationDetail}>
                  Target: 7h 45m, Current: {formatTime(sleepStageData.timeAsleep)}
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor((sleepScoreComponents as any).duration || 0) }
              ]}>
                {Math.round((sleepScoreComponents as any).duration || 0)}
              </Text>
            </View>

            {/* Efficiency Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Efficiency (15%)</Text>
                <Text style={styles.calculationFormula}>
                  asleep / inBed ratio
                </Text>
                <Text style={styles.calculationDetail}>
                  Sleep efficiency: {sleepEfficiencyPercent}%
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor((sleepScoreComponents as any).efficiency || 0) }
              ]}>
                {Math.round((sleepScoreComponents as any).efficiency || 0)}
              </Text>
            </View>

            {/* Restfulness Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Restfulness (12.5%)</Text>
                <Text style={styles.calculationFormula}>
                  Based on wake fragmentation
                </Text>
                <Text style={styles.calculationDetail}>
                  {sleepDetailData.awakenings} awakenings, {formatTime(sleepDetailData.awakeMinutes)} wake time
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor((sleepScoreComponents as any).restfulness || 0) }
              ]}>
                {Math.round((sleepScoreComponents as any).restfulness || 0)}
              </Text>
            </View>

            {/* Stage Balance Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Stage Balance (10%)</Text>
                <Text style={styles.calculationFormula}>
                  REM + Deep sleep percentages
                </Text>
                <Text style={styles.calculationDetail}>
                  REM: {sleepStagePercentages.rem}%, Deep: {sleepStagePercentages.deep}%
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor((sleepScoreComponents as any).stageBalance || 0) }
              ]}>
                {Math.round((sleepScoreComponents as any).stageBalance || 0)}
              </Text>
            </View>

            {/* Timing Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Timing (17.5%)</Text>
                <Text style={styles.calculationFormula}>
                  Bedtime consistency vs chronotype
                </Text>
                <Text style={styles.calculationDetail}>
                  Bedtime: {sleepDetailData.bedtime}, Chronotype: {sleepDetailData.chronotype}
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(sleepScoreComponents.timing) }
              ]}>
                {Math.round(sleepScoreComponents.timing)}
              </Text>
            </View>

            {/* Restoration Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Restoration (20%)</Text>
                <Text style={styles.calculationFormula}>
                  RHR + SDNN vs personal baselines
                </Text>
                <Text style={styles.calculationDetail}>
                  RHR: {sleepDetailData.rhrMin ? formatValue(sleepDetailData.rhrMin) : 'N/A'} bpm (baseline: {sleepDetailData.rhrBaseline ? formatValue(sleepDetailData.rhrBaseline) : 'N/A'}), SDNN: {sleepDetailData.sdnn ? formatValue(sleepDetailData.sdnn) : 'N/A'} ms (baseline: {sleepDetailData.sdnnBaseline ? formatValue(sleepDetailData.sdnnBaseline) : 'N/A'})
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(sleepScoreComponents.restoration) }
              ]}>
                {Math.round(sleepScoreComponents.restoration)}
              </Text>
            </View>

            {/* Modifiers Component */}
            <View style={styles.calculationItem}>
              <View style={styles.calculationLeft}>
                <Text style={styles.calculationLabel}>Modifiers (≤5%)</Text>
                <Text style={styles.calculationFormula}>
                  SpO₂, respiration, temperature penalties
                </Text>
                <Text style={styles.calculationDetail}>
                  SpO₂: {sleepDetailData.modifiers.spo2 ? formatValue(sleepDetailData.modifiers.spo2) : 'N/A'}%, Respiration: {sleepDetailData.modifiers.respiration ? formatValue(sleepDetailData.modifiers.respiration) : 'N/A'} bpm, Temp: {sleepDetailData.modifiers.wristTemp ? formatValue(sleepDetailData.modifiers.wristTemp, 1) : 'N/A'}°C
                </Text>
              </View>
              <Text style={[
                styles.calculationValue,
                { color: getComponentColor(Math.abs((sleepScoreComponents as any).modifiers || 0)) }
              ]}>
                {((sleepScoreComponents as any).modifiers || 0) > 0 ? '+' : ''}{Math.round((sleepScoreComponents as any).modifiers || 0)}
              </Text>
            </View>

            {/* Final Score */}
            <View style={[styles.calculationItem, styles.finalItem]}>
              <View style={styles.calculationLeft}>
                <Text style={styles.finalLabel}>Final Sleep Score</Text>
                <Text style={styles.finalFormula}>
                  0.375 × {Math.round((sleepScoreComponents as any).duration || 0)} + 0.15 × {Math.round((sleepScoreComponents as any).efficiency || 0)} + 0.125 × {Math.round((sleepScoreComponents as any).restfulness || 0)} +{'\n'}
                  0.10 × {Math.round((sleepScoreComponents as any).stageBalance || 0)} + 0.175 × {Math.round(sleepScoreComponents.timing)} + 0.20 × {Math.round(sleepScoreComponents.restoration)} + {Math.round((sleepScoreComponents as any).modifiers || 0)}
                </Text>
              </View>
              <Text style={[
                styles.finalValue,
                { color: getSleepQualityColor(sleepScore) }
              ]}>
                {sleepScore}
              </Text>
            </View>
          </View>

          {/* Methodology */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                The sleep score is calculated using a comprehensive combination of sleep quality metrics:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Duration (37.5%):</Text> Sleep time vs baseline need (7.0-8.5 hrs optimal)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Efficiency (15%):</Text> Ratio of actual sleep to time in bed
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Restfulness (12.5%):</Text> Based on wake fragmentation and awakenings
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Stage Balance (10%):</Text> REM (20-25%) and Deep (15-20%) sleep percentages
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Timing (17.5%):</Text> Bedtime consistency vs personal chronotype
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Restoration (20%):</Text> RHR and SDNN vs personal baselines
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                Each component is weighted based on sleep science research, with duration being the most important factor for overall sleep quality.
              </Text>
            </View>
          </View>

          {/* Data Quality Note */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              {sleepDetailData.source === 'real' ? (
                <>
                  <Text style={styles.qualityText}>
                    ✅ This score reflects your latest Health app sleep data.
                  </Text>
                  <Text style={styles.qualityNote}>
                    We ingest the nightly sleep session (duration, stages, awakenings, timing) directly from HealthKit.
                    Some advanced metrics such as RHR baselines or SpO₂ penalties may still fall back to defaults if your
                    device does not provide them.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.qualityText}>
                    ⚠️ No recent Health app sleep session was found.
                  </Text>
                  <Text style={styles.qualityNote}>
                    Wear your Apple Watch overnight and grant Health permissions so we can ingest real sleep durations,
                    stages, and timing. Until then, your sleep score and details will remain at 0.
                  </Text>
                </>
              )}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

// Sleep Stages Timeline Component
interface SleepStagesTimelineProps {
  sleepStartTime: string;
  sleepEndTime: string;
  deepSleep: number;
  remSleep: number;
  lightSleep: number;
  awakeTime: number;
  totalDuration: number;
}

const SleepStagesTimeline: React.FC<SleepStagesTimelineProps> = ({
  sleepStartTime,
  sleepEndTime,
  deepSleep,
  remSleep,
  lightSleep,
  awakeTime,
  totalDuration,
}) => {
  const GRAPH_WIDTH = width - 60; // Reduced by 20px for right margin
  const GRAPH_HEIGHT = 80;
  const BAR_HEIGHT = 40;

  // Calculate total sleep time to check if we have any data
  const totalSleepTime = awakeTime + remSleep + lightSleep + deepSleep;
  
  // Use totalSleepTime as fallback if totalDuration is 0 but we have sleep data
  const effectiveDuration = totalDuration > 0 ? totalDuration : totalSleepTime;

  if (effectiveDuration <= 0 || totalSleepTime <= 0) {
    return (
      <View style={[timelineStyles.container, timelineStyles.emptyState]}>
        <Text style={timelineStyles.emptyStateText}>No sleep stage data</Text>
      </View>
    );
  }

  const isValidTime = (time: string): boolean => {
    if (!time || time === 'N/A') return false;
    const parts = time.split(':');
    if (parts.length < 2) return false;
    return !Number.isNaN(Number(parts[0])) && !Number.isNaN(Number(parts[1]));
  };

  // Convert times to minutes from midnight
  const timeToMinutes = (time: string): number => {
    if (!isValidTime(time)) {
      return 0;
    }
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };

  const startMinutes = timeToMinutes(sleepStartTime);
  const endMinutes = timeToMinutes(sleepEndTime);
  
  // Format time for display split into time and am/pm (multi-line)
  const formatTimeForDisplay = (time: string): { time: string; ampm: string } => {
    if (!isValidTime(time)) {
      return { time: '--:--', ampm: '' };
    }
    const [hours, minutes] = time.split(':').map(Number);
    const ampm = hours >= 12 ? 'pm' : 'am';
    const displayHour = hours % 12 || 12;
    return {
      time: `${displayHour}:${minutes.toString().padStart(2, '0')}`,
      ampm: ampm,
    };
  };

  // Generate time labels at the beginning and end of every sleep stage
  const timeLabels = useMemo(() => {
    if (effectiveDuration <= 0) {
      return [];
    }

    const labels: Array<{ time: string; ampm: string; position: number }> = [];
    
    // Helper function to add a time label at a specific position (in minutes from start)
    const addLabel = (minutesFromStart: number, positionPercent: number) => {
      const totalMinutes = startMinutes + minutesFromStart;
      const hours = Math.floor(totalMinutes / 60) % 24;
      const mins = Math.round(totalMinutes % 60);
      const timeStr = `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
      const formatted = formatTimeForDisplay(timeStr);
      
      labels.push({
        time: formatted.time,
        ampm: formatted.ampm,
        position: positionPercent,
      });
    };
    
    // Always add start time label (beginning of sleep)
    const startTimeFormatted = formatTimeForDisplay(sleepStartTime);
    labels.push({
      time: startTimeFormatted.time,
      ampm: startTimeFormatted.ampm,
      position: 0,
    });
    
    let cumulativeMinutes = 0;
    
    // Awake phase: END label (start is already added above)
    if (awakeTime > 0) {
      cumulativeMinutes += awakeTime;
      const awakeEndPosition = (cumulativeMinutes / effectiveDuration) * 100;
      addLabel(cumulativeMinutes, awakeEndPosition);
    }
    
    // REM phase: START and END labels
    if (remSleep > 0) {
      // START of REM - explicit label at this position
      const remStartPosition = (cumulativeMinutes / effectiveDuration) * 100;
      addLabel(cumulativeMinutes, remStartPosition);
      
      // END of REM
      cumulativeMinutes += remSleep;
      const remEndPosition = (cumulativeMinutes / effectiveDuration) * 100;
      addLabel(cumulativeMinutes, remEndPosition);
    }
    
    // Light phase: START and END labels  
    if (lightSleep > 0) {
      // START of light - explicit label at this position
      const lightStartPosition = (cumulativeMinutes / effectiveDuration) * 100;
      addLabel(cumulativeMinutes, lightStartPosition);
      
      // END of light
      cumulativeMinutes += lightSleep;
      const lightEndPosition = (cumulativeMinutes / effectiveDuration) * 100;
      addLabel(cumulativeMinutes, lightEndPosition);
    }
    
    // Deep phase: START and END labels
    if (deepSleep > 0) {
      // START of deep - explicit label at this position
      const deepStartPosition = (cumulativeMinutes / effectiveDuration) * 100;
      addLabel(cumulativeMinutes, deepStartPosition);
      
      // END of deep (will be same as final end time, but we add it explicitly)
      cumulativeMinutes += deepSleep;
      const deepEndPosition = (cumulativeMinutes / effectiveDuration) * 100;
      addLabel(cumulativeMinutes, deepEndPosition);
    }
    
    // Always add final end label (end of sleep) at position 100
    const endTimeFormatted = formatTimeForDisplay(sleepEndTime);
    const lastLabel = labels[labels.length - 1];
    if (!lastLabel || lastLabel.position < 99.9) {
      labels.push({
        time: endTimeFormatted.time,
        ampm: endTimeFormatted.ampm,
        position: 100,
      });
    }
    
    // Remove exact duplicates (same position, same time) but keep if positions differ slightly
    const uniqueLabels = labels.filter((label, index, self) => 
      index === self.findIndex(l => 
        Math.abs(l.position - label.position) < 0.01 &&
        l.time === label.time &&
        l.ampm === label.ampm
      )
    );
    
    return uniqueLabels.sort((a, b) => a.position - b.position);
  }, [sleepStartTime, sleepEndTime, startMinutes, effectiveDuration, awakeTime, remSleep, lightSleep, deepSleep]);

  // Calculate segment positions and widths based on time
  // Each phase gets its own row (y-position), and segments span across time (x-axis)
  const segments = useMemo(() => {
    const segments: Array<{ type: 'awake' | 'rem' | 'light' | 'deep'; x: number; width: number; y: number; height: number }> = [];
    
    // Define y-positions for each phase (from top to bottom)
    const PHASE_HEIGHT = BAR_HEIGHT / 4; // Each phase gets 1/4 of the bar height
    const phaseYPositions = {
      awake: 0,
      rem: PHASE_HEIGHT,
      light: PHASE_HEIGHT * 2,
      deep: PHASE_HEIGHT * 3,
    };
    
    // Calculate the total sleep time (sum of all phases)
    const totalSleepTime = awakeTime + remSleep + lightSleep + deepSleep;
    
    // If we have valid sleep data, calculate widths proportionally
    if (totalSleepTime > 0 && effectiveDuration > 0) {
      // Calculate widths based on actual durations
      const awakeWidth = (awakeTime / effectiveDuration) * GRAPH_WIDTH;
      const remWidth = (remSleep / effectiveDuration) * GRAPH_WIDTH;
      const lightWidth = (lightSleep / effectiveDuration) * GRAPH_WIDTH;
      const deepWidth = (deepSleep / effectiveDuration) * GRAPH_WIDTH;
      
      // Calculate cumulative positions
      let currentX = 0;
      
      // Awake phase
      if (awakeTime > 0 && awakeWidth > 0) {
        segments.push({
          type: 'awake',
          x: currentX,
          width: awakeWidth,
          y: phaseYPositions.awake,
          height: PHASE_HEIGHT,
        });
        currentX += awakeWidth;
      }
      
      // REM phase
      if (remSleep > 0 && remWidth > 0) {
        segments.push({
          type: 'rem',
          x: currentX,
          width: remWidth,
          y: phaseYPositions.rem,
          height: PHASE_HEIGHT,
        });
        currentX += remWidth;
      }
      
      // Light phase
      if (lightSleep > 0 && lightWidth > 0) {
        segments.push({
          type: 'light',
          x: currentX,
          width: lightWidth,
          y: phaseYPositions.light,
          height: PHASE_HEIGHT,
        });
        currentX += lightWidth;
      }
      
      // Deep phase
      if (deepSleep > 0 && deepWidth > 0) {
        segments.push({
          type: 'deep',
          x: currentX,
          width: deepWidth,
          y: phaseYPositions.deep,
          height: PHASE_HEIGHT,
        });
        currentX += deepWidth;
      }
      
      // Ensure the chart fills exactly to GRAPH_WIDTH
      const totalUsedWidth = segments.reduce((sum, seg) => sum + seg.width, 0);
      const remainingWidth = GRAPH_WIDTH - totalUsedWidth;
      
      if (segments.length > 0 && Math.abs(remainingWidth) > 0.01) {
        // Distribute any remaining width proportionally
        if (remainingWidth > 0) {
          // Add remaining width to the last segment
          const lastSegment = segments[segments.length - 1];
          lastSegment.width += remainingWidth;
        } else {
          // Scale down if we overflowed
          const scale = GRAPH_WIDTH / totalUsedWidth;
          segments.forEach(seg => {
            seg.x *= scale;
            seg.width *= scale;
          });
        }
      }
    }
    
    return segments;
  }, [effectiveDuration, awakeTime, remSleep, lightSleep, deepSleep, GRAPH_WIDTH]);

  const getStageColor = (type: string): string => {
    switch (type) {
      case 'awake': return '#FFFFFF';
      case 'rem': return '#7DD3FC'; // Light blue
      case 'light': return '#3B82F6'; // Medium blue
      case 'deep': return '#1E40AF'; // Dark blue
      default: return '#FFFFFF';
    }
  };

  return (
    <View style={timelineStyles.container}>
      {/* Y-axis labels for sleep phases */}
      <View style={timelineStyles.yAxisContainer}>
        <Text style={timelineStyles.yAxisLabel}>Awake</Text>
        <Text style={timelineStyles.yAxisLabel}>REM</Text>
        <Text style={timelineStyles.yAxisLabel}>Light</Text>
        <Text style={timelineStyles.yAxisLabel}>Deep</Text>
      </View>
      
      {/* Chart area */}
      <View style={timelineStyles.chartContainer}>
        <View style={timelineStyles.chartWrapper}>
          <Svg width={GRAPH_WIDTH} height={GRAPH_HEIGHT + 20}>
            {segments.map((segment, index) => (
              <Rect
                key={index}
                x={segment.x}
                y={segment.y}
                width={segment.width}
                height={segment.height}
                fill={getStageColor(segment.type)}
                rx={2}
              />
            ))}
            {/* Vertical tick marks for time labels */}
            {timeLabels.map((label, index) => {
              const xPosition = (label.position / 100) * GRAPH_WIDTH;
              return (
                <Line
                  key={`tick-${index}`}
                  x1={xPosition}
                  y1={GRAPH_HEIGHT}
                  x2={xPosition}
                  y2={GRAPH_HEIGHT + 6}
                  stroke="#666666"
                  strokeWidth={1}
                />
              );
            })}
            {/* Start and end dots - positioned at middle of chart */}
            <Rect x={0} y={GRAPH_HEIGHT / 2 - 4} width={8} height={8} fill="#FFFFFF" rx={4} />
            <Rect x={GRAPH_WIDTH - 8} y={GRAPH_HEIGHT / 2 - 4} width={8} height={8} fill="#FFFFFF" rx={4} />
          </Svg>
          
          {/* Time labels */}
          <View style={timelineStyles.timeLabelsContainer}>
            {timeLabels.map((label, index) => (
              <View
                key={index}
                style={[
                  timelineStyles.timeLabelWrapper,
                  { left: `${label.position}%` },
                  index === 0 && timelineStyles.timeLabelFirst,
                  index === timeLabels.length - 1 && timelineStyles.timeLabelLast,
                ]}
              >
                <Text style={timelineStyles.timeLabel}>{label.time}</Text>
                <Text style={timelineStyles.timeLabelAmpm}>{label.ampm}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
};

// Sleep Stage Breakdown Component
interface SleepStageBreakdownProps {
  awakeTime: number;
  remSleep: number;
  remPercentage: number;
  lightSleep: number;
  lightPercentage: number;
  deepSleep: number;
  deepPercentage: number;
}

const SleepStageBreakdown: React.FC<SleepStageBreakdownProps> = ({
  awakeTime,
  remSleep,
  remPercentage,
  lightSleep,
  lightPercentage,
  deepSleep,
  deepPercentage,
}) => {
  const formatTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  const stages = [
    { name: 'Awake', time: awakeTime, percentage: 0, color: '#FFFFFF' },
    { name: 'REM', time: remSleep, percentage: remPercentage, color: '#7DD3FC' },
    { name: 'Light', time: lightSleep, percentage: lightPercentage, color: '#3B82F6' },
    { name: 'Deep', time: deepSleep, percentage: deepPercentage, color: '#1E40AF' },
  ];

  return (
    <View style={breakdownStyles.container}>
      {stages.map((stage, index) => (
        <View key={index} style={breakdownStyles.stageItem}>
          <View style={[breakdownStyles.colorSquare, { backgroundColor: stage.color }]} />
          <Text style={breakdownStyles.stageName}>{stage.name}</Text>
          <Text style={breakdownStyles.stageTime}>
            {formatTime(stage.time)}
            {stage.percentage > 0 && ` ${stage.percentage}%`}
          </Text>
        </View>
      ))}
    </View>
  );
};

const timelineStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    marginBottom: 24,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  emptyStateText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  yAxisContainer: {
    width: 50,
    justifyContent: 'space-between',
    paddingRight: 8,
    paddingTop: 10,
    paddingBottom: 10,
  },
  yAxisLabel: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
    height: 20,
    textAlign: 'right',
  },
  chartContainer: {
    flex: 1,
    paddingRight: 20, // Add right margin
  },
  chartWrapper: {
    width: '100%',
  },
  timeLabelsContainer: {
    position: 'relative',
    width: '100%',
    marginTop: 8,
    height: 36,
    paddingHorizontal: 2,
  },
  timeLabelWrapper: {
    position: 'absolute',
    alignItems: 'center',
    width: 40,
    transform: [{ translateX: -20 }], // Center the label (half of width)
  },
  timeLabelFirst: {
    transform: [{ translateX: 0 }], // Align start label to left
    alignItems: 'flex-start',
  },
  timeLabelLast: {
    transform: [{ translateX: -40 }], // Align end label to right
    alignItems: 'flex-end',
  },
  timeLabel: {
    fontSize: 9,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
    lineHeight: 11,
    textAlign: 'center',
  },
  timeLabelAmpm: {
    fontSize: 7,
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '400',
    lineHeight: 9,
    textAlign: 'center',
    marginTop: -1,
  },
});

const breakdownStyles = StyleSheet.create({
  container: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
  },
  stageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  colorSquare: {
    width: 12,
    height: 12,
    borderRadius: 2,
    marginRight: 12,
  },
  stageName: {
    fontSize: 15,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    flex: 1,
  },
  stageTime: {
    fontSize: 15,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
  },
});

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
    paddingHorizontal: 20,
  },
  timeAsleepSection: {
    marginBottom: 24,
  },
  timeAsleepHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  timeAsleepTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
  },
  infoButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: HEALTH_COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoButtonText: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
  },
  timeAsleepValueContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 4,
  },
  timeAsleepHours: {
    fontSize: 48,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    lineHeight: 56,
  },
  timeAsleepMinutes: {
    fontSize: 48,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    lineHeight: 56,
    marginLeft: 4,
  },
  timeAsleepUnit: {
    fontSize: 24,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginLeft: 2,
    lineHeight: 32,
  },
  totalDurationText: {
    fontSize: 14,
    fontWeight: '400',
    color: '#60A5FA', // Light blue
    marginTop: 4,
  },
  stagesTimelineSection: {
    marginBottom: 24,
  },
  stageBreakdownSection: {
    marginBottom: 24,
  },
  scoreSection: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  scoreContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  scoreValue: {
    fontSize: 64,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    lineHeight: 72,
  },
  scoreUnit: {
    fontSize: 18,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    marginTop: -8,
  },
  scoreStatus: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 16,
  },
  dataSourceBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  dataSourceText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sessionDateContainer: {
    marginTop: 12,
    alignItems: 'center',
  },
  sessionDateLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: HEALTH_COLORS.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  sessionDateValue: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  sessionDateMissing: {
    color: HEALTH_COLORS.text.secondary,
    fontWeight: '500',
  },
  sessionTimeWindow: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginTop: 4,
  },
  realBadge: {
    backgroundColor: '#34d399',
    borderColor: '#34d399',
  },
  missingBadge: {
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    borderColor: 'rgba(148, 163, 184, 0.5)',
  },
  realBadgeText: {
    color: '#0f172a',
  },
  missingBadgeText: {
    color: HEALTH_COLORS.text.secondary,
  },
  section: {
    marginBottom: 24,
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
    width: '48%',
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  dataLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  dataValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  calculationItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  calculationLeft: {
    flex: 1,
    marginRight: 16,
  },
  calculationLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  calculationFormula: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    marginBottom: 4,
  },
  calculationDetail: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    fontStyle: 'italic',
  },
  calculationValue: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
    minWidth: 40,
  },
  totalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  finalItem: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    borderBottomWidth: 0,
  },
  finalLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
  },
  finalFormula: {
    fontSize: 12,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    fontFamily: 'monospace',
    lineHeight: 16,
  },
  finalValue: {
    fontSize: 24,
    fontWeight: '800',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'right',
  },
  methodologyContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  methodologyText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 16,
    lineHeight: 22,
  },
  methodologyList: {
    marginBottom: 16,
  },
  methodologyItem: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 20,
  },
  methodologyBold: {
    fontWeight: '600',
  },
  methodologyNote: {
    fontSize: 14,
    fontWeight: '500',
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  qualityContent: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    padding: 16,
    borderRadius: 12,
  },
  qualityText: {
    fontSize: 16,
    fontWeight: '500',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 8,
    lineHeight: 22,
  },
  qualityNote: {
    fontSize: 14,
    fontWeight: '400',
    color: HEALTH_COLORS.text.secondary,
    lineHeight: 20,
  },
});

export default SleepScoreDetailsScreen;
