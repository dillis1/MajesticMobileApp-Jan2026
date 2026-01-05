/**
 * Constants for Sleep Score calculations and display
 */

// ============================================================================
// Sleep Score Thresholds
// ============================================================================

export const SLEEP_SCORE_THRESHOLDS = {
  EXCELLENT: 80,
  GOOD: 60,
  FAIR: 40,
} as const;

export const COMPONENT_SCORE_THRESHOLDS = {
  HIGH: 75,
  MEDIUM: 50,
  LOW: 25,
} as const;

// ============================================================================
// Sleep Score Colors
// ============================================================================

export const SLEEP_SCORE_COLORS = {
  EXCELLENT: '#00FF88',
  GOOD: '#00D4FF',
  FAIR: '#FFB800',
  POOR: '#FF3B30',
  PRIMARY: '#0A84FF',
  LIGHT_BLUE: '#60A5FA',
  SUCCESS: '#34d399',
  SUCCESS_TEXT: '#0f172a',
  WHITE: '#FFFFFF',
  GRAY: '#666666',
  DARK_GRAY: '#333',
} as const;

// ============================================================================
// Sleep Stage Colors
// ============================================================================

export const SLEEP_STAGE_COLORS = {
  AWAKE: '#FFFFFF',
  REM: '#7DD3FC',
  LIGHT: '#3B82F6',
  DEEP: '#1E40AF',
} as const;

// ============================================================================
// Sleep Duration Constants
// ============================================================================

export const SLEEP_DURATION = {
  TARGET_HOURS: 7.75,
  TARGET_MINUTES: 465, // 7h 45m
  MIN_HOURS: 7.0,
  MAX_HOURS: 8.5,
  MINUTES_PER_HOUR: 60,
  HOURS_PER_DAY: 24,
  NOON_HOUR: 12,
} as const;

// ============================================================================
// Sleep Duration Scoring Thresholds
// ============================================================================

export const DURATION_DEVIATION_THRESHOLDS = {
  EXCELLENT_HOURS: 0.5,  // ±30 minutes
  GOOD_HOURS: 1.0,       // ±1 hour
  FAIR_HOURS: 1.5,       // ±1.5 hours
  POOR_HOURS: 2.0,       // ±2 hours
} as const;

export const DURATION_SCORES = {
  EXCELLENT: 100,
  GOOD: 85,
  FAIR: 70,
  POOR: 50,
  VERY_POOR: 25,
} as const;

// ============================================================================
// Bedtime Deviation Thresholds
// ============================================================================

export const BEDTIME_DEVIATION_THRESHOLDS = {
  EXCELLENT_MINUTES: 30,
  GOOD_MINUTES: 60,
  FAIR_MINUTES: 120,
} as const;

export const BEDTIME_SCORES = {
  EXCELLENT: 100,
  GOOD: 75,
  FAIR: 50,
  POOR: 25,
} as const;

// ============================================================================
// RHR Improvement Thresholds
// ============================================================================

export const RHR_IMPROVEMENT_THRESHOLDS = {
  EXCELLENT: 5,
  GOOD: 2,
  NEUTRAL: 0,
  POOR: -2,
  VERY_POOR: -5,
} as const;

export const RHR_SCORES = {
  EXCELLENT: 100,
  GOOD: 90,
  NEUTRAL: 75,
  POOR: 60,
  VERY_POOR: 40,
  WORST: 20,
} as const;

// ============================================================================
// HRV (SDNN) Improvement Thresholds
// ============================================================================

export const HRV_IMPROVEMENT_THRESHOLDS = {
  EXCELLENT: 10,
  GOOD: 5,
  NEUTRAL: 0,
  POOR: -5,
  VERY_POOR: -10,
} as const;

export const HRV_SCORES = {
  EXCELLENT: 100,
  GOOD: 90,
  NEUTRAL: 75,
  POOR: 60,
  VERY_POOR: 40,
  WORST: 20,
} as const;

// ============================================================================
// Awakening Score Thresholds
// ============================================================================

