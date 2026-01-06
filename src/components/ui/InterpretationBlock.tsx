/**
 * Interpretation Block Component
 * 
 * Displays Oura-style interpretation for signal detail screens.
 * Shows headline, body text, primary driver, and guidance.
 */

import React, { memo } from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { SignalInterpretation } from '../../types/signalInterpretation';

interface InterpretationBlockProps {
  interpretation: SignalInterpretation;
  accentColor?: string;
  containerStyle?: ViewStyle;
}

const InterpretationBlock: React.FC<InterpretationBlockProps> = memo(({
  interpretation,
  accentColor = '#4A90D9', // Kept for backward compatibility (no-op)
  containerStyle,
}) => {
  const { headline, body, primaryDriver, guidance, dataStatus } = interpretation;
  
  // Use muted styling for collecting/provisional states
  const isMuted = dataStatus === 'collecting' || dataStatus === 'provisional';
  
  return (
    <View style={[styles.container, isMuted && styles.containerMuted, containerStyle]}>
      {/* Headline */}
      <Text style={[styles.headline, isMuted && styles.textMuted]}>
        {headline}
      </Text>
      
      {/* Body */}
      <Text style={[styles.body, isMuted && styles.textMuted]}>
        {body}
      </Text>
      
      {/* Primary Driver */}
      {primaryDriver && (
        <Text style={[styles.driver, isMuted && styles.textMuted]}>
          {primaryDriver}
        </Text>
      )}
      
      {/* Guidance */}
      <Text style={[styles.guidance, isMuted && styles.textMuted]}>
        {guidance}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    // Full-width, no frame - typography-driven hierarchy
    // Tighter to score above, more space before next section
    paddingTop: 8,
    paddingBottom: 24,
    paddingHorizontal: 16,
  },
  containerMuted: {
    backgroundColor: '#1C1C1E', // --bg-primary (slightly darker)
  },
  headline: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF', // --text-primary
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  body: {
    fontSize: 16,
    color: '#FFFFFF', // --text-primary (matching list items)
    lineHeight: 22,
    marginBottom: 12,
  },
  driver: {
    fontSize: 14,
    color: '#A1A1A1', // --text-secondary
    marginBottom: 12,
  },
  guidance: {
    fontSize: 14,
    color: '#A1A1A1', // --text-secondary
    fontWeight: '400',
  },
  textMuted: {
    opacity: 0.7,
  },
});

InterpretationBlock.displayName = 'InterpretationBlock';

export default InterpretationBlock;

