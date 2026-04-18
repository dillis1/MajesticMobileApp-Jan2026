import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';

interface Option {
  value: string;
  label: string;
}

interface Props {
  options: Option[];
  value: string | null;
  onChange: (value: string) => void;
}

export default function RadioList({ options, value, onChange }: Props) {
  return (
    <View style={styles.container}>
      {options.map(opt => {
        const selected = value === opt.value;
        return (
          <TouchableOpacity
            key={opt.value}
            style={[styles.row, selected && styles.rowSelected]}
            activeOpacity={0.7}
            onPress={() => onChange(opt.value)}
          >
            <View style={[styles.radio, selected && styles.radioSelected]}>
              {selected && <View style={styles.radioDot} />}
            </View>
            <Text style={[styles.label, selected && styles.labelSelected]}>{opt.label}</Text>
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
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.BORDER_DEFAULT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: Colors.BLUE },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.BLUE,
  },
  label: { color: Colors.TEXT_PRIMARY, fontSize: 15, flex: 1 },
  labelSelected: { color: Colors.TEXT_WHITE, fontWeight: '500' },
});
