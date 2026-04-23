import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { Colors, Radii } from '../../constants/designTokens';

interface Props {
  label?: string;
  /** ISO YYYY-MM-DD or null */
  value: string | null;
  onChange: (iso: string | null) => void;
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
}

/** Format a Date using local fields — avoids the UTC off-by-one from toISOString. */
function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIso(s: string | null): Date | undefined {
  if (!s) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return undefined;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? undefined : d;
}

function displayDate(s: string | null): string {
  const d = parseIso(s);
  if (!d) return '';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function DateField({
  label,
  value,
  onChange,
  placeholder,
  minimumDate,
  maximumDate,
}: Props) {
  const [open, setOpen] = useState(false);
  const display = displayDate(value);

  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.7}
        onPress={() => setOpen(true)}
      >
        <Text style={[styles.value, !display && styles.placeholder]}>
          {display || placeholder || 'Select date'}
        </Text>
        {value ? (
          <TouchableOpacity
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={() => onChange(null)}
          >
            <Text style={styles.clear}>✕</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.chevron}>›</Text>
        )}
      </TouchableOpacity>
      <DateTimePickerModal
        isVisible={open}
        mode="date"
        date={parseIso(value) ?? new Date(1990, 0, 1)}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onConfirm={d => {
          setOpen(false);
          onChange(toLocalIso(d));
        }}
        onCancel={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_PRIMARY,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  value: { flex: 1, color: Colors.TEXT_WHITE, fontSize: 15 },
  placeholder: { color: Colors.TEXT_TERTIARY },
  chevron: { color: Colors.TEXT_TERTIARY, fontSize: 20, marginLeft: 8 },
  clear: { color: Colors.TEXT_TERTIARY, fontSize: 14, marginLeft: 8 },
});
