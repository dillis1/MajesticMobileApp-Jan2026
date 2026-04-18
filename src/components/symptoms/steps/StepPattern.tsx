import React from 'react';
import { View, TextInput, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../../constants/designTokens';
import CheckboxList from '../CheckboxList';
import { SYMPTOM_PATTERNS, OTHER_PATTERN } from '../../../content/symptomPatterns';
import { WIZARD_COPY } from '../../../content/symptomWizardCopy';

interface Props {
  patterns: string[];
  patternCustom: string;
  onTogglePattern: (v: string) => void;
  onChangeCustom: (v: string) => void;
}

export default function StepPattern({ patterns, patternCustom, onTogglePattern, onChangeCustom }: Props) {
  const showCustom = patterns.includes(OTHER_PATTERN);
  return (
    <View style={styles.container}>
      <CheckboxList
        options={SYMPTOM_PATTERNS.map(p => p.name)}
        values={patterns}
        onToggle={onTogglePattern}
      />
      {showCustom && (
        <TextInput
          style={styles.input}
          placeholder={WIZARD_COPY.pattern.otherPlaceholder}
          placeholderTextColor={Colors.TEXT_TERTIARY}
          value={patternCustom}
          onChangeText={onChangeCustom}
          maxLength={200}
          autoFocus
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  input: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.TILE,
    paddingVertical: 12,
    paddingHorizontal: 14,
    color: Colors.TEXT_WHITE,
    fontSize: 15,
    backgroundColor: Colors.BG_CARD,
  },
});
