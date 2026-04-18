import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { Colors, Radii } from '../../../constants/designTokens';
import { QUICK_PICK_SYMPTOMS, CUSTOM_SENTINEL } from '../../../types/symptoms';
import { SYMPTOMS_LIST, groupedSymptoms } from '../../../content/symptomsList';
import { WIZARD_COPY } from '../../../content/symptomWizardCopy';

interface Props {
  value: string | null;
  onChange: (value: string) => void;
}

export default function StepSelection({ value, onChange }: Props) {
  const [browseOpen, setBrowseOpen] = useState(false);
  const [query, setQuery] = useState('');

  const groups = useMemo(() => {
    const g = groupedSymptoms();
    if (!query.trim()) return g;
    const q = query.toLowerCase();
    return g
      .map(({ category, items }) => ({
        category,
        items: items.filter(i => i.name.toLowerCase().includes(q)),
      }))
      .filter(g2 => g2.items.length > 0);
  }, [query]);

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Quick picks</Text>
      <View style={styles.chipWrap}>
        {QUICK_PICK_SYMPTOMS.map(name => {
          const selected = value === name;
          return (
            <TouchableOpacity
              key={name}
              style={[styles.chip, selected && styles.chipSelected]}
              activeOpacity={0.7}
              onPress={() => onChange(name)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{name}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        style={styles.browseBtn}
        activeOpacity={0.7}
        onPress={() => setBrowseOpen(v => !v)}
      >
        <Text style={styles.browseBtnText}>
          {browseOpen ? 'Hide full list ↑' : `${WIZARD_COPY.selection.browseAll} ↓`}
        </Text>
      </TouchableOpacity>

      {browseOpen && (
        <View style={styles.browsePanel}>
          <TextInput
            style={styles.searchInput}
            placeholder={`Search ${SYMPTOMS_LIST.length} symptoms`}
            placeholderTextColor={Colors.TEXT_TERTIARY}
            value={query}
            onChangeText={setQuery}
          />
          {groups.map(g => (
            <View key={g.category} style={styles.group}>
              <Text style={styles.groupHeader}>{g.category}</Text>
              {g.items.map(item => {
                const selected = value === item.name;
                return (
                  <TouchableOpacity
                    key={item.name}
                    style={[styles.listRow, selected && styles.listRowSelected]}
                    activeOpacity={0.7}
                    onPress={() => onChange(item.name)}
                  >
                    <Text style={[styles.listRowText, selected && styles.listRowTextSelected]}>
                      {item.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <TouchableOpacity
        style={[styles.customRow, value === CUSTOM_SENTINEL && styles.customRowSelected]}
        activeOpacity={0.7}
        onPress={() => onChange(CUSTOM_SENTINEL)}
      >
        <Text style={[styles.customRowText, value === CUSTOM_SENTINEL && styles.customRowTextSelected]}>
          {WIZARD_COPY.selection.customOption}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  sectionTitle: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    backgroundColor: Colors.BG_CARD,
  },
  chipSelected: { borderColor: Colors.BORDER_BLUE, backgroundColor: '#0e1f3a' },
  chipText: { color: Colors.TEXT_PRIMARY, fontSize: 13 },
  chipTextSelected: { color: Colors.BLUE, fontWeight: '600' },
  browseBtn: { alignSelf: 'flex-start', paddingVertical: 6, marginTop: 4 },
  browseBtnText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  browsePanel: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    padding: 10,
    gap: 10,
    backgroundColor: Colors.BG_CARD,
  },
  searchInput: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    color: Colors.TEXT_WHITE,
    fontSize: 14,
    backgroundColor: '#0a0a18',
  },
  group: { gap: 4 },
  groupHeader: {
    color: Colors.TEXT_FEATURED_SUB,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 6,
    marginBottom: 2,
  },
  listRow: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  listRowSelected: { backgroundColor: '#0e1f3a' },
  listRowText: { color: Colors.TEXT_PRIMARY, fontSize: 14 },
  listRowTextSelected: { color: Colors.BLUE, fontWeight: '600' },
  customRow: {
    marginTop: 6,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: Radii.TILE,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    backgroundColor: Colors.BG_CARD,
  },
  customRowSelected: { borderColor: Colors.BORDER_BLUE, backgroundColor: '#0e1f3a' },
  customRowText: { color: Colors.TEXT_PRIMARY, fontSize: 14 },
  customRowTextSelected: { color: Colors.BLUE, fontWeight: '600' },
});
