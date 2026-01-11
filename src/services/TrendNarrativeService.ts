/**
 * Trend Narrative Service
 * 
 * Provides weekly (7-day) and monthly (30-day) trend comparisons for Sleep and Readiness.
 * When eligible, these narratives replace the daily interpretation in the UI.
 * 
 * Eligibility:
 * - Weekly (7-day): Every Sunday
 * - Monthly (30-day): 1st of calendar month (takes priority over 7-day)
 * 
 * Data requirements:
 * - Weekly: At least 5 of 7 days in each period
 * - Monthly: At least 21 of 30 days in each period
 */

import { SignalScoreHistory } from '../types/signalHistory';
import { TrendNarrative } from '../types/signalInterpretation';

// ============================================================================
// Types (local to this service)
// ============================================================================

type TrendSignalId = 'sleep' | 'readiness';

interface TrendVariant {
  body: string;
  guidance: string;
}

interface TrendTemplate {
  headline: string;
  variants: TrendVariant[];
}

type TrendTemplates = Record<
  TrendSignalId,
  Record<'7day' | '30day', Record<'improving' | 'declining', TrendTemplate>>
>;

// ============================================================================
// Constants
// ============================================================================

const STABLE_THRESHOLD_PERCENT = 3;
const STABLE_THRESHOLD_POINTS = 3;
const MIN_WEEKLY_DAYS = 5;
const MIN_MONTHLY_DAYS = 21;

// ============================================================================
// Templates
// ============================================================================

