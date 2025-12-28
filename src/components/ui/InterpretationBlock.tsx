/**
 * Interpretation Block Component
 * 
 * Displays Oura-style interpretation for signal detail screens.
 * Shows headline, body text, primary driver, and guidance.
 */

import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SignalInterpretation } from '../../types/signalInterpretation';

interface InterpretationBlockProps {
  interpretation: SignalInterpretation;
  accentColor?: string;
}

const InterpretationBlock: React.FC<InterpretationBlockProps> = memo(({
  interpretation,
  accentColor = '#4A90D9',
}) => {
  const { headline, body, primaryDriver, guidance, dataStatus } = interpretation;
  
  // Use muted styling for collecting/provisional states
  const isMuted = dataStatus === 'collecting' || dataStatus === 'provisional';
  
  return (
    <View style={[styles.container, isMuted && styles.containerMuted]}>
      {/* Accent bar */}
      <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
      
      <View style={styles.content}>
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
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    marginHorizontal: 16,
    marginVertical: 12,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  containerMuted: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  accentBar: {
    width: 4,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  headline: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  body: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.85)',
    lineHeight: 22,
    marginBottom: 12,
  },
  driver: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
    fontStyle: 'italic',
    marginBottom: 12,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(255, 255, 255, 0.2)',
  },
  guidance: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.6)',
    fontWeight: '500',
  },
  textMuted: {
    opacity: 0.7,
  },
});

InterpretationBlock.displayName = 'InterpretationBlock';

export default InterpretationBlock;

