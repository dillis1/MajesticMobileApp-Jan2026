/**
 * SignalRingCompact - Oura-style compact signal ring
 * 
 * A small, translucent ring showing:
 * - Icon above the score
 * - Score number (no %, no labels)
 * - Ring fill proportional to score
 * - Label below the ring
 */

import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import SFIcon, { SFIconName } from './SFIcon';

interface SignalRingCompactProps {
  /** What to display in the center (e.g., "69", "0m", "7h") */
  displayValue: string;
  /** Ring fill percentage 0-100 */
  fillPercent: number;
  /** Icon name from SFIcon system */
  icon: SFIconName;
  /** Label text below the ring */
  label: string;
  /** Optional press handler */
  onPress?: () => void;
  /** If true, shows locked state (dashed circle icon, gray styling, no interaction) */
  locked?: boolean;
}

// Ring dimensions (matching Oura more closely)
const RING_SIZE = 72;
const STROKE_WIDTH = 2.5;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2; // 34.75
const CIRCUMFERENCE = 2 * Math.PI * RADIUS; // ~218
const CENTER = RING_SIZE / 2; // 36

// Colors (Oura-style monochrome)
const COLORS = {
  backgroundRing: 'rgba(255,255,255,0.15)',
  progressRing: 'rgba(255,255,255,0.6)',
  icon: 'rgba(255,255,255,0.85)',
  score: '#FFFFFF',
  label: 'rgba(255,255,255,0.65)',
};

const SignalRingCompact: React.FC<SignalRingCompactProps> = memo(({
  displayValue,
  fillPercent,
  icon,
  label,
  onPress,
  locked = false,
}) => {
  // Calculate stroke dash offset for progress
  const strokeDashoffset = useMemo(() => {
    const clampedPercent = Math.min(Math.max(fillPercent, 0), 100);
    return CIRCUMFERENCE * (1 - clampedPercent / 100);
  }, [fillPercent]);

  // Dynamic font size for longer values (e.g., 4-digit kcal numbers)
  const scoreFontSize = useMemo(() => {
    if (displayValue.length >= 4) return 18;
    return 22;
  }, [displayValue]);

  const content = (
    <View style={styles.container}>
      {/* Ring SVG */}
      <View style={styles.ringContainer}>
        <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
          {/* Background ring */}
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            stroke={locked ? 'rgba(255,255,255,0.08)' : COLORS.backgroundRing}
            strokeWidth={STROKE_WIDTH}
            fill="none"
          />
          {/* Progress ring */}
          {!locked && fillPercent > 0 && (
            <Circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              stroke={COLORS.progressRing}
              strokeWidth={STROKE_WIDTH}
              fill="none"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
          )}
        </Svg>

        {/* Center content (icon + score) - or locked indicator */}
        <View style={styles.centerContent}>
          {locked ? (
            <SFIcon 
              name="circle.dashed" 
              size={20} 
              color="rgba(255,255,255,0.25)"
            />
          ) : (
            <>
              <SFIcon 
                name={icon} 
                size={16} 
                color={COLORS.icon}
              />
              <Text style={[styles.scoreText, { fontSize: scoreFontSize }]}>{displayValue}</Text>
            </>
          )}
        </View>
      </View>

      {/* Label below ring */}
      <Text style={[styles.labelText, locked && styles.labelLocked]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );

  if (onPress && !locked) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.pressable,
          { opacity: pressed ? 0.7 : 1 },
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return content;
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginHorizontal: 6,
    width: 80,
  },
  pressable: {
    // Pressable wrapper
  },
  ringContainer: {
    width: RING_SIZE,
    height: RING_SIZE,
    position: 'relative',
  },
  centerContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 2,
  },
  scoreText: {
    fontSize: 22,
    fontWeight: '600',
    color: COLORS.score,
    marginTop: 1,
    letterSpacing: -0.5,
  },
  labelText: {
    fontSize: 11,
    color: COLORS.label,
    marginTop: 6,
    textAlign: 'center',
  },
  labelLocked: {
    color: 'rgba(255,255,255,0.3)',
  },
});

export default SignalRingCompact;

