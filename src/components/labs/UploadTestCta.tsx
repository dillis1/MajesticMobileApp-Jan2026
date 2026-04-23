import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';

interface Props {
  onPress: () => void;
  disabled?: boolean;
  disabledHint?: string;
}

export default function UploadTestCta({ onPress, disabled, disabledHint }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Have other tests?</Text>
      <Text style={styles.subtitle}>
        Add more tests to track your biomarker progress over time.
      </Text>
      <TouchableOpacity
        style={[styles.btn, disabled && { opacity: 0.5 }]}
        onPress={onPress}
        activeOpacity={0.85}
        disabled={disabled}
      >
        <Text style={styles.btnText}>Upload Test</Text>
      </TouchableOpacity>
      {disabled && !!disabledHint && <Text style={styles.hint}>{disabledHint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_CARD,
    padding: 16,
    marginBottom: 14,
    gap: 10,
  },
  title: { color: Colors.TEXT_WHITE, fontSize: 15, fontWeight: '700' },
  subtitle: { color: Colors.TEXT_SECONDARY, fontSize: 13, lineHeight: 18 },
  btn: {
    backgroundColor: Colors.BLUE,
    borderRadius: Radii.PILL,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  btnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  hint: { color: Colors.TEXT_TERTIARY, fontSize: 11, textAlign: 'center' },
});
