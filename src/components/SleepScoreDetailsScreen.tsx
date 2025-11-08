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
import { SleepScoreComponents } from '../types/health';
import { SleepScoreService } from '../services/SleepScoreService';

interface SleepScoreDetailsScreenProps {
  sleepScoreComponents: SleepScoreComponents;
  visible: boolean;
  onClose: () => void;
}

const { width } = Dimensions.get('window');

const SleepScoreDetailsScreen: React.FC<SleepScoreDetailsScreenProps> = ({
  sleepScoreComponents,
  visible,
  onClose,
}) => {
  const { final: sleepScore } = sleepScoreComponents;
  
  // Generate sample data for display (same data used in calculation)
  const sampleData = SleepScoreService.generateSampleSleepData();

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

  // Calculate sleep stage data
  const sleepStageData = useMemo(() => {
    const totalSleep = sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM;
    const timeInBed = sampleData.stages.inBed;
    const awakeTime = timeInBed - totalSleep;
    
    // Parse sleep start and end times
    const bedtime = sampleData.timing.bedtime;
    const [bedHour, bedMin] = bedtime.split(':').map(Number);
    const bedMinutes = bedHour * 60 + bedMin;
    const wakeMinutes = bedMinutes + timeInBed;
    const wakeHour = Math.floor(wakeMinutes / 60) % 24;
    const wakeMin = wakeMinutes % 60;
    const sleepEndTime = `${wakeHour.toString().padStart(2, '0')}:${wakeMin.toString().padStart(2, '0')}`;
    
    return {
      timeAsleep: totalSleep, // minutes
      totalDuration: timeInBed, // minutes
      deepSleep: sampleData.stages.asleepDeep,
      remSleep: sampleData.stages.asleepREM,
      lightSleep: sampleData.stages.asleepCore,
      awakeTime: awakeTime,
      sleepStartTime: bedtime,
      sleepEndTime: sleepEndTime,
    };
  }, [sampleData]);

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
            <View style={styles.sampleDataBadge}>
              <Text style={styles.sampleDataText}>SAMPLE DATA</Text>
            </View>
          </View>

          {/* Contributing Factors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Contributing Factors</Text>
            <ListSection>
              <ListItem label="Total Sleep" value={`${formatTime(sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM)}`} />
              <ListItem label="Core Sleep" value={`${formatTime(sampleData.stages.asleepCore)}`} />
              <ListItem label="Deep Sleep" value={`${formatTime(sampleData.stages.asleepDeep)}`} />
              <ListItem label="REM Sleep" value={`${formatTime(sampleData.stages.asleepREM)}`} />
              <ListItem label="Awakenings" value={`${sampleData.fragmentation.awakenings}`} />
              <ListItem label="Bedtime" value={`${sampleData.timing.bedtime}`} />
              <ListItem label="RHR Min" value={`${formatValue(sampleData.restoration.rhrMin)} bpm`} />
              <ListItem label="HRV (SDNN)" value={`${formatValue(sampleData.restoration.sdnn)} ms`} />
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
              Total duration {formatTimeShort(sleepStageData.totalDuration)}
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
                  Target: 7h 45m, Current: {formatTime(sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM)}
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
                  Sleep efficiency: {Math.round(((sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM) / sampleData.stages.inBed) * 100)}%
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
                  {sampleData.fragmentation.awakenings} awakenings, {formatTime(sampleData.fragmentation.totalWakeTime)} wake time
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
                  REM: {Math.round((sampleData.stages.asleepREM / (sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM)) * 100)}%, Deep: {Math.round((sampleData.stages.asleepDeep / (sampleData.stages.asleepCore + sampleData.stages.asleepDeep + sampleData.stages.asleepREM)) * 100)}%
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
                  Bedtime: {sampleData.timing.bedtime}, Chronotype: {sampleData.timing.chronotype}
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
                  RHR: {formatValue(sampleData.restoration.rhrMin)} bpm (baseline: {formatValue(sampleData.restoration.rhrBaseline)}), SDNN: {formatValue(sampleData.restoration.sdnn)} ms (baseline: {formatValue(sampleData.restoration.sdnnBaseline)})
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
                  SpO₂: {formatValue(sampleData.modifiers.spo2)}%, Respiration: {formatValue(sampleData.modifiers.respiration)} bpm, Temp: {formatValue(sampleData.modifiers.wristTemp, 1)}°C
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
              <Text style={styles.qualityText}>
                ⚠️ This score uses sample data as real sleep measurements are not currently available.
              </Text>
              <Text style={styles.qualityNote}>
                Sleep score calculation requires detailed sleep stage data (Core, Deep, REM), sleep fragmentation metrics, timing consistency, and restoration indicators which need to be collected from HealthKit sleep data. Currently using sample data for demonstration purposes.
              </Text>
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

  // Convert times to minutes from midnight
  const timeToMinutes = (time: string): number => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };

  const startMinutes = timeToMinutes(sleepStartTime);
  const endMinutes = timeToMinutes(sleepEndTime);
  
  // Format time for display split into time and am/pm (multi-line)
  const formatTimeForDisplay = (time: string): { time: string; ampm: string } => {
    const [hours, minutes] = time.split(':').map(Number);
    const ampm = hours >= 12 ? 'pm' : 'am';
    const displayHour = hours % 12 || 12;
    return {
      time: `${displayHour}:${minutes.toString().padStart(2, '0')}`,
      ampm: ampm,
    };
  };

  // Generate time labels at each sleep phase transition
  const timeLabels = useMemo(() => {
    const labels: Array<{ time: string; ampm: string; position: number }> = [];
    
    // Calculate phase boundaries as percentages
    let currentPosition = 0;
    
    // Start time (beginning of awake phase)
    const startTimeFormatted = formatTimeForDisplay(sleepStartTime);
    labels.push({
      time: startTimeFormatted.time,
      ampm: startTimeFormatted.ampm,
      position: 0,
    });
    
    // End of awake phase / Start of REM phase
    if (awakeTime > 0) {
      currentPosition = (awakeTime / totalDuration) * 100;
      const awakeEndMinutes = startMinutes + awakeTime;
      const hours = Math.floor(awakeEndMinutes / 60) % 24;
      const mins = Math.round(awakeEndMinutes % 60);
      const timeStr = `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
      const formatted = formatTimeForDisplay(timeStr);
      
      // Only add if not too close to start
      if (currentPosition > 5) {
        labels.push({
          time: formatted.time,
          ampm: formatted.ampm,
          position: currentPosition,
        });
      }
    }
    
    // End of REM phase / Start of Light phase
    if (remSleep > 0) {
      currentPosition = ((awakeTime + remSleep) / totalDuration) * 100;
      const remEndMinutes = startMinutes + awakeTime + remSleep;
      const hours = Math.floor(remEndMinutes / 60) % 24;
      const mins = Math.round(remEndMinutes % 60);
      const timeStr = `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
      const formatted = formatTimeForDisplay(timeStr);
      
      const lastLabel = labels[labels.length - 1];
      if (currentPosition - lastLabel.position > 3) {
        labels.push({
          time: formatted.time,
          ampm: formatted.ampm,
          position: currentPosition,
        });
      }
    }
    
    // End of Light phase / Start of Deep phase
    if (lightSleep > 0) {
      currentPosition = ((awakeTime + remSleep + lightSleep) / totalDuration) * 100;
      const lightEndMinutes = startMinutes + awakeTime + remSleep + lightSleep;
      const hours = Math.floor(lightEndMinutes / 60) % 24;
      const mins = Math.round(lightEndMinutes % 60);
      const timeStr = `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
      const formatted = formatTimeForDisplay(timeStr);
      
      const lastLabel = labels[labels.length - 1];
      if (currentPosition - lastLabel.position > 3) {
        labels.push({
          time: formatted.time,
          ampm: formatted.ampm,
          position: currentPosition,
        });
      }
    }
    
    // End time (end of last phase)
    const endTimeFormatted = formatTimeForDisplay(sleepEndTime);
    const lastLabel = labels[labels.length - 1];
    if (100 - lastLabel.position > 3) {
      labels.push({
        time: endTimeFormatted.time,
        ampm: endTimeFormatted.ampm,
        position: 100,
      });
    } else {
      // Replace last label with end time if too close
      labels[labels.length - 1] = {
        time: endTimeFormatted.time,
        ampm: endTimeFormatted.ampm,
        position: 100,
      };
    }
    
    return labels;
  }, [sleepStartTime, sleepEndTime, startMinutes, totalDuration, awakeTime, remSleep, lightSleep]);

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
    if (totalSleepTime > 0 && totalDuration > 0) {
      // Calculate widths based on actual durations
      const awakeWidth = (awakeTime / totalDuration) * GRAPH_WIDTH;
      const remWidth = (remSleep / totalDuration) * GRAPH_WIDTH;
      const lightWidth = (lightSleep / totalDuration) * GRAPH_WIDTH;
      const deepWidth = (deepSleep / totalDuration) * GRAPH_WIDTH;
      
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
  }, [totalDuration, awakeTime, remSleep, lightSleep, deepSleep, GRAPH_WIDTH]);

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
  sampleDataBadge: {
    backgroundColor: '#FFB800',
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
