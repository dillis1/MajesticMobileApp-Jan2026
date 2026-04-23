import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import SectionCard from './SectionCard';
import AddAllergyModal from './AddAllergyModal';
import { ALLERGY_GROUP_LABELS } from '../../content/allergyOptions';
import type { AllergyType, UserProfileResponse } from '../../types/healthProfile';

interface Props {
  draft: UserProfileResponse;
  patch: (p: Partial<UserProfileResponse>) => void;
}

const TYPES: AllergyType[] = ['food', 'medication', 'environmental', 'intolerance'];

export default function AllergiesSection({ draft, patch }: Props) {
  const [modalVisible, setModalVisible] = useState(false);

  const add = (type: AllergyType, name: string) => {
    const exists = draft.allergies.some(
      a => a.allergyType === type && a.allergenName.toLowerCase() === name.toLowerCase(),
    );
    if (exists) return;
    patch({
      allergies: [
        ...draft.allergies,
        { id: -1 as number, allergyType: type, allergenName: name },
      ],
    });
  };

  const remove = (type: AllergyType, name: string) => {
    patch({
      allergies: draft.allergies.filter(
        a => !(a.allergyType === type && a.allergenName === name),
      ),
    });
  };

  const byType: Record<AllergyType, string[]> = {
    food: [],
    medication: [],
    environmental: [],
    intolerance: [],
  };
  for (const a of draft.allergies) byType[a.allergyType].push(a.allergenName);

  const hasAny = draft.allergies.length > 0;

  return (
    <SectionCard label="ALLERGIES & INTOLERANCES">
      {!hasAny ? (
        <Text style={styles.empty}>No allergies on file.</Text>
      ) : (
        <View style={{ gap: 12 }}>
          {TYPES.map(type => {
            const items = byType[type];
            if (items.length === 0) return null;
            return (
              <View key={type} style={{ gap: 8 }}>
                <Text style={styles.groupLabel}>{ALLERGY_GROUP_LABELS[type]}</Text>
                <View style={styles.chipsRow}>
                  {items.map((name, i) => (
                    <TouchableOpacity
                      key={`${type}-${name}-${i}`}
                      style={styles.chip}
                      activeOpacity={0.7}
                      onPress={() => remove(type, name)}
                    >
                      <Text style={styles.chipText}>{name}</Text>
                      <Text style={styles.chipX}>✕</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      )}

      <TouchableOpacity
        style={styles.addBtn}
        onPress={() => setModalVisible(true)}
        activeOpacity={0.8}
      >
        <Text style={styles.addBtnText}>+ Add allergy</Text>
      </TouchableOpacity>

      <AddAllergyModal
        visible={modalVisible}
        existing={draft.allergies}
        onClose={() => setModalVisible(false)}
        onAdd={add}
      />
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  empty: { color: Colors.TEXT_TERTIARY, fontSize: 13 },
  groupLabel: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.PILL,
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    backgroundColor: '#0e1f3a',
  },
  chipText: { color: Colors.TEXT_WHITE, fontSize: 13 },
  chipX: { color: Colors.TEXT_TERTIARY, fontSize: 12 },
  addBtn: {
    marginTop: 4,
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  addBtnText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
});
