import React from 'react';
import Svg, { Polyline, Rect, Circle, Line } from 'react-native-svg';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '../../constants/designTokens';
import type { TrendPoint } from '../../types/bodySystems';

interface Props {
  series: TrendPoint[];
  rangeBand: { min: number; max: number } | null;
  width?: number;
  height?: number;
}

export default function Sparkline({ series, rangeBand, width = 260, height = 60 }: Props) {
  if (series.length === 0) {
    return <Text style={styles.empty}>No data points</Text>;
  }

  const values = series.map(p => p.v).filter(v => typeof v === 'number' && !Number.isNaN(v));
  if (values.length === 0) {
    return <Text style={styles.empty}>No data points</Text>;
  }

  let yMin = Math.min(...values);
  let yMax = Math.max(...values);
  if (rangeBand) {
    yMin = Math.min(yMin, rangeBand.min);
    yMax = Math.max(yMax, rangeBand.max);
  }
  if (yMin === yMax) {
    yMin -= 1;
    yMax += 1;
  }
  const pad = (yMax - yMin) * 0.1;
  yMin -= pad;
  yMax += pad;

  const pxLeft = 4;
  const pxRight = width - 4;
  const pxTop = 4;
  const pxBottom = height - 4;

  const xFor = (i: number) =>
    series.length === 1
      ? (pxLeft + pxRight) / 2
      : pxLeft + (i / (series.length - 1)) * (pxRight - pxLeft);
  const yFor = (v: number) =>
    pxBottom - ((v - yMin) / (yMax - yMin)) * (pxBottom - pxTop);

  const points = series
    .map((p, i) => (Number.isNaN(p.v) ? null : `${xFor(i)},${yFor(p.v)}`))
    .filter((s): s is string => s !== null)
    .join(' ');

  const bandRect = rangeBand
    ? {
        y: yFor(rangeBand.max),
        height: yFor(rangeBand.min) - yFor(rangeBand.max),
      }
    : null;

  const last = series[series.length - 1];

  return (
    <Svg width={width} height={height}>
      {bandRect && (
        <>
          <Rect
            x={pxLeft}
            y={bandRect.y}
            width={pxRight - pxLeft}
            height={bandRect.height}
            fill="rgba(34,197,94,0.12)"
          />
          <Line
            x1={pxLeft}
            x2={pxRight}
            y1={yFor(rangeBand!.min)}
            y2={yFor(rangeBand!.min)}
            stroke="rgba(34,197,94,0.45)"
            strokeDasharray="3,3"
            strokeWidth={1}
          />
          <Line
            x1={pxLeft}
            x2={pxRight}
            y1={yFor(rangeBand!.max)}
            y2={yFor(rangeBand!.max)}
            stroke="rgba(34,197,94,0.45)"
            strokeDasharray="3,3"
            strokeWidth={1}
          />
        </>
      )}
      <Polyline
        points={points}
        fill="none"
        stroke={Colors.BLUE}
        strokeWidth={1.6}
      />
      {series.map((p, i) =>
        Number.isNaN(p.v) ? null : (
          <Circle
            key={`${p.t}-${i}`}
            cx={xFor(i)}
            cy={yFor(p.v)}
            r={2}
            fill={Colors.BLUE}
          />
        ),
      )}
      {last && !Number.isNaN(last.v) && (
        <Circle
          cx={xFor(series.length - 1)}
          cy={yFor(last.v)}
          r={3}
          fill="#fff"
          stroke={Colors.BLUE}
          strokeWidth={1.5}
        />
      )}
    </Svg>
  );
}

// Silence unused-import warning — View is needed so RN can host Svg in some older setups.
const _keep = View;
void _keep;

const styles = StyleSheet.create({
  empty: { color: Colors.TEXT_TERTIARY, fontSize: 11 },
});
