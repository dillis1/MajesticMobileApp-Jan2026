import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing } from '../../constants/designTokens';
import { ALLERGY_OPTIONS, ALLERGY_GROUP_LABELS } from '../../content/allergyOptions';
import type { AllergyType } from '../../types/healthProfile';

interface Props {
  visible: boolean;
  existing: { allergyType: AllergyType; allergenName: string }[];
  onClose: () => void;
  onAdd: (type: AllergyType, name: string) => void;
}

const TYPES: AllergyType[] = ['food', 'medication', 'environmental', 'intolerance'];

export default function AddAllergyModal({ visible, existing, onClose, onAdd }: Props) {
  const insets = useSafeAreaInsets();
  const [type, setType] = useState<AllergyType>('food');
  const [query, setQuery] = useState('');

  const q = query.trim();
  const qLower = q.toLowerCase();

  const suggestions = useMemo(() => {
    const all = ALLERGY_OPTIONS[type];
    if (!qLower) return all;
    return all.filter(n => n.toLowerCase().includes(qLower));
  }, [type, qLower]);

  const isAlreadyAdded = (name: string) =>
    existing.some(
      a => a.allergyType === type && a.allergenName.toLowerCase() === name.toLowerCase(),
    );

  const exactSuggestionMatch = suggestions.some(s => s.toLowerCase() === qLower);
  const canAddCustom = q.length >= 2 && !exactSuggestionMatch && !isAlreadyAdded(q);

  const handleSelect = (name: string) => {
    if (isAlreadyAdded(name)) return;
    onAdd(type, name);
    setQuery('');
    onClose();
  };

  const handleAddCustom = () => {
    if (!canAddCustom) return;
    onAdd(type, q);
    setQuery('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.7}>
            <Text style={styles.backChevron}>‹</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Add allergy</Text>
          <View style={styles.iconBtn} />
        </View>

        <View style={styles.segmentWrap}>
          {TYPES.map(t => {
            const active = t === type;
            return (
              <TouchableOpacity
                key={t}
                style={[styles.segment, active && styles.segmentActive]}
                onPress={() => setType(t)}
                activeOpacity={0.7}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {ALLERGY_GROUP_LABELS[t]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.searchWrap}>
          <TextInput
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            placeholder={`Search or add your own ${ALLERGY_GROUP_LABELS[type].toLowerCase()} allergy`}
            placeholderTextColor={Colors.TEXT_TERTIARY}
            autoCorrect={false}
            autoCapitalize="sentences"
            maxLength={80}
          />
        </View>

        <FlatList
          data={suggestions}
          keyExtractor={item => item}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const added = isAlreadyAdded(item);
            return (
              <TouchableOpacity
                style={[styles.row, added && { opacity: 0.4 }]}
                activeOpacity={0.7}
                disabled={added}
                onPress={() => handleSelect(item)}
              >
                <Text style={styles.rowText}>{item}</Text>
                {added && <Text style={styles.added}>Added</Text>}
              </TouchableOpacity>
            );
          }}
          ListFooterComponent={
            canAddCustom ? (
              <TouchableOpacity style={styles.customRow} activeOpacity={0.7} onPress={handleAddCustom}>
                <Text style={styles.customText}>+ Add "{q}"</Text>
              </TouchableOpacity>
            ) : null
          }
          ListEmptyComponent={
            !canAddCustom ? (
              <Text style={styles.empty}>
                {q ? `Type 2+ characters to add a custom allergy` : 'Start typing to search'}
              </Text>
            ) : null
          }
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.BG_PRIMARY },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { color: Colors.TEXT_WHITE, fontSize: 30, lineHeight: 32, fontWeight: '300' },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  segmentWrap: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: Spacing.H_MARGIN,
    paddingTop: 12,
  },
  segment: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    alignItems: 'center',
  },
  segmentActive: { backgroundColor: '#0e1f3a', borderColor: Colors.BORDER_BLUE },
  segmentText: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
  segmentTextActive: { color: Colors.BLUE },
  searchWrap: { padding: Spacing.H_MARGIN },
  search: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    backgroundColor: Colors.BG_CARD,
    borderRadius: Radii.TILE,
    color: Colors.TEXT_WHITE,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  rowText: { color: Colors.TEXT_PRIMARY, fontSize: 15 },
  added: { color: Colors.TEXT_TERTIARY, fontSize: 12 },
  customRow: {
    paddingHorizontal: Spacing.H_MARGIN,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  customText: { color: Colors.BLUE, fontSize: 15, fontWeight: '600' },
  empty: { color: Colors.TEXT_TERTIARY, textAlign: 'center', padding: 40 },
});
