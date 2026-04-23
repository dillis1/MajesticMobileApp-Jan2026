import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '../../constants/designTokens';
import SectionCard from './SectionCard';
import DateField from './DateField';
import RadioList from '../symptoms/RadioList';
import { CYCLE_PHASE_OPTIONS, UserProfileResponse, YES_NO_OPTIONS } from '../../types/healthProfile';

interface Props {
  draft: UserProfileResponse;
  patch: (p: Partial<UserProfileResponse>) => void;
}

export default function ReproductiveSection({ draft, patch }: Props) {
  const pregnantValue: string | null =
    draft.pregnant === true ? 'yes' : draft.pregnant === false ? 'no' : null;

  const today = new Date();
  const minPregDate = new Date(today.getFullYear(), today.getMonth() - 11, today.getDate());

  return (
    <SectionCard label="REPRODUCTIVE HEALTH">
      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Currently pregnant?</Text>
        <RadioList
          options={YES_NO_OPTIONS}
          value={pregnantValue}
          onChange={v => patch({ pregnant: v === 'yes' })}
        />
      </View>

      {draft.pregnant === true && (
        <DateField
          label="Pregnancy start date"
          value={draft.pregnancyStartDate}
          onChange={v => patch({ pregnancyStartDate: v })}
          placeholder="Select pregnancy start date"
          minimumDate={minPregDate}
          maximumDate={today}
        />
      )}

      <View style={{ gap: 6 }}>
        <Text style={styles.fieldLabel}>Cycle phase</Text>
        <RadioList
          options={CYCLE_PHASE_OPTIONS}
          value={draft.cyclePhase}
          onChange={v => patch({ cyclePhase: v })}
        />
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  fieldLabel: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
});
