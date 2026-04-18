import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../../constants/designTokens';
import { WIZARD_COPY } from '../../../content/symptomWizardCopy';

interface Props {
  value: string;
  onChange: (v: string) => void;
}

export default function StepCustomName({ value, onChange }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.subtitle}>{WIZARD_COPY.customName.subtitle}</Text>
      <TextInput
        style={styles.input}
        placeholder={WIZARD_COPY.customName.placeholder}
        placeholderTextColor={Colors.TEXT_TERTIARY}
        value={value}
        onChangeText={onChange}
        maxLength={100}
        autoFocus
      />
      <Text style={styles.counter}>{value.length} / 100</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  subtitle: { color: Colors.TEXT_SECONDARY, fontSize: 13, marginBottom: 2 },
  input: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    paddingVertical: 14,
    paddingHorizontal: 14,
    color: Colors.TEXT_WHITE,
    fontSize: 15,
    backgroundColor: Colors.BG_CARD,
  },
  counter: { color: Colors.TEXT_TERTIARY, fontSize: 11, alignSelf: 'flex-end' },
});
