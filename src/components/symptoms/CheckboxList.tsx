import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';

interface Props {
  options: string[];
  values: string[];
  onToggle: (value: string) => void;
}

export default function CheckboxList({ options, values, onToggle }: Props) {
  return (
    <View style={styles.container}>
      {options.map(opt => {
        const selected = values.includes(opt);
        return (
          <TouchableOpacity
            key={opt}
            style={[styles.row, selected && styles.rowSelected]}
            activeOpacity={0.7}
            onPress={() => onToggle(opt)}
          >
            <View style={[styles.box, selected && styles.boxSelected]}>
              {selected && <Text style={styles.check}>✓</Text>}
            </View>
            <Text style={[styles.label, selected && styles.labelSelected]}>{opt}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radii.TILE,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    backgroundColor: Colors.BG_CARD,
  },
  rowSelected: {
    borderColor: Colors.BORDER_BLUE,
    backgroundColor: '#0e1f3a',
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: Colors.BORDER_DEFAULT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxSelected: { borderColor: Colors.BLUE, backgroundColor: Colors.BLUE },
  check: { color: '#fff', fontSize: 13, fontWeight: '700' },
  label: { color: Colors.TEXT_PRIMARY, fontSize: 15, flex: 1 },
  labelSelected: { color: Colors.TEXT_WHITE, fontWeight: '500' },
});