const TREND_TEMPLATES: TrendTemplates = {
  sleep: {
    '7day': {
      improving: {
        headline: 'Your sleep is improving this week',
        variants: [
          { body: 'Your average Sleep Score this week was {thisAvg}, up from {prevAvg} last week.', guidance: "What you're doing appears to be supporting better sleep—keep paying attention to what's working." },
          { body: 'This week, your Sleep Score averaged {thisAvg}, an increase from {prevAvg} the week before.', guidance: 'Your recent sleep patterns seem to be helping—staying consistent may support this trend.' },
          { body: 'Your weekly Sleep Score reached {thisAvg}, higher than last week\'s {prevAvg}.', guidance: 'The way you\'ve been supporting sleep lately appears to be effective—keep noticing what helps.' },
          { body: 'Over the past week, your Sleep Score improved to an average of {thisAvg}, up from {prevAvg}.', guidance: 'Your sleep signals are responding well—continuing your current rhythm may help maintain this.' },
          { body: 'Your Sleep Score averaged {thisAvg} this week, compared with {prevAvg} last week.', guidance: 'Something in your recent approach to sleep seems to be working—keep following what feels sustainable.' },
        ],
      },
      declining: {
        headline: 'Sleep needs more attention this week',
        variants: [
          { body: 'Your average Sleep Score this week was {thisAvg}, down slightly from {prevAvg} last week.', guidance: 'Giving sleep a little more priority this week may help restore balance.' },
          { body: 'This week, your average Sleep Score came in at {thisAvg}, compared with {prevAvg} last week.', guidance: 'A bit more focus on sleep over the next few days could help things steady.' },
          { body: 'Your weekly Sleep Score averaged {thisAvg}, a dip from {prevAvg} the week before.', guidance: 'Making space for sleep this week may help support better rest.' },
          { body: 'Your Sleep Score averaged {thisAvg} this week, slightly lower than last week\'s {prevAvg}.', guidance: 'Paying extra attention to sleep right now could help improve how you feel.' },
          { body: 'Over the past week, your Sleep Score averaged {thisAvg}, down from {prevAvg} previously.', guidance: 'Supporting sleep a bit more this week may help things trend back up.' },
        ],
      },
    },
    '30day': {
      improving: {
        headline: 'A strong month for sleep',
        variants: [
          { body: 'Your 30-day average Sleep Score was {thisAvg}, up from {prevAvg} the previous month.', guidance: 'The habits you\'ve been building appear to be supporting sleep over time.' },
          { body: 'Over the past month, your Sleep Score averaged {thisAvg}, higher than {prevAvg} before.', guidance: 'Your longer-term sleep patterns seem to be moving in a positive direction.' },
          { body: 'Your monthly Sleep Score average reached {thisAvg}, an improvement from {prevAvg}.', guidance: 'Consistency appears to be paying off—maintaining what works can support this trend.' },
          { body: 'Across the last 30 days, your Sleep Score averaged {thisAvg}, up from {prevAvg} last month.', guidance: 'Your approach to sleep seems to be adding up over time—keep supporting it in small ways.' },
          { body: 'Your 30-day Sleep Score average came in at {thisAvg}, higher than the previous month\'s {prevAvg}.', guidance: 'The progress you\'ve made with sleep looks steady—continuing what feels manageable may help sustain it.' },
        ],
      },
      declining: {
        headline: 'Sleep has shifted this month',
        variants: [
          { body: 'Your 30-day average Sleep Score was {thisAvg}, down from {prevAvg} the previous month.', guidance: 'Small shifts that support sleep can make a meaningful difference over time.' },
          { body: 'Over the past month, your Sleep Score averaged {thisAvg}, lower than {prevAvg} before.', guidance: 'Gradual changes that favor sleep may help improve things over the long run.' },
          { body: 'Your monthly Sleep Score average came in at {thisAvg}, down from {prevAvg} previously.', guidance: 'Supporting sleep a bit more consistently can add up over time.' },
          { body: 'Across the last 30 days, your Sleep Score averaged {thisAvg}, compared with {prevAvg} last month.', guidance: 'Even modest adjustments that favor sleep can help change the overall trend.' },
          { body: 'Your 30-day Sleep Score average was {thisAvg}, a dip from {prevAvg} the month before.', guidance: 'Giving sleep steady attention can help influence longer-term patterns.' },
        ],
      },
    },
  },
  readiness: {
    '7day': {
      improving: {
        headline: 'Your readiness is improving this week',
        variants: [
          { body: 'Your average Readiness this week was {thisAvg}, up from {prevAvg} last week.', guidance: "What you're doing appears to be supporting recovery—keep paying attention to what feels right." },
          { body: 'This week\'s Readiness average reached {thisAvg}, an increase from {prevAvg} the week before.', guidance: 'Your current approach seems to be working well for recovery—stay tuned in to your body.' },
          { body: 'Your Readiness averaged {thisAvg} this week, higher than last week\'s {prevAvg}.', guidance: 'The way you\'re moving through your days appears to support recovery—keep listening to your body.' },
          { body: 'Over the past week, your Readiness improved to an average of {thisAvg}, up from {prevAvg}.', guidance: 'Your recovery signals are responding well—continue noticing what\'s working for you.' },
          { body: 'Your weekly Readiness average rose to {thisAvg}, compared with {prevAvg} last week.', guidance: 'Something in your current rhythm is supporting recovery—keep following what feels sustainable.' },
        ],
      },
      declining: {
        headline: 'Recovery may need more focus this week',
        variants: [
          { body: 'Your average Readiness this week was {thisAvg}, down from {prevAvg} last week.', guidance: 'It may help to give recovery a little more space over the coming days.' },
          { body: 'This week, your Readiness averaged {thisAvg}, slightly lower than {prevAvg} previously.', guidance: 'Allowing more room for recovery right now could help things stabilize.' },
          { body: 'Your weekly Readiness came in at {thisAvg}, a drop from {prevAvg} last week.', guidance: 'Creating space for recovery this week may help you feel more refreshed.' },
          { body: 'Over the past week, your Readiness average was {thisAvg}, below {prevAvg} the week before.', guidance: 'Giving recovery a bit more attention over the next few days could be supportive.' },
          { body: 'Your Readiness averaged {thisAvg} this week, compared with {prevAvg} last week.', guidance: 'Letting recovery take a slightly bigger role this week may help restore balance.' },
        ],
      },
    },
    '30day': {
      improving: {
        headline: 'A strong month for recovery',
        variants: [
          { body: 'Your 30-day average Readiness was {thisAvg}, up from {prevAvg} the previous month.', guidance: 'Your balance between activity and recovery appears to be working well over time.' },
          { body: 'Over the last month, your Readiness averaged {thisAvg}, higher than {prevAvg} before.', guidance: 'Your longer-term recovery patterns seem to be supporting how you feel.' },
          { body: 'Your monthly Readiness average reached {thisAvg}, an improvement from {prevAvg}.', guidance: 'The way you\'ve been managing recovery appears to be paying off.' },
          { body: 'Across the past 30 days, your Readiness averaged {thisAvg}, up from {prevAvg} last month.', guidance: 'Your recovery signals suggest a steady, sustainable rhythm—keep noticing what supports it.' },
          { body: 'Your 30-day Readiness average came in at {thisAvg}, higher than the previous month\'s {prevAvg}.', guidance: 'Your approach to recovery seems to be adding up over time—continuing what feels right may help maintain it.' },
        ],
      },
      declining: {
        headline: 'Recovery has been under more strain this month',
        variants: [
          { body: 'Your 30-day average Readiness was {thisAvg}, down from {prevAvg} the previous month.', guidance: 'Giving recovery a bit more attention now can help set up a stronger month ahead.' },
          { body: 'Over the last month, your Readiness averaged {thisAvg}, below {prevAvg} before.', guidance: 'Focusing gently on recovery may help improve how you feel over time.' },
          { body: 'Your monthly Readiness average came in at {thisAvg}, down from {prevAvg} previously.', guidance: 'Supporting recovery more consistently can help shift longer-term trends.' },
          { body: 'Across the past 30 days, your Readiness averaged {thisAvg}, compared with {prevAvg} last month.', guidance: 'Making room for recovery this month may help things move in a better direction.' },
          { body: 'Your 30-day Readiness average was {thisAvg}, a decline from {prevAvg} the month before.', guidance: 'Paying closer attention to recovery needs now can support better momentum ahead.' },
        ],
      },
    },
  },
};

