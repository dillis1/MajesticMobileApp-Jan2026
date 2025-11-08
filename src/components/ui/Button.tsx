import React from 'react';
import { Pressable, Text, StyleSheet, ViewStyle } from 'react-native';
import { HEALTH_COLORS } from '../../constants/healthConstants';

type ButtonVariant = 'primary' | 'secondary';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  style?: ViewStyle;
}

const Button: React.FC<ButtonProps> = ({ title, onPress, variant = 'primary', disabled = false, style }) => {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' ? styles.primary : styles.secondary,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <Text style={variant === 'primary' ? styles.primaryText : styles.secondaryText}>
        {title}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: HEALTH_COLORS.primary,
  },
  primaryText: {
    color: HEALTH_COLORS.text.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  secondary: {
    backgroundColor: HEALTH_COLORS.cardBackground,
    borderWidth: 1,
    borderColor: HEALTH_COLORS.primary,
  },
  secondaryText: {
    color: HEALTH_COLORS.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.6,
  },
});

export default Button;


