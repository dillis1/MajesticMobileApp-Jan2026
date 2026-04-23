import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import SectionCard from './SectionCard';
import RadioList from '../symptoms/RadioList';
import { UNIT_SYSTEM_OPTIONS, UserProfileResponse } from '../../types/healthProfile';

interface Props {
  draft: UserProfileResponse;
  countryName: string | null;
  patch: (p: Partial<UserProfileResponse>) => void;
  onOpenCountryPicker: () => void;
}

export default function PreferencesSection({
  draft,
  countryName,
  patch,
  onOpenCountryPicker,
}: Props) {
  return (
    <SectionCard label="PREFERENCES">
      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Unit system</Text>
        <RadioList
          options={UNIT_SYSTEM_OPTIONS}
          value={draft.preferredUnitSystem}
          onChange={v => patch({ preferredUnitSystem: v as any })}
        />
      </View>

      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Country of residence</Text>
        <TouchableOpacity
          style={styles.countryRow}
          activeOpacity={0.7}
          onPress={onOpenCountryPicker}
        >
          <Text style={styles.countryText}>
            {countryName ?? draft.countryOfResidence ?? 'Select country…'}
          </Text>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  fieldLabel: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    borderRadius: Radii.TILE,
    backgroundColor: Colors.BG_PRIMARY,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  countryText: { color: Colors.TEXT_WHITE, fontSize: 15, flex: 1 },
  chevron: { color: Colors.TEXT_SECONDARY, fontSize: 22, fontWeight: '300' },
});