// ============================================================================
// Main Entry Point
// ============================================================================

/**
 * Get trend narrative for a signal if eligible today.
 * Returns null if not eligible (wrong day, not enough data, or stable trend).
 * 
 * @param signalId - The signal to get trend for (only 'sleep' and 'readiness' supported)
 * @param history - The signal's score history
 * @returns TrendNarrative if eligible, null otherwise
 */
export function getTrendNarrative(
  signalId: string,
  history: SignalScoreHistory
): TrendNarrative | null {
  // Only sleep and readiness have trend narratives
  if (signalId !== 'sleep' && signalId !== 'readiness') return null;
  const trendSignalId = signalId as TrendSignalId;
  
  const today = new Date();
  const isFirstOfMonth = today.getDate() === 1;
  const isSunday = today.getDay() === 0;
  
  // 30-day takes priority (shown on 1st of month)
  if (isFirstOfMonth && history.entries.length >= 60) {
    const trend = calculate30DayTrend(trendSignalId, history);
    if (trend) return trend;
  }
  
  // 7-day fallback (shown on Sundays)
  if (isSunday && history.entries.length >= 14) {
    const trend = calculate7DayTrend(trendSignalId, history);
    if (trend) return trend;
  }
  
  return null;
}

// ============================================================================
// Trend Calculations
// ============================================================================

/**
 * Calculate 7-day trend using date-based filtering.
 * Compares this week (today - 6 days to today) vs previous week (today - 13 to today - 7).
 */
function calculate7DayTrend(
  signalId: TrendSignalId,
  history: SignalScoreHistory
): TrendNarrative | null {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  // This week: today minus 6 days through today (7 days)
  const thisWeekStart = new Date(today);
  thisWeekStart.setDate(today.getDate() - 6);
  
  // Previous week: 14 days ago through 8 days ago (7 days)
  const prevWeekStart = new Date(today);
  prevWeekStart.setDate(today.getDate() - 13);
  const prevWeekEnd = new Date(today);
  prevWeekEnd.setDate(today.getDate() - 7);
  
  const thisWeek = history.entries.filter(e => {
    const d = new Date(e.date);
    return d >= thisWeekStart && d <= today;
  });
  const prevWeek = history.entries.filter(e => {
    const d = new Date(e.date);
    return d >= prevWeekStart && d <= prevWeekEnd;
  });
  
  // Require at least 5 days in EACH period
  if (thisWeek.length < MIN_WEEKLY_DAYS || prevWeek.length < MIN_WEEKLY_DAYS) {
    return null;
  }
  
  const thisAvg = average(thisWeek);
  const prevAvg = average(prevWeek);
  
  if (isStable(thisAvg, prevAvg)) return null;
  
  return buildTrendNarrative(signalId, '7day', thisAvg, prevAvg);
}

