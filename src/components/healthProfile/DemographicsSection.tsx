import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../constants/designTokens';
import SectionCard from './SectionCard';
import LabeledInput from './LabeledInput';
import DateField from './DateField';
import EthnicityPickerModal from './EthnicityPickerModal';
import RadioList from '../symptoms/RadioList';
import {
  SEX_OPTIONS,
  ETHNICITY_OPTIONS,
  UserProfileResponse,
  UnitSystem,
} from '../../types/healthProfile';

interface Props {
  draft: UserProfileResponse;
  patch: (p: Partial<UserProfileResponse>) => void;
}

function computeAge(dob: string | null): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age >= 0 && age < 150 ? age : null;
}

export default function DemographicsSection({ draft, patch }: Props) {
  const unit: UnitSystem = draft.preferredUnitSystem;

  // Derived display values for height
  const heightFt = draft.heightIn != null ? Math.floor(draft.heightIn / 12) : null;
  const heightInRem = draft.heightIn != null ? draft.heightIn % 12 : null;
  const heightCm = draft.heightIn != null ? Math.round(draft.heightIn * 2.54) : null;
  const weightKg = draft.weightLb != null ? Math.round(draft.weightLb * 0.453592 * 10) / 10 : null;

  const setHeightUS = (ft: string, inches: string) => {
    const f = parseInt(ft, 10);
    const i = parseInt(inches, 10);
    if (!ft && !inches) return patch({ heightIn: null });
    const totalIn = (isNaN(f) ? 0 : f) * 12 + (isNaN(i) ? 0 : i);
    patch({ heightIn: totalIn > 0 ? totalIn : null });
  };

  const setHeightSI = (cm: string) => {
    if (!cm) return patch({ heightIn: null });
    const c = parseFloat(cm);
    if (isNaN(c) || c <= 0) return patch({ heightIn: null });
    patch({ heightIn: Math.round(c / 2.54) });
  };

  const setWeight = (v: string) => {
    if (!v) return patch({ weightLb: null });
    const n = parseFloat(v);
    if (isNaN(n) || n <= 0) return patch({ weightLb: null });
    const lb = unit === 'SI' ? n * 2.2046 : n;
    patch({ weightLb: Math.round(lb * 10) / 10 });
  };

  const age = computeAge(draft.dateOfBirth);
  const today = new Date();
  const maxDob = today;
  const minDob = new Date(today.getFullYear() - 120, 0, 1);

  const [ethnicityOpen, setEthnicityOpen] = useState(false);
  const ethnicityLabel =
    ETHNICITY_OPTIONS.find(o => o.value === draft.ethnicity)?.label ?? null;

  return (
    <SectionCard label="DEMOGRAPHICS">
      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Sex</Text>
        <RadioList
          options={SEX_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
          value={draft.sex}
          onChange={v => patch({ sex: v as any })}
        />
      </View>

      <DateField
        label={`Date of birth${age != null ? ` · Age ${age}` : ''}`}
        value={draft.dateOfBirth}
        onChange={v => patch({ dateOfBirth: v })}
        placeholder="Select your date of birth"
        minimumDate={minDob}
        maximumDate={maxDob}
      />

      {unit === 'US' ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <LabeledInput
              label="Height"
              value={heightFt != null ? String(heightFt) : ''}
              onChangeText={v => setHeightUS(v, heightInRem != null ? String(heightInRem) : '')}
              keyboardType="number-pad"
              suffix="ft"
              maxLength={1}
            />
          </View>
          <View style={{ flex: 1, marginTop: 22 }}>
            <LabeledInput
              value={heightInRem != null ? String(heightInRem) : ''}
              onChangeText={v => setHeightUS(heightFt != null ? String(heightFt) : '', v)}
              keyboardType="number-pad"
              suffix="in"
              maxLength={2}
            />
          </View>
        </View>
      ) : (
        <LabeledInput
          label="Height"
          value={heightCm != null ? String(heightCm) : ''}
          onChangeText={setHeightSI}
          keyboardType="number-pad"
          suffix="cm"
          maxLength={3}
        />
      )}

      <LabeledInput
        label="Weight"
        value={
          unit === 'SI'
            ? weightKg != null ? String(weightKg) : ''
            : draft.weightLb != null ? String(draft.weightLb) : ''
        }
        onChangeText={setWeight}
        keyboardType="decimal-pad"
        suffix={unit === 'SI' ? 'kg' : 'lb'}
        maxLength={6}
      />

      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Ethnicity</Text>
        <TouchableOpacity
          style={styles.pickerRow}
          activeOpacity={0.7}
          onPress={() => setEthnicityOpen(true)}
        >
          <Text style={[styles.pickerValue, !ethnicityLabel && styles.pickerPlaceholder]}>
            {ethnicityLabel ?? 'Select ethnicity'}
          </Text>
          <Text style={styles.pickerChevron}>›</Text>
        </TouchableOpacity>
      </View>

      <EthnicityPickerModal
        visible={ethnicityOpen}
        selectedValue={draft.ethnicity}
        onClose={() => setEthnicityOpen(false)}
        onSelect={v => patch({ ethnicity: v })}
      />
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  fieldLabel: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
  pickerRow: {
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
  pickerValue: { flex: 1, color: Colors.TEXT_WHITE, fontSize: 15 },
  pickerPlaceholder: { color: Colors.TEXT_TERTIARY },
  pickerChevron: { color: Colors.TEXT_TERTIARY, fontSize: 20, marginLeft: 8 },
});
