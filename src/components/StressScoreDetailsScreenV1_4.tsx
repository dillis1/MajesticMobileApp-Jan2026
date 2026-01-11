import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
  Pressable,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import Svg, { Circle, Line, Path, Text as SvgText, Rect } from 'react-native-svg';
import { HEALTH_COLORS } from '../constants/healthConstants';
import Button from './ui/Button';
import { ListSection, ListItem } from './ui/List';
import { StressData } from '../services/StressService';
import { StressServiceV1_4, StressV1_4State, StressV1_4Window } from '../services/StressServiceV1_4';
import { StressTimeSeriesHistoryService, getLocalDateString, getTodayDateString } from '../services/StressTimeSeriesHistoryService';
import HealthKitService, { HealthKitSample } from '../services/HealthKitBridge';
import InterpretationBlock from './ui/InterpretationBlock';
import { getStressInterpretation } from '../services/SignalInterpretationService';
import { SignalInterpretation } from '../types/signalInterpretation';

interface StressScoreDetailsScreenV1_4Props {
  stressData: StressData;
  visible: boolean;
  onClose: () => void;
  v1_4State?: StressV1_4State | null;
  onStateUpdate?: (newState: StressV1_4State) => void;
}

const { width } = Dimensions.get('window');

const StressScoreDetailsScreenV1_4: React.FC<StressScoreDetailsScreenV1_4Props> = ({
  stressData,
  visible,
  onClose,
  v1_4State: propV1_4State,
  onStateUpdate,
}) => {
  const { stressScore, heartRate, hrv, temperature, steps, isRealData } = stressData;
  const [localV1_4State, setLocalV1_4State] = useState<StressV1_4State | null>(null);
  const lastUpdateRef = useRef<string>('');
  const [interpretation, setInterpretation] = useState<SignalInterpretation | null>(null);
  
  // Intraday chart state
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [dayWindows, setDayWindows] = useState<StressV1_4Window[]>([]);
  const [sleepPeriods, setSleepPeriods] = useState<HealthKitSample[]>([]);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [selectedPoint, setSelectedPoint] = useState<{
    index: number;
    x: number;
    y: number;
    score: number;
    time: string;
  } | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  
  // Use prop state if provided, otherwise use local state
  const v1_4State = propV1_4State ?? localV1_4State;
  const setV1_4State = onStateUpdate ?? setLocalV1_4State;

  // Initialize v1.4 state on mount (only if not provided as prop)
  useEffect(() => {
    if (!v1_4State && !propV1_4State) {
      // Initialize with reasonable defaults
      const initialState = StressServiceV1_4.initializeState(
        heartRate > 0 ? heartRate - 10 : 60, // Estimate resting HR
        hrv > 0 ? hrv : 35 // Estimate RMSSD baseline
      );
      setV1_4State(initialState);
    }
  }, [propV1_4State, heartRate, hrv, setV1_4State]);

  // Get current stress score from v1.4 state
  const currentStressScore = useMemo(() => {
    if (!v1_4State) return stressScore;
    return StressServiceV1_4.getCurrentStressScore(v1_4State) || stressScore;
  }, [v1_4State, stressScore]);

  // Get most recent window with a valid score (for timestamp display)
  const latestWindow = useMemo(() => {
    if (!v1_4State || v1_4State.timeSeries.length === 0) return null;
    // Find most recent window with a valid score
    for (let i = v1_4State.timeSeries.length - 1; i >= 0; i--) {
      const window = v1_4State.timeSeries[i];
      if (window.stressScore !== null) {
        return window;
      }
    }
    return null;
  }, [v1_4State]);

  // Format timestamp for display (e.g., "3:53 pm")
  const formatStressTime = (windowStart: number): string => {
    const d = new Date(windowStart);
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  };

  // Determine stress band from score
  const stressBand = useMemo((): 'Restored' | 'Relaxed' | 'Engaged' | 'Stressed' | null => {
    if (currentStressScore === null) return null;
    if (currentStressScore < 25) return 'Restored';
    if (currentStressScore < 50) return 'Relaxed';
    if (currentStressScore < 75) return 'Engaged';
    return 'Stressed';
  }, [currentStressScore]);

  // Load interpretation when stress data changes
  useEffect(() => {
    async function loadInterpretation() {
      // Determine status
      const status = !v1_4State ? 'collecting' : 
        (v1_4State.timeSeries.length === 0 ? 'collecting' : 'active');
      
      const rawBreakdown = latestWindow?.raw ? {
        h: latestWindow.raw.h,
        v: latestWindow.raw.v,
        tC: latestWindow.raw.tC,
      } : undefined;
      
      const interp = await getStressInterpretation({
        score: currentStressScore,
        band: stressBand,
        status: status as 'active' | 'collecting' | 'frozen_due_to_gap',
        rawBreakdown,
      });
      setInterpretation(interp);
    }
    loadInterpretation();
  }, [currentStressScore, stressBand, v1_4State, latestWindow]);

  // Update state when calculation inputs change to accumulate baselines
  // Use a ref to prevent infinite loops by tracking what we've already updated
  useEffect(() => {
    if (!v1_4State || !visible) return;

    const now = Date.now();
    // Create a unique key for this update to prevent duplicate updates
    const updateKey = `${heartRate}-${hrv}-${temperature}-${steps}-${Math.floor(now / 15000)}`; // 15-second buckets
    if (lastUpdateRef.current === updateKey) {
      return; // Already updated for these inputs
    }

    const inputs = StressServiceV1_4.convertToV1_4Inputs(
      heartRate,
      hrv,
      temperature,
      steps,
      true, // Assume awake
      now
    );

    const { newState } = StressServiceV1_4.calculateStressV1_4(inputs, v1_4State);
    lastUpdateRef.current = updateKey;
    setV1_4State(newState);
  }, [visible, heartRate, hrv, temperature, steps, v1_4State, setV1_4State]);

  // Get calculation breakdown for display from latest window
  const calculation = useMemo(() => {
    if (!latestWindow || !latestWindow.raw) {
      // Fallback if no valid window
      return {
        HR_ratio: 0,
        h: 0,
        v: 0,
        tC: 0,
        S_raw: 0,
        median: 0,
        iqr: 0,
        z: 0,
        L: 0,
        S_scaled: currentStressScore,
        S_smoothed: currentStressScore,
        gated: false,
        gateReason: undefined,
        fastBaseline_HR: 0,
        fastBaseline_RMSSD: 0,
        slowBaseline_HR: 0,
        slowBaseline_RMSSD: 0,
        combinedBaseline_HR: 0,
        combinedBaseline_RMSSD: 0,
        isProvisional: false,
        timeOfDayBin: 'MIDDAY' as const,
        state: 'RESTING' as const,
      };
    }

    // Get breakdown from most recent calculation
    // We need to recalculate to get full breakdown, or store it in state
    // For now, use the raw values from the window
    const raw = latestWindow.raw;
    const timeOfDayBin = latestWindow.timeOfDayBin;
    const binBaselines = v1_4State?.baselines[timeOfDayBin];

    return {
      HR_ratio: 0, // Would need to recalculate
      h: raw.h,
      v: raw.v,
      tC: raw.tC,
      S_raw: raw.S_raw,
      median: 0, // Would need daily stats
      iqr: 0,
      z: 0,
      L: 0,
      S_scaled: latestWindow.stressScore || 0,
      S_smoothed: latestWindow.stressScore || 0,
      gated: false,
      gateReason: latestWindow.gatedReason,
      fastBaseline_HR: binBaselines?.fastBaseline_3d.HR || 0,
      fastBaseline_RMSSD: binBaselines?.fastBaseline_3d.RMSSD || 0,
      slowBaseline_HR: binBaselines?.slowBaseline_7_10d.HR || 0,
      slowBaseline_RMSSD: binBaselines?.slowBaseline_7_10d.RMSSD || 0,
      combinedBaseline_HR: 0, // Would need to recalculate
      combinedBaseline_RMSSD: 0,
      isProvisional: latestWindow.isProvisional,
      timeOfDayBin,
      state: latestWindow.state,
    };
  }, [latestWindow, v1_4State, currentStressScore]);

  const getStressColor = (value: number) => {
    if (value >= 75) return '#FF3B30'; // Stressed
    if (value >= 50) return '#FFB800'; // Engaged
    if (value >= 25) return '#00D4FF'; // Calm
    return '#00FF88'; // Recovered
  };

  const getStressStatus = (value: number) => {
    if (value >= 75) return 'Stressed';
    if (value >= 50) return 'Engaged';
    if (value >= 25) return 'Calm';
    return 'Recovered';
  };

  const getDataQualityBadge = () => {
    return isRealData ? (
      <View style={styles.realDataBadge}>
        <Text style={styles.realDataText}>REAL DATA</Text>
      </View>
    ) : (
      <View style={styles.sampleDataBadge}>
        <Text style={styles.sampleDataText}>SAMPLE DATA</Text>
      </View>
    );
  };

  const formatValue = (value: number, decimals: number = 1) => {
    return value.toFixed(decimals);
  };

  const getComponentColor = (value: number, isPositive: boolean = false) => {
    if (value === 0) return HEALTH_COLORS.text.secondary;
    if (isPositive) {
      return value > 0 ? '#FF3B30' : '#00FF88'; // Red for higher stress, green for lower
    }
    return value > 0 ? '#FF3B30' : '#00FF88';
  };

  // Load available dates index when screen becomes visible
  useEffect(() => {
    if (visible) {
      StressTimeSeriesHistoryService.getAvailableDates().then(setAvailableDates);
    }
  }, [visible]);

  // Load windows for selected date
  useEffect(() => {
    if (!visible) return;

    const todayStr = getTodayDateString();
    const isToday = selectedDate === todayStr;

    const loadData = async () => {
      let windows: StressV1_4Window[] = [];

      if (isToday && v1_4State) {
        // For today, use in-memory timeSeries filtered by LOCAL date
        // Only show complete windows (not currently accumulating)
        windows = v1_4State.timeSeries.filter(w => 
          getLocalDateString(w.windowStart) === todayStr &&
          w.stressScore !== null &&
          w.isComplete === true
        );
      } else {
        // For past days, load from storage (all stored windows are complete)
        const storedWindows = await StressTimeSeriesHistoryService.getWindowsForDate(selectedDate);
        windows = storedWindows.filter(w => w.stressScore !== null);
      }

      // Load sleep periods for the selected date
      const dateObj = new Date(selectedDate + 'T12:00:00'); // Noon to avoid timezone issues
      const sleepData = await HealthKitService.getSleepPeriodsForDate(dateObj);
      setSleepPeriods(sleepData);

      // Filter out windows that fall during sleep
      if (sleepData.length > 0) {
        windows = windows.filter(w => {
          const windowTime = w.windowStart;
          // Check if windowStart falls within any sleep period
          for (const sleep of sleepData) {
            const sleepStart = new Date(sleep.startDate).getTime();
            const sleepEnd = new Date(sleep.endDate).getTime();
            if (windowTime >= sleepStart && windowTime < sleepEnd) {
              return false; // Exclude this window
            }
          }
          return true; // Include this window
        });
      }

      setDayWindows(windows);
      setSelectedPoint(null); // Clear selection when date changes
    };

    loadData();
  }, [visible, selectedDate, v1_4State]);

  // Navigation helpers
  const todayStr = getTodayDateString();
  const isToday = selectedDate === todayStr;
  const canGoNext = !isToday;
  const canGoPrev = true; // Always allow going back

  const goToPrevDay = useCallback(() => {
    const currentDate = new Date(selectedDate + 'T12:00:00');
    currentDate.setDate(currentDate.getDate() - 1);
    setSelectedDate(getLocalDateString(currentDate.getTime()));
  }, [selectedDate]);

  const goToNextDay = useCallback(() => {
    if (!canGoNext) return;
    const currentDate = new Date(selectedDate + 'T12:00:00');
    currentDate.setDate(currentDate.getDate() + 1);
    const nextDate = getLocalDateString(currentDate.getTime());
    if (nextDate <= todayStr) {
      setSelectedDate(nextDate);
    }
  }, [selectedDate, canGoNext, todayStr]);

  // Format date for display
  const formatDateDisplay = (dateStr: string): string => {
    const date = new Date(dateStr + 'T12:00:00');
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (dateStr === getTodayDateString()) {
      return 'Today';
    } else if (dateStr === getLocalDateString(yesterday.getTime())) {
      return 'Yesterday';
    } else {
      return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    }
  };

  // Format time for chart labels
  const formatTimeLabel = (timestamp: number): string => {
    const date = new Date(timestamp);
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${minutes.toString().padStart(2, '0')} ${ampm}`;
  };

  // Stress band labels for Y-axis (user-specified names)
  const BAND_LABELS = ['Recovered', 'Calm', 'Engaged', 'Stressed'];
  const BAND_THRESHOLDS = [0, 25, 50, 75, 100];

  // Render intraday chart
  const renderIntradayChart = () => {
    const chartWidth = width - 64;
    const chartHeight = 200;
    const padding = { top: 24, right: 16, bottom: 40, left: 72 };
    const graphWidth = chartWidth - padding.left - padding.right;
    const graphHeight = chartHeight - padding.top - padding.bottom;

    // If no data
    if (dayWindows.length === 0) {
      const isToday = selectedDate === getTodayDateString();
      return (
        <View style={styles.emptyChartContainer}>
          <Text style={styles.emptyChartText}>
            {isToday ? 'Collecting stress readings...' : 'No stress data for this day'}
          </Text>
        </View>
      );
    }

// Calculate points (compressed X-axis - evenly spaced with internal padding)
    const horizontalPadding = 16; // Internal spacing from chart edges
    const effectiveWidth = graphWidth - 2 * horizontalPadding;
    const points = dayWindows.map((w, i) => {
      const x = padding.left + horizontalPadding + (i / Math.max(dayWindows.length - 1, 1)) * effectiveWidth;
      const y = padding.top + (1 - (w.stressScore || 0) / 100) * graphHeight;
      return { x, y, score: w.stressScore || 0, time: formatTimeLabel(w.windowStart) };
    });

    // Create path
    const pathD = points.length > 1
      ? points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
      : '';

    // X-axis labels (first, middle, last)
    const xLabels = [
      { index: 0, label: formatTimeLabel(dayWindows[0].windowStart) },
      ...(dayWindows.length > 2 ? [{ 
        index: Math.floor(dayWindows.length / 2), 
        label: formatTimeLabel(dayWindows[Math.floor(dayWindows.length / 2)].windowStart) 
      }] : []),
      ...(dayWindows.length > 1 ? [{ 
        index: dayWindows.length - 1, 
        label: formatTimeLabel(dayWindows[dayWindows.length - 1].windowStart) 
      }] : []),
    ];

    return (
      <View>
        <Pressable
          onPress={(event) => {
            if (points.length === 0) return;
            const touchX = event.nativeEvent.locationX;

            let nearestIndex = 0;
            let minDistance = Infinity;
            points.forEach((p, i) => {
              const distance = Math.abs(p.x - touchX);
              if (distance < minDistance) {
                minDistance = distance;
                nearestIndex = i;
              }
            });

            const nearest = points[nearestIndex];
            setSelectedPoint(
              selectedPoint?.index === nearestIndex
                ? null
                : { index: nearestIndex, x: nearest.x, y: nearest.y, score: nearest.score, time: nearest.time }
            );
          }}
        >
          <Svg width={chartWidth} height={chartHeight}>
            {/* Y-axis band labels */}
            {BAND_LABELS.map((label, i) => {
              const midY = padding.top + graphHeight - ((BAND_THRESHOLDS[i] + BAND_THRESHOLDS[i + 1]) / 2 / 100) * graphHeight;
              return (
                <SvgText
                  key={`y-label-${i}`}
                  x={padding.left - 8}
                  y={midY + 4}
                  fontSize={10}
                  fill={HEALTH_COLORS.text.muted}
                  textAnchor="end"
                >
                  {label}
                </SvgText>
              );
            })}

            {/* Horizontal grid lines at band boundaries */}
            {BAND_THRESHOLDS.slice(1, -1).map((threshold) => {
              const y = padding.top + (1 - threshold / 100) * graphHeight;
              return (
                <Line
                  key={`grid-${threshold}`}
                  x1={padding.left}
                  y1={y}
                  x2={padding.left + graphWidth}
                  y2={y}
                  stroke={HEALTH_COLORS.cardBorder}
                  strokeWidth={0.5}
                  strokeDasharray="4,4"
                />
              );
            })}

            {/* X-axis labels */}
            {xLabels.map((item, i) => (
              <SvgText
                key={`x-label-${i}`}
                x={points[item.index]?.x || padding.left}
                y={chartHeight - 8}
                fontSize={9}
                fill={HEALTH_COLORS.text.muted}
                textAnchor="middle"
              >
                {item.label}
              </SvgText>
            ))}

            {/* Data line */}
            {pathD && (
              <Path
                d={pathD}
                stroke="#0A84FF"
                strokeWidth={2}
                fill="none"
              />
            )}

            {/* Data points */}
            {points.map((p, i) => (
              <Circle
                key={`point-${i}`}
                cx={p.x}
                cy={p.y}
                r={selectedPoint?.index === i ? 6 : 3}
                fill="#0A84FF"
              />
            ))}

            {/* Selected point indicator */}
            {selectedPoint && (
              <>
                <Circle
                  cx={selectedPoint.x}
                  cy={selectedPoint.y}
                  r={10}
                  fill="transparent"
                  stroke="#0A84FF"
                  strokeWidth={2}
                  opacity={0.5}
                />
                <Line
                  x1={selectedPoint.x}
                  y1={padding.top}
                  x2={selectedPoint.x}
                  y2={padding.top + graphHeight}
                  stroke={HEALTH_COLORS.text.muted}
                  strokeWidth={1}
                  strokeDasharray="4,4"
                />
              </>
            )}
          </Svg>
        </Pressable>

        {/* Tooltip */}
        {selectedPoint && (
          <View style={styles.chartTooltip}>
            <Text style={styles.chartTooltipScore}>{Math.round(selectedPoint.score)}</Text>
            <Text style={styles.chartTooltipTime}>{selectedPoint.time}</Text>
          </View>
        )}
      </View>
    );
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
          <Text style={styles.title}>Stress</Text>
          <Button title="Done" variant="secondary" onPress={onClose} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Current Score Display */}
          <View style={styles.scoreSection}>
            <Text style={styles.scoreValue}>
              {currentStressScore !== null ? Math.round(currentStressScore) : '--'}
            </Text>
            {latestWindow && (
              <Text style={styles.scoreTimestamp}>
                {formatStressTime(latestWindow.windowStart)}
              </Text>
            )}
            {currentStressScore !== null && (
              <Text style={[styles.scoreStatus, { color: '#0A84FF' }]}>
                {getStressStatus(currentStressScore)}
              </Text>
            )}
            {latestWindow?.isProvisional && (
              <Text style={[styles.scoreStatus, { color: HEALTH_COLORS.warning, fontSize: 12, marginTop: 4 }]}>
                Provisional (within 2h of wake)
              </Text>
            )}
          </View>

          {/* Interpretation Block */}
          {interpretation && (
            <InterpretationBlock
              interpretation={interpretation}
              accentColor={currentStressScore !== null ? getStressColor(currentStressScore) : HEALTH_COLORS.text.secondary}
            />
          )}

          {/* Stress Throughout Day - Intraday Chart */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Stress Throughout Day</Text>
            
            {/* Day Navigation */}
            <View style={styles.dayNavigator}>
              <TouchableOpacity
                onPress={goToPrevDay}
                style={[styles.dayNavButton, !canGoPrev && styles.dayNavButtonDisabled]}
                disabled={!canGoPrev}
              >
                <Text style={[styles.dayNavButtonText, !canGoPrev && styles.dayNavButtonTextDisabled]}>
                  ← Prev
                </Text>
              </TouchableOpacity>
              
              <Text style={styles.dayNavDate}>{formatDateDisplay(selectedDate)}</Text>
              
              <TouchableOpacity
                onPress={goToNextDay}
                style={[styles.dayNavButton, !canGoNext && styles.dayNavButtonDisabled]}
                disabled={!canGoNext}
              >
                <Text style={[styles.dayNavButtonText, !canGoNext && styles.dayNavButtonTextDisabled]}>
                  Next →
                </Text>
              </TouchableOpacity>
            </View>

            {/* Intraday Chart */}
            <View style={styles.intradayChartContainer}>
              {renderIntradayChart()}
            </View>

            {/* Data summary */}
            {dayWindows.length > 0 && (
              <Text style={styles.chartSummary}>
                {dayWindows.length} readings{sleepPeriods.length > 0 ? ' (waking hours only)' : ''}
              </Text>
            )}
          </View>

          {/* Data Quality */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Data Quality</Text>
            <View style={styles.qualityContent}>
              <Text style={styles.qualityText}>
                {isRealData 
                  ? "✅ This score is based on real physiological data from your device."
                  : "⚠️ This score uses sample data as real measurements were not available."
                }
              </Text>
              {!isRealData && (
                <Text style={styles.qualityNote}>
                  To get accurate stress scores, ensure your device has permission to access heart rate, HRV, and other health metrics.
                </Text>
              )}
            </View>
          </View>

          {/* Breakdown Toggle */}
          <TouchableOpacity 
            style={styles.breakdownToggle}
            onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setShowBreakdown(!showBreakdown);
            }}
            activeOpacity={0.6}
          >
            <View style={[styles.breakdownChevron, showBreakdown && styles.breakdownChevronExpanded]} />
          </TouchableOpacity>

          {/* Collapsible Breakdown Section */}
          {showBreakdown && (
            <>
              {/* Input Data */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Input Data</Text>
                <ListSection>
                  <ListItem label="Heart Rate" value={`${heartRate} bpm`} />
              <ListItem label="HRV" value={`${formatValue(hrv)} ms`} />
              <ListItem label="Temperature" value={`${formatValue(temperature, 1)}°C`} />
              <ListItem label="Steps" value={`${steps.toLocaleString()}`} />
            </ListSection>
          </View>

          {/* Calculation Breakdown - v1.4 with interval-based and circadian awareness */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Calculation Breakdown (v1.4 - Interval-Based with Circadian Awareness)</Text>

            {latestWindow?.gatedReason && (
              <View style={styles.gatedWarning}>
                <Text style={styles.gatedText}>
                  ⚠️ Window gated: {
                    latestWindow.gatedReason === 'sleep' ? 'User is asleep' :
                    latestWindow.gatedReason === 'activity' ? 'User is active' :
                    latestWindow.gatedReason === 'cooldown' ? 'In cooldown period' :
                    latestWindow.gatedReason === 'insufficient_hrv' ? 'Insufficient HRV data' :
                    'Insufficient HR data'
                  }
                </Text>
                <Text style={styles.gatedSubtext}>
                  Stress is only calculated during RESTING state while awake.
                </Text>
              </View>
            )}

            {latestWindow && (
              <View style={styles.subsection}>
                <Text style={styles.subsectionTitle}>Current Window</Text>
                <ListSection>
                  <ListItem 
                    label="Time of Day" 
                    value={latestWindow.timeOfDayBin}
                  />
                  <ListItem 
                    label="Activity State" 
                    value={latestWindow.state}
                  />
                  <ListItem 
                    label="Status" 
                    value={latestWindow.isProvisional ? 'Provisional' : 'Final'}
                  />
                  {latestWindow.stressScore !== null && (
                    <ListItem 
                      label="Stress Score" 
                      value={`${latestWindow.stressScore}`}
                    />
                  )}
                </ListSection>
              </View>
            )}

            {/* Dual Baselines - Fast (3-day) and Slow (7-10 day) per Time-of-Day Bin */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>Dual Baselines ({calculation.timeOfDayBin} Bin)</Text>
              {v1_4State && calculation.timeOfDayBin && (
                <ListSection>
                  <ListItem 
                    label="Fast Baseline HR (3-day)" 
                    value={
                      calculation.fastBaseline_HR > 0
                        ? `${formatValue(calculation.fastBaseline_HR, 1)} bpm`
                        : 'Initializing...'
                    } 
                  />
                  <ListItem 
                    label="Fast Baseline RMSSD (3-day)" 
                    value={
                      calculation.fastBaseline_RMSSD > 0
                        ? `${formatValue(calculation.fastBaseline_RMSSD, 1)} ms`
                        : 'Initializing...'
                    } 
                  />
                  <ListItem 
                    label="Slow Baseline HR (7-10 day)" 
                    value={
                      calculation.slowBaseline_HR > 0
                        ? `${formatValue(calculation.slowBaseline_HR, 1)} bpm`
                        : 'Initializing...'
                    } 
                  />
                  <ListItem 
                    label="Slow Baseline RMSSD (7-10 day)" 
                    value={
                      calculation.slowBaseline_RMSSD > 0
                        ? `${formatValue(calculation.slowBaseline_RMSSD, 1)} ms`
                        : 'Initializing...'
                    } 
                  />
                  {v1_4State.dailyStats.validWindowCount > 0 && (
                    <ListItem 
                      label="Valid Windows Today" 
                      value={`${v1_4State.dailyStats.validWindowCount}`} 
                    />
                  )}
                </ListSection>
              )}
            </View>

            {/* Physiological Feature Transforms */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>Physiological Features</Text>
              
              {/* Heart Rate Stress (nonlinear) */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Heart Rate Stress (h)</Text>
                  <Text style={styles.calculationFormula}>
                    HR_ratio = (HR_now - HR_baseline) / HR_baseline
                  </Text>
                  <Text style={styles.calculationFormula}>
                    h = sigmoid(4 × HR_ratio)
                  </Text>
                  <Text style={styles.calculationDetail}>
                    HR_ratio: {formatValue(calculation.HR_ratio, 3)}
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.h) }
                ]}>
                  {formatValue(calculation.h, 3)}
                </Text>
              </View>

              {/* RMSSD Collapse Stress */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>RMSSD Collapse (v)</Text>
                  <Text style={styles.calculationFormula}>
                    v = max(0, -ln(RMSSD_5min / RMSSD_baseline))
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Lower RMSSD relative to baseline = higher stress
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.v) }
                ]}>
                  {formatValue(calculation.v, 3)}
                </Text>
              </View>

              {/* Temperature Stress */}
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Temperature Stress (tC)</Text>
                  <Text style={styles.calculationFormula}>
                    tC = max(0, Temp_base - Temp_now)
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Peripheral cooling = sympathetic activation
                  </Text>
                </View>
                <Text style={[
                  styles.calculationValue,
                  { color: getComponentColor(calculation.tC) }
                ]}>
                  {formatValue(calculation.tC, 3)}
                </Text>
              </View>
            </View>

            {/* Raw Physiological Stress Index */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>Raw Stress Index</Text>
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>S_raw</Text>
                  <Text style={styles.calculationFormula}>
                    S_raw = 26×v + 12×h + 3×tC
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Weighted sum: RMSSD (26) + HR (12) + Temp (3)
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  {formatValue(calculation.S_raw, 2)}
                </Text>
              </View>
            </View>

            {/* Normalization - Two-Pass */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>
                Normalization ({calculation.isProvisional ? 'Provisional' : 'Final'})
              </Text>
              
              {calculation.isProvisional ? (
                <View style={styles.calculationItem}>
                  <View style={styles.calculationLeft}>
                    <Text style={styles.calculationLabel}>Provisional Scaling</Text>
                    <Text style={styles.calculationFormula}>
                      Soft map: S_scaled = 25 + (S_raw / 70) × 50
                    </Text>
                    <Text style={styles.calculationDetail}>
                      Clamped to Restored/Relaxed (0-49) within 2h of wake
                    </Text>
                  </View>
                  <Text style={styles.calculationValue}>
                    {formatValue(calculation.S_scaled, 1)}
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>Median (p50)</Text>
                      <Text style={styles.calculationFormula}>
                        Median of daily raw values
                      </Text>
                    </View>
                    <Text style={styles.calculationValue}>
                      {formatValue(calculation.median, 2)}
                    </Text>
                  </View>

                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>IQR</Text>
                      <Text style={styles.calculationFormula}>
                        Interquartile range (p75 - p25)
                      </Text>
                    </View>
                    <Text style={styles.calculationValue}>
                      {formatValue(calculation.iqr, 2)}
                    </Text>
                  </View>

                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>Z-Score</Text>
                      <Text style={styles.calculationFormula}>
                        z = (S_raw - median) / IQR
                      </Text>
                    </View>
                    <Text style={styles.calculationValue}>
                      {formatValue(calculation.z, 3)}
                    </Text>
                  </View>

                  <View style={styles.calculationItem}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>Logistic Transform (L)</Text>
                      <Text style={styles.calculationFormula}>
                        L = 1 / (1 + e^(-1.4 × z))
                      </Text>
                    </View>
                    <Text style={styles.calculationValue}>
                      {formatValue(calculation.L, 3)}
                    </Text>
                  </View>

                  <View style={[styles.calculationItem, styles.totalItem]}>
                    <View style={styles.calculationLeft}>
                      <Text style={styles.calculationLabel}>S_scaled</Text>
                      <Text style={styles.calculationFormula}>
                        S_scaled = 100 × L
                      </Text>
                    </View>
                    <Text style={styles.calculationValue}>
                      {formatValue(calculation.S_scaled, 1)}
                    </Text>
                  </View>
                </>
              )}
            </View>

            {/* Asymmetric Smoothing */}
            <View style={styles.subsection}>
              <Text style={styles.subsectionTitle}>Asymmetric Smoothing</Text>
              <View style={styles.calculationItem}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.calculationLabel}>Smoothing</Text>
                  <Text style={styles.calculationFormula}>
                    If S_scaled {'>'} prevScore: α = 0.10 (slow rise)
                  </Text>
                  <Text style={styles.calculationFormula}>
                    If S_scaled {'<'} prevScore: α = 0.20 (fast recovery)
                  </Text>
                  <Text style={styles.calculationDetail}>
                    Stress rises slowly, recovers faster. Applied only to valid windows.
                  </Text>
                </View>
                <Text style={styles.calculationValue}>
                  α = {calculation.S_scaled > (v1_4State?.prevScore || 0) ? '0.10' : '0.20'}
                </Text>
              </View>
            </View>

            {/* Final Score */}
            {latestWindow?.stressScore !== null && (
              <View style={[styles.calculationItem, styles.finalItem]}>
                <View style={styles.calculationLeft}>
                  <Text style={styles.finalLabel}>Final Stress Score (S_smoothed)</Text>
                  <Text style={styles.finalFormula}>
                    Asymmetrically smoothed, clamped to [0, 100]
                    {calculation.isProvisional && ' (Provisional - will be recomputed)'}
                  </Text>
                </View>
                <Text style={[
                  styles.finalValue,
                  { color: getStressColor(calculation.S_smoothed) }
                ]}>
                  {Math.round(calculation.S_smoothed)}
                </Text>
              </View>
            )}
          </View>

          {/* Methodology - v1.4 */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Methodology (v1.4 - Interval-Based with Circadian Awareness)</Text>
            <View style={styles.methodologyContent}>
              <Text style={styles.methodologyText}>
                v1.4 produces stress scores in 15-minute intervals with explicit null windows and circadian awareness:
              </Text>
              <View style={styles.methodologyList}>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>15-minute intervals:</Text> Stress computed in non-overlapping 15-minute windows
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>No forward-filling:</Text> Windows without valid data are explicitly null (no gaps filled)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Activity state machine:</Text> RESTING → ACTIVE (motion ≥0.20) → COOLDOWN (20min) → RESTING
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Time-of-day bins:</Text> MORNING, MIDDAY, AFTERNOON, EVENING, NIGHT - each with independent baselines
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Dual baselines:</Text> Fast (3-day) + Slow (7-10 day) per time-of-day bin, combined with circadian weighting
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Wake-up guardrail:</Text> 120-minute post-wake period uses provisional scoring (clamped to Restored/Relaxed)
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Two-pass normalization:</Text> Provisional (soft map 25-75) → Final (percentile-based) after 5+ valid windows
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>RESTING-only:</Text> Stress and baselines update only during RESTING state
                </Text>
                <Text style={styles.methodologyItem}>
                  • <Text style={styles.methodologyBold}>Asymmetric smoothing:</Text> Stress rises slowly (α=0.10), recovers faster (α=0.20), applied only to valid windows
                </Text>
              </View>
              <Text style={styles.methodologyNote}>
                The score respects circadian rhythms through time-of-day bins and dual baselines. Windows during activity, sleep, or cooldown are explicitly null, ensuring stress ≠ activity. Provisional scores within 2 hours of waking prevent CAR misclassification.
              </Text>
            </View>
          </View>
            </>
          )}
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
    paddingHorizontal: 16,
  },
  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  scoreValue: {
    fontSize: 48,
    fontWeight: '600', // Semibold per Majestic Design System
    color: HEALTH_COLORS.text.primary,
  },
  scoreTimestamp: {
    fontSize: 12,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.5)',
    marginTop: 4,
    marginBottom: 8,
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
  subsection: {
    marginBottom: 24,
  },
  subsectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 12,
    marginTop: 8,
  },
  gatedWarning: {
    backgroundColor: HEALTH_COLORS.warning + '20',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: HEALTH_COLORS.warning,
  },
  gatedText: {
    fontSize: 14,
    fontWeight: '600',
    color: HEALTH_COLORS.text.primary,
    marginBottom: 4,
  },
  gatedSubtext: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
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
  calculationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: HEALTH_COLORS.cardBorder,
  },
  totalItem: {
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
  // Day Navigator styles
  dayNavigator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  dayNavButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: HEALTH_COLORS.cardBackground,
  },
  dayNavButtonDisabled: {
    opacity: 0.4,
  },
  dayNavButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0A84FF',
  },
  dayNavButtonTextDisabled: {
    color: HEALTH_COLORS.text.muted,
  },
  dayNavDate: {
    fontSize: 16,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
  },
  // Intraday Chart styles
  intradayChartContainer: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 12,
    padding: 12,
  },
  emptyChartContainer: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyChartIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  emptyChartText: {
    fontSize: 14,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  chartTooltip: {
    position: 'absolute',
    top: 8,
    right: 16,
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.cardBorder,
  },
  chartTooltipScore: {
    fontSize: 18,
    fontWeight: '700',
    color: HEALTH_COLORS.text.primary,
    textAlign: 'center',
  },
  chartTooltipTime: {
    fontSize: 12,
    color: HEALTH_COLORS.text.secondary,
    textAlign: 'center',
  },
  chartSummary: {
    fontSize: 12,
    color: HEALTH_COLORS.text.muted,
    textAlign: 'center',
    marginTop: 8,
  },
  breakdownToggle: {
    alignSelf: 'center',
    paddingVertical: 16,
    paddingHorizontal: 44,
  },
  breakdownChevron: {
    width: 6,
    height: 6,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#2C2C2E',
    transform: [{ rotate: '-45deg' }],
  },
  breakdownChevronExpanded: {
    transform: [{ rotate: '45deg' }],
  },
});

export default StressScoreDetailsScreenV1_4;

