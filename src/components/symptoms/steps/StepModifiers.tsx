import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../../constants/designTokens';
import CheckboxList from '../CheckboxList';
import { getModifiersForPattern, OTHER_MODIFIER, OTHER_PATTERN } from '../../../content/symptomPatterns';
import { WIZARD_COPY } from '../../../content/symptomWizardCopy';

interface Props {
  patterns: string[];
  modifiers: string[];
  modifierCustom: string;
  onToggleModifier: (v: string) => void;
  onChangeCustom: (v: string) => void;
}

export default function StepModifiers({
  patterns,
  modifiers,
  modifierCustom,
  onToggleModifier,
  onChangeCustom,
}: Props) {
  const groups = patterns
    .filter(p => p !== OTHER_PATTERN)
    .map(p => ({ pattern: p, options: getModifiersForPattern(p) }))
    .filter(g => g.options.length > 0);

  const showCustom = modifiers.includes(OTHER_MODIFIER);

  return (
    <View style={styles.container}>
      {groups.map(g => (
        <View key={g.pattern} style={styles.group}>
          <Text style={styles.groupHeader}>{g.pattern}</Text>
          <CheckboxList
            options={g.options}
            values={modifiers}
            onToggle={onToggleModifier}
          />
        </View>
      ))}
      {showCustom && (
        <View style={styles.customBlock}>
          <Text style={styles.customLabel}>{WIZARD_COPY.modifiers.otherLabel}</Text>
          <TextInput
            style={styles.input}
            placeholder={WIZARD_COPY.modifiers.otherPlaceholder}
            placeholderTextColor={Colors.TEXT_TERTIARY}
            value={modifierCustom}
            onChangeText={onChangeCustom}
            maxLength={200}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  group: { gap: 8 },
  groupHeader: {
    color: Colors.TEXT_FEATURED_SUB,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  customBlock: { gap: 6 },
  customLabel: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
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
