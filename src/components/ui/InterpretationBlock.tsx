/**
 * Interpretation Block Component
 * 
 * Displays Oura-style interpretation for signal detail screens.
 * Shows headline, body text, primary driver, and guidance.
 * Supports Level 1 (secondaryDriver) and Level 2 (deeperBreakdown) explanations.
 */

import React, { memo, useState } from 'react';
import { View, Text, StyleSheet, ViewStyle, TouchableOpacity, LayoutAnimation, Platform, UIManager } from 'react-native';
import { SignalInterpretation } from '../../types/signalInterpretation';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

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
  const { headline, body, primaryDriver, secondaryDriver, deeperBreakdown, guidance, dataStatus, trendNarrative } = interpretation;
  const [showMore, setShowMore] = useState(false);
  
  // Use muted styling for collecting/provisional states
  const isMuted = dataStatus === 'collecting' || dataStatus === 'provisional';
  
  // If trend narrative available, show that INSTEAD of daily narrative
  if (trendNarrative) {
    return (
      <View style={[styles.container, isMuted && styles.containerMuted, containerStyle]}>
        <Text style={[styles.headline, isMuted && styles.textMuted]}>
          {trendNarrative.headline}
        </Text>
        <Text style={[styles.body, isMuted && styles.textMuted]}>
          {trendNarrative.body}
        </Text>
        <Text style={[styles.guidance, isMuted && styles.textMuted]}>
          {trendNarrative.guidance}
        </Text>
      </View>
    );
  }
  
  const handleToggleMore = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setShowMore(!showMore);
  };
  
  // Daily narrative (default)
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
      
      {/* Secondary Driver (Level 1 - detailed explanation) */}
      {secondaryDriver && (
        <>
          <Text style={[styles.secondaryDriverCopy, isMuted && styles.textMuted]}>
            {secondaryDriver.copy}
          </Text>
          <Text style={[styles.secondaryDriverWhy, isMuted && styles.textMuted]}>
            {secondaryDriver.why}
          </Text>
          <Text style={[styles.secondaryDriverGuidance, isMuted && styles.textMuted]}>
            {secondaryDriver.guidance}
          </Text>
        </>
      )}
      
      {/* Guidance */}
      <Text style={[styles.guidance, isMuted && styles.textMuted]}>
        {guidance}
      </Text>
      
      {/* More/Less Toggle (only show if deeperBreakdown exists) */}
      {deeperBreakdown && (
        <TouchableOpacity 
          style={styles.moreToggle} 
          onPress={handleToggleMore}
          activeOpacity={0.7}
        >
          <Text style={styles.moreToggleText}>
            {showMore ? 'Less' : 'More'}
          </Text>
          <View style={[styles.chevron, showMore && styles.chevronExpanded]} />
        </TouchableOpacity>
      )}
      
      {/* Deeper Breakdown (Level 2 - specific metric) */}
      {showMore && deeperBreakdown && (
        <View style={styles.deeperBreakdownContainer}>
          <Text style={[styles.deeperBreakdownTitle, isMuted && styles.textMuted]}>
            What contributed to this?
          </Text>
          <Text style={[styles.deeperBreakdownMetric, isMuted && styles.textMuted]}>
            {deeperBreakdown.metric}
          </Text>
          {deeperBreakdown.context && (
            <Text style={[styles.deeperBreakdownContext, isMuted && styles.textMuted]}>
              {deeperBreakdown.context}
            </Text>
          )}
        </View>
      )}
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
  // Secondary Driver styles (typography-driven, no card)
  secondaryDriverCopy: {
    fontSize: 15,
    fontWeight: '500',
    color: '#FFFFFF', // --text-primary
    lineHeight: 21,
    marginBottom: 8,
  },
  secondaryDriverWhy: {
    fontSize: 14,
    color: '#8E8E93', // Lighter secondary text for context
    lineHeight: 20,
    marginBottom: 8,
  },
  secondaryDriverGuidance: {
    fontSize: 14,
    color: '#A1A1A1', // --text-secondary
    lineHeight: 20,
    fontStyle: 'italic',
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
  // More/Less toggle styles
  moreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 8,
    marginBottom: 8,
  },
  moreToggleText: {
    fontSize: 14,
    color: '#8E8E93', // Secondary gray
    fontWeight: '500',
    marginRight: 4,
  },
  chevron: {
    width: 6,
    height: 6,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#8E8E93', // Secondary gray
    transform: [{ rotate: '-45deg' }], // Points right
  },
  chevronExpanded: {
    transform: [{ rotate: '45deg' }], // Points down
  },
  // Deeper Breakdown (Level 2) styles
  deeperBreakdownContainer: {
    marginBottom: 12,
    // No card, no border - typography only
  },
  deeperBreakdownTitle: {
    fontSize: 20, // Same as section titles
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  deeperBreakdownMetric: {
    fontSize: 16, // Same as list item labels
    color: '#FFFFFF',
    lineHeight: 22,
    marginBottom: 6,
  },
  deeperBreakdownContext: {
    fontSize: 14,
    color: '#8E8E93', // Lighter secondary
    lineHeight: 20,
  },
});

InterpretationBlock.displayName = 'InterpretationBlock';

export default InterpretationBlock;

