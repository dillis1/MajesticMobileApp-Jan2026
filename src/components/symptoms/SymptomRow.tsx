import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii, Spacing, Typography } from '../../constants/designTokens';
import { OngoingSymptom, durationLabel } from '../../types/symptoms';

interface Props {
  symptom: OngoingSymptom;
  onEdit: () => void;
  onDelete: () => void;
}

export default function SymptomRow({ symptom, onEdit, onDelete }: Props) {
  const meta = [symptom.location, symptom.frequency, durationLabel(symptom.duration)]
    .filter(Boolean)
    .join(' • ');

  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.8}
      onPress={onEdit}
    >
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>{symptom.symptom}</Text>
          {!!symptom.symptomCategory && (
            <View style={styles.categoryPill}>
              <Text style={styles.categoryText}>{symptom.symptomCategory}</Text>
            </View>
          )}
        </View>
        <Text style={styles.meta}>{meta}</Text>
        {!!symptom.notes && (
          <Text style={styles.notes} numberOfLines={2}>{symptom.notes}</Text>
        )}
      </View>
      <TouchableOpacity
        onPress={onDelete}
        style={styles.trashBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.6}
      >
        <Text style={styles.trashText}>🗑</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: Spacing.ROW_PADDING_H,
    borderRadius: Radii.TILE,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    backgroundColor: Colors.BG_CARD,
    gap: 12,
    marginBottom: 10,
  },
  body: { flex: 1, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { color: Colors.TEXT_WHITE, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  categoryPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    backgroundColor: Colors.BG_FEATURED,
  },
  categoryText: { color: Colors.TEXT_FEATURED_SUB, fontSize: Typography.FONT_SMALL, fontWeight: '600' },
  meta: { color: Colors.TEXT_SECONDARY, fontSize: 12 },
  notes: { color: Colors.TEXT_PRIMARY, fontSize: 12, lineHeight: 17, marginTop: 2, opacity: 0.8 },
  trashBtn: {
    width: 32, height: 32, alignItems: 'center', justifyContent: 'center',
    borderRadius: 16,
  },
  trashText: { fontSize: 16 },
});
