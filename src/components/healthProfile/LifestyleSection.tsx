import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '../../constants/designTokens';
import SectionCard from './SectionCard';
import LabeledInput from './LabeledInput';
import RadioList from '../symptoms/RadioList';
import { HBP_OPTIONS, UserProfileResponse, YES_NO_OPTIONS } from '../../types/healthProfile';

interface Props {
  draft: UserProfileResponse;
  patch: (p: Partial<UserProfileResponse>) => void;
}

export default function LifestyleSection({ draft, patch }: Props) {
  const smokerValue: string | null =
    draft.smoker === true ? 'yes' : draft.smoker === false ? 'no' : null;

  return (
    <SectionCard label="LIFESTYLE">
      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Smoker?</Text>
        <RadioList
          options={YES_NO_OPTIONS}
          value={smokerValue}
          onChange={v => patch({ smoker: v === 'yes' })}
        />
      </View>

      {draft.smoker === true && (
        <LabeledInput
          label="Packs per week"
          value={draft.packsPerWeek != null ? String(draft.packsPerWeek) : ''}
          onChangeText={v => {
            if (!v) return patch({ packsPerWeek: null });
            const n = parseFloat(v);
            patch({ packsPerWeek: isNaN(n) ? null : n });
          }}
          keyboardType="decimal-pad"
          maxLength={5}
        />
      )}

      <LabeledInput
        label="Alcohol drinks per week"
        value={draft.alcoholDrinksPerWeek != null ? String(draft.alcoholDrinksPerWeek) : ''}
        onChangeText={v => {
          if (!v) return patch({ alcoholDrinksPerWeek: null });
          const n = parseInt(v, 10);
          patch({ alcoholDrinksPerWeek: isNaN(n) ? null : n });
        }}
        keyboardType="number-pad"
        maxLength={3}
      />

      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>High blood pressure?</Text>
        <RadioList
          options={HBP_OPTIONS}
          value={draft.highBloodPressure}
          onChange={v => patch({ highBloodPressure: v as any })}
        />
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  fieldLabel: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
});