export const AWAKENING_THRESHOLDS = {
  PERFECT: 0,
  EXCELLENT: 2,
  GOOD: 4,
  FAIR: 6,
  POOR: 7,
} as const;

export const AWAKENING_SCORES = {
  PERFECT: 100,
  EXCELLENT: 70,
  GOOD: 40,
  FAIR: 20,
  POOR: 10,
} as const;

// ============================================================================
// Sleep Stage Percentage Targets
// ============================================================================

export const STAGE_PERCENTAGE_TARGETS = {
  CORE: 60,
  CORE_SIGMA: 10,
  DEEP: 17.5,
  DEEP_SIGMA: 3,
  REM: 22.5,
  REM_SIGMA: 5,
} as const;

// ============================================================================
// Sleep Score Component Weights
// ============================================================================

export const SLEEP_SCORE_WEIGHTS = {
  DURATION: 0.375,
  EFFICIENCY: 0.15,
  RESTFULNESS: 0.125,
  STAGE_BALANCE: 0.10,
  TIMING: 0.175,
  RESTORATION: 0.20,
  MODIFIERS_MAX: 0.05,
} as const;

// ============================================================================
// Chart Dimensions and Layout
// ============================================================================

export const CHART_DIMENSIONS = {
  WIDTH_OFFSET: 110,
  STAGES_HEIGHT: 120,
  STAGES_BAR_HEIGHT: 40,
  BLOOD_OXYGEN_HEIGHT: 90,
  BLOOD_OXYGEN_TOP_PADDING: 10,
  BLOOD_OXYGEN_BOTTOM_PADDING: 20,
  HISTORY_CHART_WIDTH_OFFSET: 64,
  HISTORY_CHART_HEIGHT: 180,
  HISTORY_PADDING_TOP: 24,
  HISTORY_PADDING_RIGHT: 16,
  HISTORY_PADDING_BOTTOM: 40,
  HISTORY_PADDING_LEFT: 40,
  ROW_SPACING: 30,
  Y_OFFSET: 10,
  BAR_RENDER_HEIGHT: 20,
} as const;

// ============================================================================
// Chart Data Ranges
// ============================================================================

export const CHART_DATA_RANGES = {
  MIN_VALUE: 0,
  MAX_VALUE: 100,
  SPO2_MIN: 0.90,
  SPO2_MAX: 1.0,
  MONTHLY_AGGREGATION_THRESHOLD: 180,
} as const;

// ============================================================================
// History Chart Configuration
// ============================================================================

export const HISTORY_CHART_CONFIG = {
  MIN_DATA_POINTS: 2,
  POINT_RADIUS_NORMAL: 3,
  POINT_RADIUS_SELECTED: 5,
  SELECTED_RING_RADIUS: 8,
  SELECTED_RING_OPACITY: 0.5,
  LINE_STROKE_WIDTH: 2,
  GRID_LINE_OPACITY: 0.3,
} as const;

// ============================================================================
// Time Formatting Constants
// ============================================================================

export const TIME_FORMAT = {
  NOON_HOUR: 12,
  HOURS_PER_DAY: 24,
  MINUTES_PER_HOUR: 60,
} as const;

// ============================================================================
// Data Fetching Constants
// ============================================================================

export const DATA_FETCH_DAYS = {
  HEART_RATE: 7,
  HRV: 2, // 2 days to handle cross-midnight sleep sessions
  OXYGEN_SATURATION: 7,
} as const;

// ============================================================================
// SpO2 Display Constants
// ============================================================================

export const SPO2_DISPLAY = {
  LABEL_100: '100%',
  LABEL_95: '95%',
  LABEL_90: '90%',
  POINT_RADIUS: 4,
} as const;

// ============================================================================
// Movement Chart Constants
// ============================================================================

export const MOVEMENT_CHART = {
  HEIGHT: 60,
  BAR_WIDTH: 4,
  BAR_OFFSET: 2,
  MIN_BAR_HEIGHT: 2,
  OPACITY: 0.7,
} as const;

