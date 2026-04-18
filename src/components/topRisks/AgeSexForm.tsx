import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Typography } from '../../constants/designTokens';

interface Props {
  initialAge?: number;
  initialSex?: string;
  onSubmit: (age: number, sex: string) => void;
}

const SEX_OPTIONS = ['Male', 'Female'];

export default function AgeSexForm({ initialAge, initialSex, onSubmit }: Props) {
  const [age, setAge] = useState<string>(initialAge ? String(initialAge) : '');
  const [sex, setSex] = useState<string>(initialSex || '');

  const ageNum = parseInt(age, 10);
  const valid = !isNaN(ageNum) && ageNum >= 18 && ageNum <= 100 && sex.length > 0;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Tell us a bit about you</Text>
      <Text style={styles.subtitle}>
        We'll use your age and sex to show relevant population risks.
      </Text>

      <Text style={styles.label}>Age</Text>
      <TextInput
        style={styles.input}
        keyboardType="number-pad"
        value={age}
        onChangeText={setAge}
        placeholder="e.g. 45"
        placeholderTextColor={Colors.TEXT_TERTIARY}
        maxLength={3}
      />

      <Text style={styles.label}>Sex</Text>
      <View style={styles.sexRow}>
        {SEX_OPTIONS.map(s => {
          const selected = sex === s;
          return (
            <TouchableOpacity
              key={s}
              onPress={() => setSex(s)}
              style={[styles.sexBtn, selected && styles.sexBtnActive]}
              activeOpacity={0.8}
            >
              <Text style={[styles.sexText, selected && styles.sexTextActive]}>{s}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        style={[styles.submit, !valid && styles.submitDisabled]}
        disabled={!valid}
        activeOpacity={0.8}
        onPress={() => valid && onSubmit(ageNum, sex)}
      >
        <Text style={styles.submitText}>See population risks</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.BG_CARD,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 16,
    marginBottom: 12,
  },
  title: { color: Colors.TEXT_WHITE, fontSize: 16, fontWeight: '700', marginBottom: 6 },
  subtitle: { color: Colors.TEXT_SECONDARY, fontSize: 13, marginBottom: 14, lineHeight: 18 },
  label: {
    color: Colors.TEXT_SECONDARY,
    fontSize: Typography.FONT_SMALL,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Colors.TEXT_WHITE,
    fontSize: 15,
  },
  sexRow: { flexDirection: 'row', gap: 8 },
  sexBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    alignItems: 'center',
  },
  sexBtnActive: {
    backgroundColor: '#0e1f3a',
    borderColor: Colors.BORDER_BLUE,
  },
  sexText: { color: Colors.TEXT_SECONDARY, fontSize: 13, fontWeight: '500' },
  sexTextActive: { color: Colors.BLUE, fontWeight: '700' },
  submit: {
    marginTop: 16,
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingVertical: 12,
    alignItems: 'center',
  },
  submitDisabled: { opacity: 0.4 },
  submitText: { color: Colors.BLUE, fontSize: 14, fontWeight: '600' },
});