/**
 * Calculate 30-day trend using date-based filtering.
 * Compares this month (today - 29 days to today) vs previous month (today - 59 to today - 30).
 */
function calculate30DayTrend(
  signalId: TrendSignalId,
  history: SignalScoreHistory
): TrendNarrative | null {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  // This month: today minus 29 days through today (30 days)
  const thisMonthStart = new Date(today);
  thisMonthStart.setDate(today.getDate() - 29);
  
  // Previous month: 60 days ago through 31 days ago (30 days)
  const prevMonthStart = new Date(today);
  prevMonthStart.setDate(today.getDate() - 59);
  const prevMonthEnd = new Date(today);
  prevMonthEnd.setDate(today.getDate() - 30);
  
  const thisMonth = history.entries.filter(e => {
    const d = new Date(e.date);
    return d >= thisMonthStart && d <= today;
  });
  const prevMonth = history.entries.filter(e => {
    const d = new Date(e.date);
    return d >= prevMonthStart && d <= prevMonthEnd;
  });
  
  // Require at least 21 days in EACH period
  if (thisMonth.length < MIN_MONTHLY_DAYS || prevMonth.length < MIN_MONTHLY_DAYS) {
    return null;
  }
  
  const thisAvg = average(thisMonth);
  const prevAvg = average(prevMonth);
  
  if (isStable(thisAvg, prevAvg)) return null;
  
  return buildTrendNarrative(signalId, '30day', thisAvg, prevAvg);
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Check if trend is stable (change < 3% AND < 3 points).
 * Stable trends are not shown to users.
 */
function isStable(thisAvg: number, prevAvg: number): boolean {
  const changePoints = Math.abs(thisAvg - prevAvg);
  const changePercent = prevAvg > 0 ? (changePoints / prevAvg) * 100 : 0;
  return changePercent < STABLE_THRESHOLD_PERCENT && changePoints < STABLE_THRESHOLD_POINTS;
}

/**
 * Calculate average score from entries.
 */
function average(entries: { score: number }[]): number {
  if (entries.length === 0) return 0;
  return entries.reduce((sum, e) => sum + e.score, 0) / entries.length;
}

/**
 * Deterministically select a variant based on week number (for 7-day) or month (for 30-day).
 * This ensures the same variant is shown throughout the eligibility period.
 */
function selectVariant(trendType: '7day' | '30day', date: Date): number {
  const seed = trendType === '7day' ? getWeekNumber(date) : date.getMonth();
  return seed % 5;
}

/**
 * Get week number of the year (1-52).
 */
function getWeekNumber(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 1);
  const diff = date.getTime() - start.getTime();
  return Math.ceil((diff / 86400000 + start.getDay() + 1) / 7);
}

/**
 * Build the final TrendNarrative object with interpolated text.
 */
function buildTrendNarrative(
  signalId: TrendSignalId,
  trendType: '7day' | '30day',
  thisAvg: number,
  prevAvg: number
): TrendNarrative {
  const direction: 'improving' | 'declining' = thisAvg > prevAvg ? 'improving' : 'declining';
  const changePoints = Math.abs(thisAvg - prevAvg);
  const changePercent = prevAvg > 0 ? (changePoints / prevAvg) * 100 : 0;
  
  const template = TREND_TEMPLATES[signalId][trendType][direction];
  const variantIndex = selectVariant(trendType, new Date());
  const variant = template.variants[variantIndex];
  
  // Interpolate placeholders in body text
  const body = variant.body
    .replace('{thisAvg}', String(Math.round(thisAvg)))
    .replace('{prevAvg}', String(Math.round(prevAvg)));
  
  return {
    type: trendType,
    direction,
    thisAvg: Math.round(thisAvg),
    prevAvg: Math.round(prevAvg),
    changePercent: Math.round(changePercent * 10) / 10,
    changePoints: Math.round(changePoints),
    headline: template.headline,
    body,
    guidance: variant.guidance,
  };
}
