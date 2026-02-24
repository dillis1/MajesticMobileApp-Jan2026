import React, { memo } from 'react';
import { View, StyleSheet, TextStyle } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';
import {
  Moon,
  Home,
  Heart,
  Sparkles,
  Activity,
  Target,
  RefreshCw,
  Zap,
  User,
  Dna,
  Fire,
  Footprints,
  Signal,
  BedDouble,
  Bed,
  Dumbbell,
  Orbit,
  ChevronRight,
  Star,
  ListChecks,
} from 'lucide-react-native';

export type SFIconName =
  | 'moon.zzz.fill'
  | 'moon.zzz'
  | 'bed.double.fill'
  | 'bed.double'
  | 'waveform.path.ecg'
  | 'circle.lefthalf.filled'
  | 'sparkles'
  | 'circle.dashed'
  | 'target'
  | 'arrow.clockwise'
  | 'bolt.fill'
  | 'brain.head.profile'
  | 'chart.bar.fill'
  | 'dumbbell.fill'
  | 'figure.run'
  | 'dna'
  | 'heart.fill'
  | 'heart'
  | 'shoe.fill'
  | 'flame.fill'
  | 'orbit'
  | 'activity'
  | 'chevron.right'
  | 'star.fill'
  | 'checklist';

export type SFIconWeight = 'regular' | 'medium' | 'semibold';

interface SFIconProps {
  name: SFIconName;
  size?: number; // Max 24pt per guidelines
  color?: string;
  weight?: SFIconWeight; // regular or medium (aligned with typography)
  style?: TextStyle;
  /**
   * If true, aligns icon with text baseline instead of center
   * Default: true (per Apple guidelines)
   */
  baselineAlign?: boolean;
}

// Map SF Symbol names to Lucide icon components
// Using reliable Lucide icons that match SF Symbols style
const ICON_COMPONENTS: Record<SFIconName, React.ComponentType<any>> = {
  'bed.double': BedDouble, // Bed icon for sleep duration
  'bed.double.fill': BedDouble,
  'heart': Heart,
  'heart.fill': Heart,
  'sparkles': Sparkles,
  'waveform.path.ecg': Signal, // Signal icon shows waveform pattern, perfect for ECG
  'moon.zzz': Moon,
  'moon.zzz.fill': Moon,
  'target': Target,
  'arrow.clockwise': RefreshCw,
  'bolt.fill': Zap,
  'brain.head.profile': User,
  'chart.bar.fill': Activity,
  'dumbbell.fill': Dumbbell,
  'figure.run': User,
  'dna': Dna,
  'shoe.fill': Footprints,
  'flame.fill': Fire,
  'orbit': Orbit,
  'activity': Activity,
  'circle.lefthalf.filled': Moon,
  'circle.dashed': Target,
  'chevron.right': ChevronRight,
  'star.fill': Star,
  'checklist': ListChecks,
};

/**
 * SFIcon Component
 * 
 * Renders Apple SF Symbols-style icons using lucide-react-native.
 * Provides clean, scalable vector icons that work reliably.
 */
const SFIcon: React.FC<SFIconProps> = memo(({ 
  name, 
  size = 20, // Default 20pt, max 24pt per guidelines
  color,
  weight = 'regular', // regular or medium (per guidelines, aligned with typography)
  style,
  baselineAlign = true, // Default: align with text baseline (per Apple guidelines)
}) => {
  // Clamp size to max 24pt per guidelines (monochrome, 24pt max)
  const iconSize = Math.min(Math.max(size || 20, 1), 24);
  
  // Use semantic system colors: systemBlue for accent, secondaryLabel for subtext
  // Ensure color is never nil - use explicit fallback
  const iconColor = color || HEALTH_COLORS?.text?.primary || '#FFFFFF';
  
  // Get the icon component
  const IconComponent = ICON_COMPONENTS[name];
  
  // If icon doesn't exist, return empty view
  if (!IconComponent) {
    console.warn(`SFIcon: Icon "${name}" not found, using fallback`);
    return (
      <View 
        style={[
          { width: iconSize, height: iconSize },
          style,
        ]} 
      />
    );
  }
  
  // Determine stroke width based on weight
  const strokeWidth = weight === 'semibold' ? 2.5 : weight === 'medium' ? 2 : 1.5;
  
  // Check if icon should be filled
  const isFilled = name.includes('.fill');
  
  return (
    <View
      style={[
        styles.container,
        {
          width: iconSize,
          height: iconSize,
          // Remove marginBottom to ensure proper alignment
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <IconComponent
        size={iconSize}
        color={iconColor}
        strokeWidth={strokeWidth}
        fill={isFilled ? iconColor : 'none'}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default SFIcon;
