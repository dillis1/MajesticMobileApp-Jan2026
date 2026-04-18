import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../../constants/designTokens';
import { WIZARD_COPY } from '../../../content/symptomWizardCopy';

interface Props {
  value: string;
  onChange: (v: string) => void;
}

export default function StepNotes({ value, onChange }: Props) {
  return (
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        placeholder={WIZARD_COPY.notes.placeholder}
        placeholderTextColor={Colors.TEXT_TERTIARY}
        value={value}
        onChangeText={onChange}
        maxLength={500}
        multiline
        textAlignVertical="top"
      />
      <Text style={styles.counter}>{value.length} / 500</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  input: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    paddingVertical: 14,
    paddingHorizontal: 14,
    color: Colors.TEXT_WHITE,
    fontSize: 15,
    backgroundColor: Colors.BG_CARD,
    minHeight: 140,
  },
  counter: { color: Colors.TEXT_TERTIARY, fontSize: 11, alignSelf: 'flex-end' },
});
