# SleepScoreDetailsScreen Refactoring Suggestions

## 1. **Extract Sub-Components to Separate Files**

### Create these new files:
- `components/sleep/SleepStagesTimeline.tsx` - Timeline visualization
- `components/sleep/BloodOxygenTimeline.tsx` - SpO2 chart
- `components/sleep/SleepStageBreakdown.tsx` - Stage list
- `components/sleep/SleepScoreHistoryChart.tsx` - History chart
- `components/sleep/SleepCalculationBreakdown.tsx` - Calculation details
- `components/sleep/SleepDataQualitySection.tsx` - Data quality section

## 2. **Extract Utility Functions**

### Create `utils/sleepDisplayUtils.ts`:
```typescript
// Consolidate all formatTime functions
export const formatTime = (minutes: number): string => { ... }
export const formatTimeShort = (minutes: number): string => { ... }
export const formatTimeForDisplay = (time: string): string => { ... }
export const formatSleepDate = (dateString?: string | null): string | null => { ... }
export const formatValue = (value: number, decimals: number = 1): string => { ... }
```

### Create `utils/sleepScoringUtils.ts`:
```typescript
// Move all scoring helper functions
export const gaussianScore = (value: number, target: number, sigma: number): number => { ... }
export const awakeningScore = (count: number): number => { ... }
export const totalSleepScore = (totalMinutes: number): number => { ... }
// etc.
```

## 3. **Extract Constants**

### Create `constants/sleepConstants.ts`:
```typescript
export const SLEEP_SCORE_THRESHOLDS = {
  EXCELLENT: 80,
  GOOD: 60,
  FAIR: 40,
} as const;

export const SLEEP_COLORS = {
  EXCELLENT: '#00FF88',
  GOOD: '#00D4FF',
  FAIR: '#FFB800',
  POOR: '#FF3B30',
} as const;

export const STAGE_COLORS = {
  AWAKE: '#FFFFFF',
  REM: '#7DD3FC',
  LIGHT: '#3B82F6',
  DEEP: '#1E40AF',
} as const;

export const CHART_CONFIG = {
  WIDTH_OFFSET: 110,
  HEIGHT: 120,
  BAR_HEIGHT: 40,
  ROW_SPACING: 30,
} as const;
```

## 4. **Fix Type Safety Issues**

### Replace `as any` casts:
```typescript
// Instead of:
(sleepScoreComponents as any).duration

// Use proper type guards or extend interface:
interface ExtendedSleepScoreComponents extends SleepScoreComponents {
  duration?: number;
  efficiency?: number;
  restfulness?: number;
  stageBalance?: number;
  modifiers?: number;
}
```

## 5. **Extract Custom Hooks**

### Create `hooks/useSleepChartData.ts`:
```typescript
export const useSleepChartData = (
  sleepStartDate: string | null,
  sleepEndDate: string | null,
  visible: boolean
) => {
  const [hrSamples, setHrSamples] = useState<Array<{timestamp: number; value: number}>>([]);
  const [spo2Samples, setSpo2Samples] = useState<Array<{timestamp: number; value: number}>>([]);
  const [chartsLoading, setChartsLoading] = useState(false);
  const [sleepRhrMin, setSleepRhrMin] = useState<number | null>(null);
  const [sleepSdnn, setSleepSdnn] = useState<number | null>(null);
  
  // Move all chart data fetching logic here
  
  return { hrSamples, spo2Samples, chartsLoading, sleepRhrMin, sleepSdnn };
};
```

### Create `hooks/useSleepScoreHistory.ts`:
```typescript
export const useSleepScoreHistory = (visible: boolean) => {
  const [sleepHistory, setSleepHistory] = useState<SleepScoreHistoryEntry[]>([]);
  const [chartRange, setChartRange] = useState<ChartRange>('all');
  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null);
  
  // Move all history logic here
  
  return { sleepHistory, chartRange, setChartRange, selectedPoint, setSelectedPoint, ... };
};
```

## 6. **Simplify useMemo Dependencies**

### Group related calculations:
```typescript
// Instead of many separate useMemos, create one comprehensive hook:
const useSleepCalculations = (sleepDetailData, sleepRhrMin, sleepSdnn, stabilityData) => {
  return useMemo(() => {
    const stageData = { ... };
    const percentages = { ... };
    const barFills = { ... };
    const sessionInfo = { ... };
    
    return { stageData, percentages, barFills, sessionInfo };
  }, [sleepDetailData, sleepRhrMin, sleepSdnn, stabilityData]);
};
```

## 7. **Extract StyleSheet**

### Create `styles/sleepScoreDetailsStyles.ts`:
```typescript
import { StyleSheet } from 'react-native';
import { HEALTH_COLORS } from '../constants/healthConstants';

export const sleepDetailsStyles = StyleSheet.create({
  // Move all styles here
});
```

## 8. **Improve Component Structure**

### Main component should be:
```typescript
const SleepScoreDetailsScreen: React.FC<SleepScoreDetailsScreenProps> = ({
  sleepScoreComponents,
  visible,
  onClose,
  sleepMetrics = null,
  stabilityData = null,
}) => {
  // 1. Hooks (custom hooks first)
  const chartData = useSleepChartData(...);
  const history = useSleepScoreHistory(visible);
  const calculations = useSleepCalculations(...);
  const sourceInfo = useSourceInfo(sleepMetrics);
  
  // 2. Effects
  useEffect(() => { ... }, []);
  
  // 3. Render helpers
  const renderSection = () => { ... };
  
  // 4. Main render
  return <Modal>...</Modal>;
};
```

## 9. **Create Type Definitions File**

### Create `types/sleepDetails.ts`:
```typescript
export interface SleepDetailData { ... }
export interface SleepStageData { ... }
export interface SleepBarFills { ... }
export type ChartRange = '30d' | '90d' | '180d' | '1y' | 'all';
export interface SelectedPoint { ... }
```

## 10. **Reduce Magic Numbers**

### Replace hard-coded values:
```typescript
// Instead of:
if (score >= 80) return 'Excellent';

// Use:
if (score >= SLEEP_SCORE_THRESHOLDS.EXCELLENT) return 'Excellent';
```

## 11. **Simplify Conditional Rendering**

### Extract complex conditionals:
```typescript
// Instead of nested ternaries in JSX:
{sourceInfo.hasHealthKitEntries ? (
  <>
    {sourceInfo.detectionMessage && ( ... )}
    ...
  </>
) : ( ... )}

// Create helper component:
<DataQualitySection sourceInfo={sourceInfo} />
```

## 12. **Consolidate Duplicate Logic**

### Multiple formatTime functions:
- Line 712: `formatTime`
- Line 718: `formatTimeShort` (identical to formatTime)
- Line 192: `formatTimeForDisplay`
- Line 1930: `formatTime` (in SleepStageBreakdown)

**Solution**: Create one utility file with all formatting functions.

## Priority Order:
1. **High Priority**: Extract sub-components (reduces file size by ~60%)
2. **High Priority**: Fix type safety (remove `as any`)
3. **Medium Priority**: Extract custom hooks
4. **Medium Priority**: Extract utility functions
5. **Low Priority**: Extract styles and constants

