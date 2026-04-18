import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';

interface Props {
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  backLabel?: string;
  nextDisabled?: boolean;
}

export default function StepFooter({
  onBack,
  onNext,
  nextLabel = 'Next →',
  backLabel = '← Back',
  nextDisabled,
}: Props) {
  return (
    <View style={styles.row}>
      {onBack ? (
        <TouchableOpacity
          style={[styles.btn, styles.backBtn]}
          activeOpacity={0.8}
          onPress={onBack}
        >
          <Text style={styles.backText}>{backLabel}</Text>
        </TouchableOpacity>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {onNext && (
        <TouchableOpacity
          style={[styles.btn, styles.nextBtn, nextDisabled && styles.nextBtnDisabled]}
          activeOpacity={0.8}
          onPress={onNext}
          disabled={nextDisabled}
        >
          <Text style={[styles.nextText, nextDisabled && { opacity: 0.5 }]}>{nextLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: Radii.PILL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtn: {
    backgroundColor: 'transparent',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
  },
  backText: { color: Colors.TEXT_SECONDARY, fontSize: 14, fontWeight: '500' },
  nextBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
  },
  nextBtnDisabled: { opacity: 0.5 },
  nextText: { color: Colors.BLUE, fontSize: 14, fontWeight: '600' },
});
